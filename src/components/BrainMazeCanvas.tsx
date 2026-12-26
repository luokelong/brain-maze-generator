import React from 'react';
import type {
  CorridorStyle,
  DifficultyLevel,
  HemisphereMode,
  HostTier,
  PaperConfig,
  ThemeId,
  ThemeOption,
} from '../types/print';
import type { BrainMazeGeometry, MouthOpening } from '../utils/brainMazeEngine';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white corridors for low-ink printing',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#6B7280]'],
  },
  {
    id: 'midnight-chalkboard',
    name: 'Midnight Chalkboard',
    description: 'Matte charcoal canvas with chalk-white brain folds',
    isPro: true,
    swatchClasses: ['bg-[#161618]', 'bg-[#F4F4F5]', 'bg-[#F59E0B]'],
  },
  {
    id: 'deep-blueprint',
    name: 'Deep Blueprint',
    description: 'Architectural cyanotype navy with precision lines',
    isPro: true,
    swatchClasses: ['bg-[#0F2544]', 'bg-[#E2F1FF]', 'bg-[#60A5FA]'],
  },
  {
    id: 'warm-terracotta',
    name: 'Warm Terracotta',
    description: 'Archival sand paper with earthy terracotta folds',
    isPro: true,
    swatchClasses: ['bg-[#FAF5EE]', 'bg-[#C66B4E]', 'bg-[#3A2B24]'],
  },
];

interface ThemeVectorPalette {
  pageFill: string;
  corridorWall: string;
  corridorInner: string;
  answerWall: string;
  solutionStroke: string;
  headingFill: string;
  subtitleFill: string;
  mutedFill: string;
  dividerStroke: string;
  markerFill: string;
  watermarkFill: string;
  titleFont: string;
  bodyFont: string;
  metaFont: string;
  isBlueprint: boolean;
}

const THEME_PALETTES: Record<ThemeId, ThemeVectorPalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    corridorWall: '#111111',
    corridorInner: '#FFFFFF',
    answerWall: '#9CA3AF',
    solutionStroke: '#111111',
    headingFill: '#111111',
    subtitleFill: '#4B5563',
    mutedFill: '#6B7280',
    dividerStroke: '#E5E7EB',
    markerFill: '#111111',
    watermarkFill: '#9CA3AF',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    metaFont: '"Courier", monospace',
    isBlueprint: false,
  },
  'midnight-chalkboard': {
    pageFill: '#161618',
    corridorWall: '#F4F4F5',
    corridorInner: '#161618',
    answerWall: '#52525B',
    solutionStroke: '#F59E0B',
    headingFill: '#FAFAFA',
    subtitleFill: '#A1A1AA',
    mutedFill: '#71717A',
    dividerStroke: '#27272A',
    markerFill: '#F4F4F5',
    watermarkFill: '#71717A',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    metaFont: '"Courier", monospace',
    isBlueprint: false,
  },
  'deep-blueprint': {
    pageFill: '#0F2544',
    corridorWall: '#E2F1FF',
    corridorInner: '#0F2544',
    answerWall: '#3A669C',
    solutionStroke: '#FBBF24',
    headingFill: '#F0F8FF',
    subtitleFill: '#93C5FD',
    mutedFill: '#60A5FA',
    dividerStroke: '#1E3F6E',
    markerFill: '#BFDBFE',
    watermarkFill: '#60A5FA',
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    metaFont: '"Courier", monospace',
    isBlueprint: true,
  },
  'warm-terracotta': {
    pageFill: '#FAF5EE',
    corridorWall: '#C66B4E',
    corridorInner: '#FAF5EE',
    answerWall: '#DFB3A3',
    solutionStroke: '#2F6B55',
    headingFill: '#3A2B24',
    subtitleFill: '#785B4C',
    mutedFill: '#8B7062',
    dividerStroke: '#E6D8C8',
    markerFill: '#3A2B24',
    watermarkFill: '#9C8375',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    metaFont: '"Courier", monospace',
    isBlueprint: false,
  },
};

const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

const MODE_LABELS: Record<HemisphereMode, string> = {
  connected: 'Connected Brain',
  dual: 'Dual Hemispheres',
};

function clampText(text: string, maxChars: number): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

interface MazeGraphicProps {
  maze: BrainMazeGeometry;
  corridorStyle: CorridorStyle;
  palette: ThemeVectorPalette;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  showMarkers: boolean;
  showSolution: boolean;
  compactMarkers?: boolean;
}

function renderOpeningMarker(
  opening: MouthOpening,
  scale: number,
  translateX: number,
  translateY: number,
  palette: ThemeVectorPalette,
  compact: boolean
) {
  const tx = translateX + opening.markerTip.x * scale;
  const ty = translateY + opening.markerTip.y * scale;
  const isNorth = opening.dir === 'N';
  const arrowH = compact ? 5 : 7.5;
  const arrowHalfW = compact ? 3.2 : 4.6;
  const gapFromMouth = compact ? 5 : 8;
  const fontSize = compact ? 6.5 : 8.5;

  // For START, arrow points INTO the brain; for FINISH, arrow points OUT OF the brain.
  const pointsDown = (isNorth && opening.kind === 'start') || (!isNorth && opening.kind === 'finish');

  const arrowCenterY = isNorth
    ? ty - gapFromMouth - arrowH / 2
    : ty + gapFromMouth + arrowH / 2;

  const topY = arrowCenterY - arrowH / 2;
  const botY = arrowCenterY + arrowH / 2;

  const polygonPoints = pointsDown
    ? `${tx - arrowHalfW},${topY} ${tx + arrowHalfW},${topY} ${tx},${botY}`
    : `${tx},${topY} ${tx + arrowHalfW},${botY} ${tx - arrowHalfW},${botY}`;

  // Offset label slightly laterally away from the central fissure so START and FINISH never crowd each other
  const labelShiftX = opening.hemisphere === 'left' ? -4 : 4;
  const labelAnchor = opening.hemisphere === 'left' ? 'end' : 'start';
  const labelY = isNorth
    ? topY - (compact ? 4 : 6)
    : botY + (compact ? 9 : 12);

  return (
    <g key={opening.id}>
      <polygon points={polygonPoints} fill={palette.markerFill} />
      <text
        x={tx + labelShiftX}
        y={labelY}
        fill={palette.markerFill}
        fontFamily={palette.metaFont}
        fontSize={fontSize}
        fontWeight={700}
        letterSpacing={0.6}
        textAnchor={labelAnchor}
        dominantBaseline="alphabetic"
      >
        {opening.label}
      </text>
    </g>
  );
}

function BrainMazeGraphic({
  maze,
  corridorStyle,
  palette,
  boxX,
  boxY,
  boxW,
  boxH,
  showMarkers,
  showSolution,
  compactMarkers = false,
}: MazeGraphicProps) {
  // Reserve clean headroom/footroom inside the target box when Start/Finish markers are shown
  const markerTopReserve = showMarkers ? (compactMarkers ? 20 : 30) : 6;
  const markerBottomReserve =
    showMarkers && maze.hemisphereMode === 'dual' ? (compactMarkers ? 20 : 30) : 6;

  const availW = Math.max(40, boxW - 12);
  const availH = Math.max(40, boxH - markerTopReserve - markerBottomReserve);

  const scale = Math.min(availW / maze.bounds.width, availH / maze.bounds.height);
  const renderedW = maze.bounds.width * scale;
  const renderedH = maze.bounds.height * scale;

  const originX = boxX + (boxW - renderedW) / 2 - maze.bounds.minX * scale;
  const originY =
    boxY +
    markerTopReserve +
    (availH - renderedH) / 2 -
    maze.bounds.minY * scale;

  const wallColor = showSolution ? palette.answerWall : palette.corridorWall;
  const { metrics } = maze;

  return (
    <g>
      <g transform={`translate(${originX.toFixed(2)} ${originY.toFixed(2)}) scale(${scale.toFixed(4)})`}>
        {corridorStyle === 'brain-fold' ? (
          <g>
            {/* Layer 1: Outer cerebral fold walls + dead-end outer bulbs + flat mouth stubs */}
            <path
              d={maze.corridorPathD}
              fill="none"
              stroke={wallColor}
              strokeWidth={metrics.outerCorridorWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {maze.deadEndBulbs.map((bulb, idx) => (
              <circle
                key={`outer-bulb-${idx}`}
                cx={bulb.x}
                cy={bulb.y}
                r={metrics.bulbOuterRadius}
                fill={wallColor}
              />
            ))}
            {maze.openings.map((op) => (
              <line
                key={`wall-stub-${op.id}`}
                x1={op.wallStart.x}
                y1={op.wallStart.y}
                x2={op.wallEnd.x}
                y2={op.wallEnd.y}
                stroke={wallColor}
                strokeWidth={metrics.outerCorridorWidth}
                strokeLinecap="butt"
              />
            ))}

            {/* Layer 2: Inner hollow corridor cutout + dead-end inner bulbs + open mouth slices */}
            <path
              d={maze.corridorPathD}
              fill="none"
              stroke={palette.corridorInner}
              strokeWidth={metrics.innerCorridorWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {maze.deadEndBulbs.map((bulb, idx) => (
              <circle
                key={`inner-bulb-${idx}`}
                cx={bulb.x}
                cy={bulb.y}
                r={metrics.bulbInnerRadius}
                fill={palette.corridorInner}
              />
            ))}
            {maze.openings.map((op) => (
              <line
                key={`cutout-stub-${op.id}`}
                x1={op.cutoutStart.x}
                y1={op.cutoutStart.y}
                x2={op.cutoutEnd.x}
                y2={op.cutoutEnd.y}
                stroke={palette.corridorInner}
                strokeWidth={metrics.innerCorridorWidth}
                strokeLinecap="butt"
              />
            ))}
          </g>
        ) : (
          <g>
            {/* Classic Walls single-line anatomical labyrinth */}
            <path
              d={maze.classicWallsPathD}
              fill="none"
              stroke={wallColor}
              strokeWidth={metrics.classicWallWeight}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Answer Key Solved Centerline Path */}
        {showSolution ? (
          <g>
            {maze.solutions.map((sol) => (
              <g key={sol.id}>
                <path
                  d={sol.pathD}
                  fill="none"
                  stroke={palette.solutionStroke}
                  strokeWidth={metrics.solutionStrokeWeight}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="0.42 0.34"
                />
                <circle
                  cx={sol.startPoint.x}
                  cy={sol.startPoint.y}
                  r={metrics.solutionStrokeWeight * 1.15}
                  fill={palette.solutionStroke}
                />
                <circle
                  cx={sol.endPoint.x}
                  cy={sol.endPoint.y}
                  r={metrics.solutionStrokeWeight * 1.15}
                  fill={palette.solutionStroke}
                />
              </g>
            ))}
          </g>
        ) : null}
      </g>

      {/* Crisp External START / FINISH Markers */}
      {showMarkers
        ? maze.openings.map((opening) =>
            renderOpeningMarker(
              opening,
              scale,
              originX,
              originY,
              palette,
              compactMarkers
            )
          )
        : null}
    </g>
  );
}

export interface BrainMazeCanvasProps {
  title: string;
  subtitle: string;
  mazes: BrainMazeGeometry[];
  corridorStyle: CorridorStyle;
  includeAnswerKey: boolean;
  showNameDate: boolean;
  showMarkers: boolean;
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

export function BrainMazeCanvas({
  title,
  subtitle,
  mazes,
  corridorStyle,
  includeAnswerKey,
  showNameDate,
  showMarkers,
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: BrainMazeCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const centerX = widthPt / 2;
  const footerY = innerY + innerH - 8;

  const totalPages = mazes.length + (includeAnswerKey ? 1 : 0);
  const displayTitle = clampText(title || 'Brain Maze Challenge', 46);
  const displaySubtitle = clampText(
    subtitle || 'Trace a continuous path from Start to Finish without crossing any walls.',
    78
  );

  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  const renderBlueprintTicks = () => {
    if (!palette.isBlueprint) return null;
    const tick = 10;
    const x0 = innerX;
    const y0 = innerY;
    const x1 = innerX + innerW;
    const y1 = innerY + innerH;
    return (
      <g>
        <path
          d={`M ${x0} ${y0 + tick} L ${x0} ${y0} L ${x0 + tick} ${y0} M ${x1 - tick} ${y0} L ${x1} ${y0} L ${x1} ${y0 + tick} M ${x0} ${y1 - tick} L ${x0} ${y1} L ${x0 + tick} ${y1} M ${x1 - tick} ${y1} L ${x1} ${y1} L ${x1} ${y1 - tick}`}
          fill="none"
          stroke={palette.mutedFill}
          strokeWidth={0.9}
          strokeLinecap="square"
        />
      </g>
    );
  };

  const renderFooter = (leftText: string, pageNumber: number) => (
    <g>
      <line
        x1={innerX}
        y1={footerY - 14}
        x2={innerX + innerW}
        y2={footerY - 14}
        stroke={palette.dividerStroke}
        strokeWidth={0.6}
      />
      <text
        x={innerX}
        y={footerY}
        fill={palette.mutedFill}
        fontFamily={palette.metaFont}
        fontSize={7.5}
        textAnchor="start"
        dominantBaseline="alphabetic"
      >
        {leftText}
      </text>

      {showFreeWatermark ? (
        <text
          x={centerX}
          y={footerY}
          fill={palette.watermarkFill}
          fontFamily={palette.bodyFont}
          fontSize={8}
          fontWeight={400}
          letterSpacing={0.35}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          PrintReadyTool.com
        </text>
      ) : null}

      <text
        x={innerX + innerW}
        y={footerY}
        fill={palette.headingFill}
        fontFamily={palette.metaFont}
        fontSize={7.5}
        fontWeight={700}
        textAnchor="end"
        dominantBaseline="alphabetic"
      >
        {`Page ${pageNumber} of ${totalPages}`}
      </text>
    </g>
  );

  return (
    <>
      {/* Puzzle Pages (1 to 4 unique Brain Mazes) */}
      {mazes.map((maze, index) => {
        const pageNumber = index + 1;
        const isMultiPack = mazes.length > 1;
        const headerBaseY = innerY + 24;
        const hasSubtitle = displaySubtitle.length > 0;

        const nameDateY = hasSubtitle ? headerBaseY + 42 : headerBaseY + 24;
        const dividerY = showNameDate
          ? nameDateY + 12
          : hasSubtitle
            ? headerBaseY + 26
            : headerBaseY + 12;

        const mazeAreaTop = dividerY + 14;
        const mazeAreaBottom = footerY - 26;
        const mazeAreaH = Math.max(160, mazeAreaBottom - mazeAreaTop);

        const diffLabel = DIFFICULTY_LABELS[maze.difficulty];
        const modeLabel = MODE_LABELS[maze.hemisphereMode];
        const footerLeft = isMultiPack
          ? `Puzzle ${pageNumber} · ${diffLabel} · ${modeLabel} · #${maze.seed}`
          : `${diffLabel} · ${modeLabel} · Seed #${maze.seed}`;

        return (
          <div
            key={`${paper.id}-puzzle-${index}-${maze.seed}`}
            className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
          >
            <svg
              ref={(el) => onRegisterSvg(index, el)}
              xmlns="http://www.w3.org/2000/svg"
              width={widthPt}
              height={heightPt}
              viewBox={`0 0 ${widthPt} ${heightPt}`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-auto block"
              role="img"
              aria-label={`${displayTitle} - Puzzle ${pageNumber} of ${mazes.length}`}
            >
              {/* Full-bleed flat background */}
              <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

              {renderBlueprintTicks()}

              {/* Minimalist Sheet Header */}
              <text
                x={centerX}
                y={headerBaseY}
                fill={palette.headingFill}
                fontFamily={palette.titleFont}
                fontSize={21}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                {isMultiPack ? `${displayTitle} · #${pageNumber}` : displayTitle}
              </text>

              {hasSubtitle ? (
                <text
                  x={centerX}
                  y={headerBaseY + 18}
                  fill={palette.subtitleFill}
                  fontFamily={palette.bodyFont}
                  fontSize={10.5}
                  fontWeight={400}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {displaySubtitle}
                </text>
              ) : null}

              {/* Optional Classroom Name & Date Line */}
              {showNameDate ? (
                <g>
                  <text
                    x={innerX}
                    y={nameDateY}
                    fill={palette.mutedFill}
                    fontFamily={palette.bodyFont}
                    fontSize={9}
                    fontWeight={600}
                    textAnchor="start"
                    dominantBaseline="alphabetic"
                  >
                    Name:
                  </text>
                  <line
                    x1={innerX + 34}
                    y1={nameDateY + 1}
                    x2={innerX + innerW * 0.62}
                    y2={nameDateY + 1}
                    stroke={palette.dividerStroke}
                    strokeWidth={0.9}
                  />

                  <text
                    x={innerX + innerW * 0.68}
                    y={nameDateY}
                    fill={palette.mutedFill}
                    fontFamily={palette.bodyFont}
                    fontSize={9}
                    fontWeight={600}
                    textAnchor="start"
                    dominantBaseline="alphabetic"
                  >
                    Date:
                  </text>
                  <line
                    x1={innerX + innerW * 0.68 + 28}
                    y1={nameDateY + 1}
                    x2={innerX + innerW}
                    y2={nameDateY + 1}
                    stroke={palette.dividerStroke}
                    strokeWidth={0.9}
                  />
                </g>
              ) : null}

              <line
                x1={innerX}
                y1={dividerY}
                x2={innerX + innerW}
                y2={dividerY}
                stroke={palette.dividerStroke}
                strokeWidth={0.6}
              />

              {/* Centerpiece Vector Brain Maze */}
              <BrainMazeGraphic
                maze={maze}
                corridorStyle={corridorStyle}
                palette={palette}
                boxX={innerX}
                boxY={mazeAreaTop}
                boxW={innerW}
                boxH={mazeAreaH}
                showMarkers={showMarkers}
                showSolution={false}
              />

              {/* Footer */}
              {renderFooter(footerLeft, pageNumber)}
            </svg>
          </div>
        );
      })}

      {/* Optional Dedicated Answer Key Page */}
      {includeAnswerKey ? (
        <div
          key={`${paper.id}-answer-key-${mazes.length}`}
          className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
        >
          <svg
            ref={(el) => onRegisterSvg(mazes.length, el)}
            xmlns="http://www.w3.org/2000/svg"
            width={widthPt}
            height={heightPt}
            viewBox={`0 0 ${widthPt} ${heightPt}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-auto block"
            role="img"
            aria-label={`${displayTitle} - Answer Key`}
          >
            <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

            {renderBlueprintTicks()}

            {/* Answer Key Header */}
            <text
              x={centerX}
              y={innerY + 24}
              fill={palette.headingFill}
              fontFamily={palette.titleFont}
              fontSize={20}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              {`${displayTitle} — Answer Key`}
            </text>
            <text
              x={centerX}
              y={innerY + 41}
              fill={palette.subtitleFill}
              fontFamily={palette.bodyFont}
              fontSize={10}
              fontWeight={400}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              {mazes.length === 1
                ? `Solved path · ${DIFFICULTY_LABELS[mazes[0].difficulty]} · ${MODE_LABELS[mazes[0].hemisphereMode]}`
                : `Solved paths for Puzzles 1–${mazes.length} · ${DIFFICULTY_LABELS[mazes[0].difficulty]} · ${MODE_LABELS[mazes[0].hemisphereMode]}`}
            </text>

            <line
              x1={innerX}
              y1={innerY + 52}
              x2={innerX + innerW}
              y2={innerY + 52}
              stroke={palette.dividerStroke}
              strokeWidth={0.6}
            />

            {/* Adaptive 1-up, 2-up, or 2x2 Solution Layout */}
            {(() => {
              const gridTop = innerY + 64;
              const gridBottom = footerY - 24;
              const gridH = Math.max(180, gridBottom - gridTop);

              if (mazes.length === 1) {
                return (
                  <BrainMazeGraphic
                    maze={mazes[0]}
                    corridorStyle={corridorStyle}
                    palette={palette}
                    boxX={innerX}
                    boxY={gridTop}
                    boxW={innerW}
                    boxH={gridH}
                    showMarkers={showMarkers}
                    showSolution={true}
                  />
                );
              }

              if (mazes.length === 2) {
                const gapY = 18;
                const slotH = (gridH - gapY) / 2;
                const captionH = 16;
                return mazes.map((maze, i) => {
                  const slotY = gridTop + i * (slotH + gapY);
                  return (
                    <g key={`ans-2up-${maze.seed}`}>
                      <text
                        x={centerX}
                        y={slotY + 11}
                        fill={palette.headingFill}
                        fontFamily={palette.metaFont}
                        fontSize={9}
                        fontWeight={700}
                        textAnchor="middle"
                        dominantBaseline="alphabetic"
                      >
                        {`Puzzle ${i + 1} Solution · Seed #${maze.seed}`}
                      </text>
                      <BrainMazeGraphic
                        maze={maze}
                        corridorStyle={corridorStyle}
                        palette={palette}
                        boxX={innerX}
                        boxY={slotY + captionH}
                        boxW={innerW}
                        boxH={slotH - captionH}
                        showMarkers={showMarkers}
                        showSolution={true}
                        compactMarkers={true}
                      />
                    </g>
                  );
                });
              }

              // 3 or 4 puzzles: crisp 2x2 grid (if 3, center the 3rd on row 2)
              const gapX = 18;
              const gapY = 18;
              const cellW = (innerW - gapX) / 2;
              const cellH = (gridH - gapY) / 2;
              const captionH = 16;

              return mazes.map((maze, i) => {
                const row = Math.floor(i / 2);
                const col = i % 2;
                const isCenteredThird = mazes.length === 3 && i === 2;
                const slotX = isCenteredThird
                  ? innerX + (innerW - cellW) / 2
                  : innerX + col * (cellW + gapX);
                const slotY = gridTop + row * (cellH + gapY);

                return (
                  <g key={`ans-2x2-${maze.seed}`}>
                    <text
                      x={slotX + cellW / 2}
                      y={slotY + 11}
                      fill={palette.headingFill}
                      fontFamily={palette.metaFont}
                      fontSize={8.5}
                      fontWeight={700}
                      textAnchor="middle"
                      dominantBaseline="alphabetic"
                    >
                      {`Puzzle ${i + 1} · #${maze.seed}`}
                    </text>
                    <BrainMazeGraphic
                      maze={maze}
                      corridorStyle={corridorStyle}
                      palette={palette}
                      boxX={slotX}
                      boxY={slotY + captionH}
                      boxW={cellW}
                      boxH={cellH - captionH}
                      showMarkers={showMarkers}
                      showSolution={true}
                      compactMarkers={true}
                    />
                  </g>
                );
              });
            })()}

            {renderFooter(
              `Answer Key · ${mazes.length} ${mazes.length === 1 ? 'Puzzle' : 'Puzzles'}`,
              totalPages
            )}
          </svg>
        </div>
      ) : null}
    </>
  );
}
