import type { DifficultyLevel, HemisphereMode } from '../types/print';

export type CardinalDir = 'N' | 'S' | 'E' | 'W';

export interface Point2D {
  x: number;
  y: number;
}

export interface MouthOpening {
  id: string;
  label: string;
  kind: 'start' | 'finish';
  hemisphere: 'left' | 'right';
  dir: CardinalDir;
  /** Cell center in normalized grid units */
  cellCenter: Point2D;
  /** Wall stub start/end (butt cap) */
  wallStart: Point2D;
  wallEnd: Point2D;
  /** Cutout stub start/end (butt cap, slightly extended to slice outer wall cleanly) */
  cutoutStart: Point2D;
  cutoutEnd: Point2D;
  /** Anchor point for external START / FINISH arrow & label */
  markerTip: Point2D;
}

export interface SolutionTrack {
  id: string;
  pathD: string;
  startPoint: Point2D;
  endPoint: Point2D;
  stepCount: number;
}

export interface BrainMazeGeometry {
  seed: number;
  difficulty: DifficultyLevel;
  hemisphereMode: HemisphereMode;
  halfCols: number;
  rows: number;
  /** Bounds of the rendered geometry in normalized grid-cell units */
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  };
  /** Brain Fold proportions in grid-cell units (1 cell = 1.0 unit) */
  metrics: {
    outerCorridorWidth: number;
    innerCorridorWidth: number;
    wallLineWeight: number;
    bulbOuterRadius: number;
    bulbInnerRadius: number;
    classicWallWeight: number;
    solutionStrokeWeight: number;
  };
  /** Merged smooth Bézier path of all internal passages & bridge (round cap/join) */
  corridorPathD: string;
  /** Dead-end circular bulb coordinates */
  deadEndBulbs: Point2D[];
  /** Open entrance/exit mouths */
  openings: MouthOpening[];
  /** Merged single-line wall path for Classic Walls style */
  classicWallsPathD: string;
  /** Solved centerline smooth Bézier path(s) for Answer Key */
  solutions: SolutionTrack[];
  /** Stats for optional subtle worksheet metadata */
  totalCells: number;
  solutionLength: number;
}

interface GridConfig {
  halfCols: number;
  rows: number;
  outerCorridorWidth: number;
  wallLineWeight: number;
  bulbOuterRadius: number;
  classicWallWeight: number;
  solutionStrokeWeight: number;
}

const DIFFICULTY_CONFIGS: Record<DifficultyLevel, GridConfig> = {
  easy: {
    halfCols: 6,
    rows: 14,
    outerCorridorWidth: 0.78,
    wallLineWeight: 0.115,
    bulbOuterRadius: 0.45,
    classicWallWeight: 0.11,
    solutionStrokeWeight: 0.18,
  },
  medium: {
    halfCols: 9,
    rows: 20,
    outerCorridorWidth: 0.78,
    wallLineWeight: 0.118,
    bulbOuterRadius: 0.445,
    classicWallWeight: 0.12,
    solutionStrokeWeight: 0.2,
  },
  hard: {
    halfCols: 12,
    rows: 26,
    outerCorridorWidth: 0.78,
    wallLineWeight: 0.12,
    bulbOuterRadius: 0.44,
    classicWallWeight: 0.13,
    solutionStrokeWeight: 0.22,
  },
};

const FISSURE_HALF_OFFSET = 0.72; // Center-to-center across central fissure = 1.44 cell units

const DIR_DELTAS: Record<CardinalDir, { dr: number; dc: number; dx: number; dy: number }> = {
  N: { dr: -1, dc: 0, dx: 0, dy: -1 },
  S: { dr: 1, dc: 0, dx: 0, dy: 1 },
  E: { dr: 0, dc: 1, dx: 1, dy: 0 },
  W: { dr: 0, dc: -1, dx: -1, dy: 0 },
};

const OPPOSITE_DIR: Record<CardinalDir, CardinalDir> = {
  N: 'S',
  S: 'N',
  E: 'W',
  W: 'E',
};

const ALL_DIRS: CardinalDir[] = ['N', 'S', 'E', 'W'];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fmt(n: number): string {
  return Number(n.toFixed(3)).toString();
}

function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

function getCellCenter(r: number, c: number, halfCols: number, rows: number): Point2D {
  const y = r - (rows - 1) / 2;
  if (c < halfCols) {
    const distFromFissure = halfCols - 1 - c;
    return { x: -(FISSURE_HALF_OFFSET + distFromFissure), y };
  }
  const distFromFissure = c - halfCols;
  return { x: FISSURE_HALF_OFFSET + distFromFissure, y };
}

/**
 * Computes anatomical top-down human brain hemisphere mask.
 * Narrower frontal pole (top), fuller parietal/temporal lobes (middle-lower),
 * gently tapered occipital pole (bottom), straight central longitudinal fissure.
 */
function buildBrainMask(halfCols: number, rows: number): boolean[][] {
  const totalCols = halfCols * 2;
  const mask: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: totalCols }, () => false)
  );

  for (let r = 0; r < rows; r += 1) {
    const v = ((r + 0.5) / rows) * 2 - 1; // -1 (top frontal) to +1 (bottom occipital)
    const absV = Math.abs(v);
    const superEllipse = Math.pow(Math.max(0, 1 - Math.pow(absV, 2.28)), 1 / 2.15);
    // Slightly narrower frontal crown, fuller temporal sides around v = +0.2, rounded occipital base
    const taper = 0.935 + 0.085 * v - 0.065 * v * v;
    // Gentle cortical lobe fullness modulation
    const lobeMod = 1 + 0.032 * Math.sin(v * Math.PI * 2.15 - 0.35);
    const maxU = Math.min(1, Math.max(0.26, superEllipse * taper * lobeMod));

    // Guarantee at least 2 cells wide at frontal & occipital poles so openings & bends stay graceful
    const minColsAtPole = r === 0 || r === rows - 1 ? 2 : 3;
    const activeCount = Math.max(
      minColsAtPole,
      Math.min(halfCols, Math.round(maxU * halfCols + 0.18))
    );

    for (let k = 0; k < activeCount; k += 1) {
      const leftCol = halfCols - 1 - k;
      const rightCol = halfCols + k;
      mask[r][leftCol] = true;
      mask[r][rightCol] = true;
    }
  }

  // Verify each hemisphere is a single 4-connected component (prune any accidental orphan cell)
  const keepConnectedHemisphere = (startR: number, startC: number, minC: number, maxC: number) => {
    const visited = new Set<string>();
    const queue: [number, number][] = [[startR, startC]];
    visited.add(cellKey(startR, startC));

    while (queue.length > 0) {
      const [cr, cc] = queue.shift()!;
      for (const dir of ALL_DIRS) {
        const nr = cr + DIR_DELTAS[dir].dr;
        const nc = cc + DIR_DELTAS[dir].dc;
        if (nr < 0 || nr >= rows || nc < minC || nc > maxC || !mask[nr][nc]) {
          continue;
        }
        const key = cellKey(nr, nc);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push([nr, nc]);
        }
      }
    }

    for (let r = 0; r < rows; r += 1) {
      for (let c = minC; c <= maxC; c += 1) {
        if (mask[r][c] && !visited.has(cellKey(r, c))) {
          mask[r][c] = false;
        }
      }
    }
  };

  const midR = Math.floor(rows / 2);
  keepConnectedHemisphere(midR, halfCols - 1, 0, halfCols - 1);
  keepConnectedHemisphere(midR, halfCols, halfCols, totalCols - 1);

  return mask;
}

interface CarvedSpanningGraph {
  passages: Map<string, Set<CardinalDir>>;
  bridgeRow: number | null;
}

/**
 * Carves a gyri-biased spanning tree inside a single hemisphere (minC..maxC).
 * Combines 88% newest-node DFS (with straight-continuation momentum for sweeping brain folds)
 * and 12% random-active branching (for natural rounded dead-end bulbs).
 */
function carveHemisphereTree(
  mask: boolean[][],
  rows: number,
  minC: number,
  maxC: number,
  startR: number,
  startC: number,
  rng: () => number,
  passages: Map<string, Set<CardinalDir>>
): void {
  const visited = new Set<string>();
  const active: Array<{ r: number; c: number; lastDir: CardinalDir | null }> = [
    { r: startR, c: startC, lastDir: null },
  ];
  visited.add(cellKey(startR, startC));

  const addPassage = (r1: number, c1: number, dir: CardinalDir, r2: number, c2: number) => {
    const k1 = cellKey(r1, c1);
    const k2 = cellKey(r2, c2);
    if (!passages.has(k1)) passages.set(k1, new Set());
    if (!passages.has(k2)) passages.set(k2, new Set());
    passages.get(k1)!.add(dir);
    passages.get(k2)!.add(OPPOSITE_DIR[dir]);
  };

  while (active.length > 0) {
    // Growing-Tree strategy: mostly DFS for long winding cortical folds, occasional branch for dead-end bulbs
    const useNewest = rng() < 0.88;
    const idx = useNewest ? active.length - 1 : Math.floor(rng() * active.length);
    const current = active[idx];

    const candidates: Array<{ r: number; c: number; dir: CardinalDir; weight: number }> = [];
    for (const dir of ALL_DIRS) {
      const nr = current.r + DIR_DELTAS[dir].dr;
      const nc = current.c + DIR_DELTAS[dir].dc;
      if (nr < 0 || nr >= rows || nc < minC || nc > maxC || !mask[nr][nc]) {
        continue;
      }
      if (visited.has(cellKey(nr, nc))) {
        continue;
      }
      // Favor continuing straight for characteristic meandering cerebral gyri
      const weight = current.lastDir === dir ? 2.35 : 1.0;
      candidates.push({ r: nr, c: nc, dir, weight });
    }

    if (candidates.length === 0) {
      active.splice(idx, 1);
      continue;
    }

    const totalWeight = candidates.reduce((acc, item) => acc + item.weight, 0);
    let roll = rng() * totalWeight;
    let chosen = candidates[candidates.length - 1];
    for (const cand of candidates) {
      roll -= cand.weight;
      if (roll <= 0) {
        chosen = cand;
        break;
      }
    }

    addPassage(current.r, current.c, chosen.dir, chosen.r, chosen.c);
    visited.add(cellKey(chosen.r, chosen.c));
    active.push({ r: chosen.r, c: chosen.c, lastDir: chosen.dir });
  }
}

function solveShortestPath(
  passages: Map<string, Set<CardinalDir>>,
  startR: number,
  startC: number,
  endR: number,
  endC: number
): Array<[number, number]> {
  const startK = cellKey(startR, startC);
  const endK = cellKey(endR, endC);
  const parent = new Map<string, string | null>();
  const coords = new Map<string, [number, number]>();
  const queue: [number, number][] = [[startR, startC]];

  parent.set(startK, null);
  coords.set(startK, [startR, startC]);

  while (queue.length > 0) {
    const [cr, cc] = queue.shift()!;
    const ck = cellKey(cr, cc);
    if (ck === endK) {
      break;
    }
    const dirs = passages.get(ck);
    if (!dirs) continue;

    for (const dir of dirs) {
      const nr = cr + DIR_DELTAS[dir].dr;
      const nc = cc + DIR_DELTAS[dir].dc;
      const nk = cellKey(nr, nc);
      if (!parent.has(nk)) {
        parent.set(nk, ck);
        coords.set(nk, [nr, nc]);
        queue.push([nr, nc]);
      }
    }
  }

  const path: Array<[number, number]> = [];
  let cursor: string | null = endK;
  while (cursor !== null && coords.has(cursor)) {
    path.push(coords.get(cursor)!);
    cursor = parent.get(cursor) ?? null;
  }
  path.reverse();
  return path;
}

function buildGraphCandidate(
  mask: boolean[][],
  halfCols: number,
  rows: number,
  hemisphereMode: HemisphereMode,
  candidateSeed: number
): CarvedSpanningGraph {
  const rng = mulberry32(candidateSeed);
  const passages = new Map<string, Set<CardinalDir>>();

  // Start carving from an interior parietal cell in each hemisphere so entry/exit stay organic
  const seedRowL = Math.max(1, Math.min(rows - 2, Math.floor(rows * (0.3 + rng() * 0.4))));
  const seedRowR = Math.max(1, Math.min(rows - 2, Math.floor(rows * (0.3 + rng() * 0.4))));

  carveHemisphereTree(mask, rows, 0, halfCols - 1, seedRowL, halfCols - 1, rng, passages);
  carveHemisphereTree(
    mask,
    rows,
    halfCols,
    halfCols * 2 - 1,
    seedRowR,
    halfCols,
    rng,
    passages
  );

  let bridgeRow: number | null = null;
  if (hemisphereMode === 'connected') {
    // Place the single corpus-callosum bridge in the lower-mid region so solvers traverse deeply
    // through the left hemisphere before crossing and climbing back up the right hemisphere.
    const baseBridge = Math.round(rows * 0.64);
    const jitter = Math.floor(rng() * 3) - 1; // -1, 0, +1
    bridgeRow = Math.max(2, Math.min(rows - 3, baseBridge + jitter));
    const leftK = cellKey(bridgeRow, halfCols - 1);
    const rightK = cellKey(bridgeRow, halfCols);
    if (!passages.has(leftK)) passages.set(leftK, new Set());
    if (!passages.has(rightK)) passages.set(rightK, new Set());
    passages.get(leftK)!.add('E');
    passages.get(rightK)!.add('W');
  }

  return { passages, bridgeRow };
}

function buildSmoothSolutionPath(
  cellSeq: Array<[number, number]>,
  startMouthTip: Point2D,
  endMouthTip: Point2D,
  halfCols: number,
  rows: number
): string {
  if (cellSeq.length === 0) return '';

  const centers = cellSeq.map(([r, c]) => getCellCenter(r, c, halfCols, rows));
  const points: Point2D[] = [startMouthTip, ...centers, endMouthTip];

  if (points.length < 3) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)} L ${fmt(points[points.length - 1].x)} ${fmt(points[points.length - 1].y)}`;
  }

  // Smooth corner rounding using midpoints + quadratic Bézier through each turn center
  const segments: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];

  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;

    // Straight continuation? Skip unnecessary intermediate control points
    const isCollinear = Math.abs(dx1 * dy2 - dy1 * dx2) < 0.001;
    if (isCollinear) {
      continue;
    }

    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);
    const r = Math.min(0.48, len1 * 0.48, len2 * 0.48);

    const enterX = curr.x - (dx1 / len1) * r;
    const enterY = curr.y - (dy1 / len1) * r;
    const exitX = curr.x + (dx2 / len2) * r;
    const exitY = curr.y + (dy2 / len2) * r;

    segments.push(`L ${fmt(enterX)} ${fmt(enterY)}`);
    segments.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(exitX)} ${fmt(exitY)}`);
  }

  const last = points[points.length - 1];
  segments.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return segments.join(' ');
}

function createMouthOpening(
  id: string,
  label: string,
  kind: 'start' | 'finish',
  hemisphere: 'left' | 'right',
  dir: CardinalDir,
  center: Point2D
): MouthOpening {
  const { dx, dy } = DIR_DELTAS[dir];
  return {
    id,
    label,
    kind,
    hemisphere,
    dir,
    cellCenter: center,
    wallStart: { x: center.x + dx * 0.48, y: center.y + dy * 0.48 },
    wallEnd: { x: center.x + dx * 0.92, y: center.y + dy * 0.92 },
    cutoutStart: { x: center.x + dx * 0.42, y: center.y + dy * 0.42 },
    cutoutEnd: { x: center.x + dx * 1.03, y: center.y + dy * 1.03 },
    markerTip: { x: center.x + dx * 0.96, y: center.y + dy * 0.96 },
  };
}

/**
 * Generates a deterministic, mathematically verified, uniquely solvable Brain Maze geometry.
 */
export function generateBrainMaze(
  seed: number,
  difficulty: DifficultyLevel,
  hemisphereMode: HemisphereMode
): BrainMazeGeometry {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const { halfCols, rows } = cfg;
  const totalCols = halfCols * 2;
  const mask = buildBrainMask(halfCols, rows);

  // Evaluate 6 deterministic candidates and choose the one with the richest winding solution path
  const startLeft: [number, number] = [0, halfCols - 1];
  const endRightTop: [number, number] = [0, halfCols];
  const endLeftBottom: [number, number] = [rows - 1, halfCols - 1];
  const endRightBottom: [number, number] = [rows - 1, halfCols];

  let bestGraph: CarvedSpanningGraph | null = null;
  let bestScore = -1;
  let bestPathSet: Array<Array<[number, number]>> = [];

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidateSeed = ((seed * 2654435761) ^ (attempt * 1013904223)) >>> 0;
    const candidate = buildGraphCandidate(mask, halfCols, rows, hemisphereMode, candidateSeed);

    if (hemisphereMode === 'connected') {
      const path = solveShortestPath(
        candidate.passages,
        startLeft[0],
        startLeft[1],
        endRightTop[0],
        endRightTop[1]
      );
      if (path.length > bestScore) {
        bestScore = path.length;
        bestGraph = candidate;
        bestPathSet = [path];
      }
    } else {
      const pathL = solveShortestPath(
        candidate.passages,
        startLeft[0],
        startLeft[1],
        endLeftBottom[0],
        endLeftBottom[1]
      );
      const pathR = solveShortestPath(
        candidate.passages,
        endRightTop[0],
        endRightTop[1],
        endRightBottom[0],
        endRightBottom[1]
      );
      const score = Math.min(pathL.length, pathR.length) * 2 + pathL.length + pathR.length;
      if (score > bestScore) {
        bestScore = score;
        bestGraph = candidate;
        bestPathSet = [pathL, pathR];
      }
    }
  }

  const graph = bestGraph!;
  const { passages, bridgeRow } = graph;

  // Define open mouths (external entrances / exits)
  const openings: MouthOpening[] = [];
  const externalDirByCell = new Map<string, CardinalDir>();

  if (hemisphereMode === 'connected') {
    const startCenter = getCellCenter(startLeft[0], startLeft[1], halfCols, rows);
    const finishCenter = getCellCenter(endRightTop[0], endRightTop[1], halfCols, rows);
    openings.push(
      createMouthOpening('start', 'START', 'start', 'left', 'N', startCenter),
      createMouthOpening('finish', 'FINISH', 'finish', 'right', 'N', finishCenter)
    );
    externalDirByCell.set(cellKey(startLeft[0], startLeft[1]), 'N');
    externalDirByCell.set(cellKey(endRightTop[0], endRightTop[1]), 'N');
  } else {
    const startLCenter = getCellCenter(startLeft[0], startLeft[1], halfCols, rows);
    const finishLCenter = getCellCenter(endLeftBottom[0], endLeftBottom[1], halfCols, rows);
    const startRCenter = getCellCenter(endRightTop[0], endRightTop[1], halfCols, rows);
    const finishRCenter = getCellCenter(endRightBottom[0], endRightBottom[1], halfCols, rows);

    openings.push(
      createMouthOpening('start-left', 'START L', 'start', 'left', 'N', startLCenter),
      createMouthOpening('finish-left', 'EXIT L', 'finish', 'left', 'S', finishLCenter),
      createMouthOpening('start-right', 'START R', 'start', 'right', 'N', startRCenter),
      createMouthOpening('finish-right', 'EXIT R', 'finish', 'right', 'S', finishRCenter)
    );
    externalDirByCell.set(cellKey(startLeft[0], startLeft[1]), 'N');
    externalDirByCell.set(cellKey(endLeftBottom[0], endLeftBottom[1]), 'S');
    externalDirByCell.set(cellKey(endRightTop[0], endRightTop[1]), 'N');
    externalDirByCell.set(cellKey(endRightBottom[0], endRightBottom[1]), 'S');
  }

  // Build smooth rounded Brain Fold passage segments + dead-end bulbs
  const corridorSegments: string[] = [];
  const deadEndBulbs: Point2D[] = [];
  let totalCells = 0;

  const getEdgeMidpoint = (center: Point2D, dir: CardinalDir): Point2D => ({
    x: center.x + DIR_DELTAS[dir].dx * 0.5,
    y: center.y + DIR_DELTAS[dir].dy * 0.5,
  });

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < totalCols; c += 1) {
      if (!mask[r][c]) continue;
      totalCells += 1;

      const key = cellKey(r, c);
      const center = getCellCenter(r, c, halfCols, rows);
      const dirSet = new Set<CardinalDir>(passages.get(key) ?? []);
      const extDir = externalDirByCell.get(key);
      if (extDir) {
        dirSet.add(extDir);
      }

      const dirs = Array.from(dirSet);
      const count = dirs.length;

      if (count === 1) {
        const d = dirs[0];
        const mid = getEdgeMidpoint(center, d);
        corridorSegments.push(`M ${fmt(mid.x)} ${fmt(mid.y)} L ${fmt(center.x)} ${fmt(center.y)}`);
        // Add signature circular dead-end bulb (only on true dead ends, not external mouths)
        if (!extDir) {
          deadEndBulbs.push(center);
        }
      } else if (count === 2) {
        const [d1, d2] = dirs;
        const m1 = getEdgeMidpoint(center, d1);
        const m2 = getEdgeMidpoint(center, d2);
        if (OPPOSITE_DIR[d1] === d2) {
          corridorSegments.push(`M ${fmt(m1.x)} ${fmt(m1.y)} L ${fmt(m2.x)} ${fmt(m2.y)}`);
        } else {
          // Graceful rounded 90-degree cerebral gyrus bend
          corridorSegments.push(
            `M ${fmt(m1.x)} ${fmt(m1.y)} Q ${fmt(center.x)} ${fmt(center.y)} ${fmt(m2.x)} ${fmt(m2.y)}`
          );
        }
      } else if (count === 3) {
        // Identify straight crossbar pair + perpendicular stem for smooth filleted T-junction
        let straightPair: [CardinalDir, CardinalDir];
        let stem: CardinalDir;
        if (dirSet.has('N') && dirSet.has('S')) {
          straightPair = ['N', 'S'];
          stem = dirSet.has('E') ? 'E' : 'W';
        } else {
          straightPair = ['E', 'W'];
          stem = dirSet.has('N') ? 'N' : 'S';
        }
        const mA = getEdgeMidpoint(center, straightPair[0]);
        const mB = getEdgeMidpoint(center, straightPair[1]);
        const mStem = getEdgeMidpoint(center, stem);

        corridorSegments.push(`M ${fmt(mA.x)} ${fmt(mA.y)} L ${fmt(mB.x)} ${fmt(mB.y)}`);
        corridorSegments.push(
          `M ${fmt(mStem.x)} ${fmt(mStem.y)} Q ${fmt(center.x)} ${fmt(center.y)} ${fmt(mA.x)} ${fmt(mA.y)}`
        );
        corridorSegments.push(
          `M ${fmt(mStem.x)} ${fmt(mStem.y)} Q ${fmt(center.x)} ${fmt(center.y)} ${fmt(mB.x)} ${fmt(mB.y)}`
        );
      } else if (count === 4) {
        const mN = getEdgeMidpoint(center, 'N');
        const mS = getEdgeMidpoint(center, 'S');
        const mE = getEdgeMidpoint(center, 'E');
        const mW = getEdgeMidpoint(center, 'W');
        corridorSegments.push(`M ${fmt(mN.x)} ${fmt(mN.y)} L ${fmt(mS.x)} ${fmt(mS.y)}`);
        corridorSegments.push(`M ${fmt(mW.x)} ${fmt(mW.y)} L ${fmt(mE.x)} ${fmt(mE.y)}`);
        corridorSegments.push(
          `M ${fmt(mN.x)} ${fmt(mN.y)} Q ${fmt(center.x)} ${fmt(center.y)} ${fmt(mE.x)} ${fmt(mE.y)}`
        );
        corridorSegments.push(
          `M ${fmt(mE.x)} ${fmt(mE.y)} Q ${fmt(center.x)} ${fmt(center.y)} ${fmt(mS.x)} ${fmt(mS.y)}`
        );
        corridorSegments.push(
          `M ${fmt(mS.x)} ${fmt(mS.y)} Q ${fmt(center.x)} ${fmt(center.y)} ${fmt(mW.x)} ${fmt(mW.y)}`
        );
        corridorSegments.push(
          `M ${fmt(mW.x)} ${fmt(mW.y)} Q ${fmt(center.x)} ${fmt(center.y)} ${fmt(mN.x)} ${fmt(mN.y)}`
        );
      }
    }
  }

  // Add corpus callosum bridge connector spanning the fissure gap between left & right cell edges
  if (bridgeRow !== null) {
    const leftBridge = getCellCenter(bridgeRow, halfCols - 1, halfCols, rows);
    const rightBridge = getCellCenter(bridgeRow, halfCols, halfCols, rows);
    const leftEdgeX = leftBridge.x + 0.5;
    const rightEdgeX = rightBridge.x - 0.5;
    corridorSegments.push(
      `M ${fmt(leftEdgeX)} ${fmt(leftBridge.y)} L ${fmt(rightEdgeX)} ${fmt(rightBridge.y)}`
    );
  }

  // Build Classic Walls single-line vector path (deduplicated cell boundaries + bridge tunnel walls)
  const wallKeys = new Set<string>();
  const wallSegments: string[] = [];

  const pushWall = (x1: number, y1: number, x2: number, y2: number) => {
    const ax = Number(x1.toFixed(3));
    const ay = Number(y1.toFixed(3));
    const bx = Number(x2.toFixed(3));
    const by = Number(y2.toFixed(3));
    const k =
      ax < bx || (ax === bx && ay <= by)
        ? `${ax},${ay}|${bx},${by}`
        : `${bx},${by}|${ax},${ay}`;
    if (!wallKeys.has(k)) {
      wallKeys.add(k);
      wallSegments.push(`M ${fmt(ax)} ${fmt(ay)} L ${fmt(bx)} ${fmt(by)}`);
    }
  };

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < totalCols; c += 1) {
      if (!mask[r][c]) continue;
      const key = cellKey(r, c);
      const center = getCellCenter(r, c, halfCols, rows);
      const openDirs = new Set<CardinalDir>(passages.get(key) ?? []);
      const extDir = externalDirByCell.get(key);
      if (extDir) openDirs.add(extDir);

      const x0 = center.x - 0.5;
      const x1 = center.x + 0.5;
      const y0 = center.y - 0.5;
      const y1 = center.y + 0.5;

      if (!openDirs.has('N')) pushWall(x0, y0, x1, y0);
      if (!openDirs.has('S')) pushWall(x0, y1, x1, y1);
      if (!openDirs.has('W')) pushWall(x0, y0, x0, y1);
      if (!openDirs.has('E')) pushWall(x1, y0, x1, y1);
    }
  }

  if (bridgeRow !== null) {
    const leftBridge = getCellCenter(bridgeRow, halfCols - 1, halfCols, rows);
    const rightBridge = getCellCenter(bridgeRow, halfCols, halfCols, rows);
    pushWall(leftBridge.x + 0.5, leftBridge.y - 0.5, rightBridge.x - 0.5, rightBridge.y - 0.5);
    pushWall(leftBridge.x + 0.5, leftBridge.y + 0.5, rightBridge.x - 0.5, rightBridge.y + 0.5);
  }

  // Build smooth centerline Solution Track(s)
  const solutions: SolutionTrack[] = [];
  if (hemisphereMode === 'connected') {
    const startOpening = openings[0];
    const finishOpening = openings[1];
    const seq = bestPathSet[0] ?? [];
    solutions.push({
      id: 'connected-solution',
      pathD: buildSmoothSolutionPath(
        seq,
        startOpening.wallEnd,
        finishOpening.wallEnd,
        halfCols,
        rows
      ),
      startPoint: startOpening.wallEnd,
      endPoint: finishOpening.wallEnd,
      stepCount: seq.length,
    });
  } else {
    const startL = openings[0];
    const finishL = openings[1];
    const startR = openings[2];
    const finishR = openings[3];
    const seqL = bestPathSet[0] ?? [];
    const seqR = bestPathSet[1] ?? [];
    solutions.push(
      {
        id: 'left-solution',
        pathD: buildSmoothSolutionPath(seqL, startL.wallEnd, finishL.wallEnd, halfCols, rows),
        startPoint: startL.wallEnd,
        endPoint: finishL.wallEnd,
        stepCount: seqL.length,
      },
      {
        id: 'right-solution',
        pathD: buildSmoothSolutionPath(seqR, startR.wallEnd, finishR.wallEnd, halfCols, rows),
        startPoint: startR.wallEnd,
        endPoint: finishR.wallEnd,
        stepCount: seqR.length,
      }
    );
  }

  // Compute tight geometry bounds including outer walls & open mouth extensions
  const maxX = FISSURE_HALF_OFFSET + (halfCols - 1) + 0.55;
  const minX = -maxX;
  const topPad = 0.96;
  const bottomPad = hemisphereMode === 'dual' ? 0.96 : 0.55;
  const minY = -(rows - 1) / 2 - topPad;
  const maxY = (rows - 1) / 2 + bottomPad;

  const innerCorridorWidth = Math.max(0.24, cfg.outerCorridorWidth - cfg.wallLineWeight * 2);
  const bulbInnerRadius = Math.max(0.14, cfg.bulbOuterRadius - cfg.wallLineWeight);

  return {
    seed,
    difficulty,
    hemisphereMode,
    halfCols,
    rows,
    bounds: {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
    metrics: {
      outerCorridorWidth: cfg.outerCorridorWidth,
      innerCorridorWidth,
      wallLineWeight: cfg.wallLineWeight,
      bulbOuterRadius: cfg.bulbOuterRadius,
      bulbInnerRadius,
      classicWallWeight: cfg.classicWallWeight,
      solutionStrokeWeight: cfg.solutionStrokeWeight,
    },
    corridorPathD: corridorSegments.join(' '),
    deadEndBulbs,
    openings,
    classicWallsPathD: wallSegments.join(' '),
    solutions,
    totalCells,
    solutionLength: solutions.reduce((sum, s) => sum + s.stepCount, 0),
  };
}

/**
 * Deterministically derives puzzle seeds for a multi-puzzle pack (1 to 4 unique puzzles).
 */
export function derivePackSeeds(baseSeed: number, count: number): number[] {
  const seeds: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const derived = ((baseSeed + i * 7919) % 990000) + 1000;
    seeds.push(derived);
  }
  return seeds;
}
