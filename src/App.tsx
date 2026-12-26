import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Lock, Shuffle } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { BrainMazeCanvas, THEME_OPTIONS } from './components/BrainMazeCanvas';
import type {
  CorridorStyle,
  DifficultyLevel,
  HemisphereMode,
  HostContext,
  HostTier,
  PaperSize,
  PuzzleCount,
  ThemeId,
  ToastNotice,
} from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';
import { derivePackSeeds, generateBrainMaze } from './utils/brainMazeEngine';

interface BrainMazeFormState extends Record<string, unknown> {
  title: string;
  subtitle: string;
  difficulty: DifficultyLevel;
  hemisphereMode: HemisphereMode;
  corridorStyle: CorridorStyle;
  puzzleCount: PuzzleCount;
  includeAnswerKey: boolean;
  showNameDate: boolean;
  showMarkers: boolean;
  seed: number;
  paperSize: PaperSize;
  themeId: ThemeId;
}

const TOOL_SLUG = 'brain-maze-generator';
const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);

const DEFAULT_FORM_STATE: BrainMazeFormState = {
  title: 'Brain Maze Challenge',
  subtitle: 'Trace a continuous path from Start to Finish without crossing any walls.',
  difficulty: 'medium',
  hemisphereMode: 'connected',
  corridorStyle: 'brain-fold',
  puzzleCount: 1,
  includeAnswerKey: true,
  showNameDate: false,
  showMarkers: true,
  seed: 4821,
  paperSize: 'letter',
  themeId: 'ink-saver',
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_DIFFICULTIES: readonly DifficultyLevel[] = ['easy', 'medium', 'hard'];
const VALID_MODES: readonly HemisphereMode[] = ['connected', 'dual'];
const VALID_STYLES: readonly CorridorStyle[] = ['brain-fold', 'classic-walls'];
const VALID_PUZZLE_COUNTS: readonly PuzzleCount[] = [1, 2, 3, 4];

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: BrainMazeFormState
): BrainMazeFormState {
  const title =
    typeof raw.title === 'string' ? raw.title.slice(0, 80) : defaults.title;
  const subtitle =
    typeof raw.subtitle === 'string' ? raw.subtitle.slice(0, 110) : defaults.subtitle;
  const difficulty: DifficultyLevel =
    typeof raw.difficulty === 'string' &&
    (VALID_DIFFICULTIES as readonly string[]).includes(raw.difficulty)
      ? (raw.difficulty as DifficultyLevel)
      : defaults.difficulty;
  const hemisphereMode: HemisphereMode =
    typeof raw.hemisphereMode === 'string' &&
    (VALID_MODES as readonly string[]).includes(raw.hemisphereMode)
      ? (raw.hemisphereMode as HemisphereMode)
      : defaults.hemisphereMode;
  const corridorStyle: CorridorStyle =
    typeof raw.corridorStyle === 'string' &&
    (VALID_STYLES as readonly string[]).includes(raw.corridorStyle)
      ? (raw.corridorStyle as CorridorStyle)
      : defaults.corridorStyle;
  const puzzleCount: PuzzleCount =
    typeof raw.puzzleCount === 'number' &&
    (VALID_PUZZLE_COUNTS as readonly number[]).includes(raw.puzzleCount)
      ? (raw.puzzleCount as PuzzleCount)
      : defaults.puzzleCount;
  const includeAnswerKey =
    typeof raw.includeAnswerKey === 'boolean'
      ? raw.includeAnswerKey
      : defaults.includeAnswerKey;
  const showNameDate =
    typeof raw.showNameDate === 'boolean' ? raw.showNameDate : defaults.showNameDate;
  const showMarkers =
    typeof raw.showMarkers === 'boolean' ? raw.showMarkers : defaults.showMarkers;
  const seed =
    typeof raw.seed === 'number' &&
    Number.isInteger(raw.seed) &&
    raw.seed >= 1000 &&
    raw.seed <= 999999
      ? raw.seed
      : defaults.seed;
  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;
  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  return {
    title,
    subtitle,
    difficulty,
    hemisphereMode,
    corridorStyle,
    puzzleCount,
    includeAnswerKey,
    showNameDate,
    showMarkers,
    seed,
    paperSize,
    themeId,
  };
}

function toSafeFilename(rawTitle: string): string {
  const slug = rawTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

function generateNextSeed(currentSeed: number): number {
  let next = Math.floor(1000 + Math.random() * 990000);
  if (next === currentSeed) {
    next = ((currentSeed + 3571) % 990000) + 1000;
  }
  return next;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const {
    title,
    subtitle,
    difficulty,
    hemisphereMode,
    corridorStyle,
    puzzleCount,
    includeAnswerKey,
    showNameDate,
    showMarkers,
    seed,
    paperSize,
    themeId,
  } = formState;

  const mazes = useMemo(() => {
    const seeds = derivePackSeeds(seed, puzzleCount);
    return seeds.map((puzzleSeed) =>
      generateBrainMaze(puzzleSeed, difficulty, hemisphereMode)
    );
  }, [seed, puzzleCount, difficulty, hemisphereMode]);

  const pageCount = mazes.length + (includeAnswerKey ? 1 : 0);

  const updateFormField = useCallback(
    <K extends keyof BrainMazeFormState>(field: K, value: BrainMazeFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleShuffleSeed = useCallback(() => {
    const nextSeed = generateNextSeed(seed);
    updateFormField('seed', nextSeed);
    showToast({
      tone: 'info',
      title: puzzleCount > 1 ? 'New puzzle pack generated' : 'New brain maze generated',
      detail: `Switched to Seed #${nextSeed} with a freshly solved path.`,
    });
  }, [seed, puzzleCount, updateFormField, showToast]);

  const handleReset = useCallback(() => {
    setFormState(DEFAULT_FORM_STATE);
    showToast({
      tone: 'info',
      title: 'Workspace reset',
      detail: 'Restored default Brain Maze Challenge settings, US Letter, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(title);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector sheets for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector sheets found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const controls = (
    <>
      {/* 1. Sheet Content */}
      <section aria-labelledby="section-content" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-content" className="text-xs font-semibold text-slate-900">
            1. Sheet Content
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sheet-title" className="text-xs font-medium text-slate-700">
              Worksheet Title
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {title.length}/80
            </span>
          </div>
          <input
            id="sheet-title"
            type="text"
            value={title}
            maxLength={80}
            onChange={(e) => updateFormField('title', e.target.value)}
            placeholder="Brain Maze Challenge"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sheet-subtitle" className="text-xs font-medium text-slate-700">
              Subtitle
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {subtitle.length}/110
            </span>
          </div>
          <input
            id="sheet-subtitle"
            type="text"
            value={subtitle}
            maxLength={110}
            onChange={(e) => updateFormField('subtitle', e.target.value)}
            placeholder="Trace a continuous path from Start to Finish without crossing any walls."
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 cursor-pointer select-none transition-colors">
            <input
              type="checkbox"
              checked={showMarkers}
              onChange={(e) => updateFormField('showMarkers', e.target.checked)}
              className="w-4 h-4 rounded accent-slate-900 cursor-pointer shrink-0"
            />
            <span className="text-xs font-medium text-slate-700 leading-tight">
              Start &amp; Finish
            </span>
          </label>

          <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 cursor-pointer select-none transition-colors">
            <input
              type="checkbox"
              checked={showNameDate}
              onChange={(e) => updateFormField('showNameDate', e.target.checked)}
              className="w-4 h-4 rounded accent-slate-900 cursor-pointer shrink-0"
            />
            <span className="text-xs font-medium text-slate-700 leading-tight">
              Name &amp; Date
            </span>
          </label>
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Maze Settings */}
      <section aria-labelledby="section-maze" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-maze" className="text-xs font-semibold text-slate-900">
            2. Maze Settings
          </h2>
          <span className="text-[11px] text-slate-400 font-mono font-tabular whitespace-nowrap">
            Seed #{seed}
          </span>
        </div>

        {/* Difficulty */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">Difficulty</span>
          <div
            role="group"
            aria-label="Maze difficulty"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {(
              [
                { id: 'easy', label: 'Easy' },
                { id: 'medium', label: 'Medium' },
                { id: 'hard', label: 'Hard' },
              ] as const
            ).map((item) => {
              const selected = difficulty === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateFormField('difficulty', item.id)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hemisphere Mode */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">Hemisphere Mode</span>
          <div
            role="group"
            aria-label="Hemisphere mode"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {(
              [
                { id: 'connected', label: 'Connected Brain' },
                { id: 'dual', label: 'Dual Hemispheres' },
              ] as const
            ).map((item) => {
              const selected = hemisphereMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateFormField('hemisphereMode', item.id)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Corridor Style */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">Corridor Style</span>
          <div
            role="group"
            aria-label="Corridor style"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {(
              [
                { id: 'brain-fold', label: 'Brain Fold' },
                { id: 'classic-walls', label: 'Classic Walls' },
              ] as const
            ).map((item) => {
              const selected = corridorStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateFormField('corridorStyle', item.id)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Puzzles in Pack */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">Puzzles in Pack</span>
            <span className="text-[11px] text-slate-500 font-tabular">
              {pageCount} {pageCount === 1 ? 'page' : 'pages'} total
            </span>
          </div>
          <div
            role="group"
            aria-label="Number of unique puzzles"
            className="grid grid-cols-4 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {VALID_PUZZLE_COUNTS.map((count) => {
              const selected = puzzleCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateFormField('puzzleCount', count)}
                  className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium font-tabular whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {count}
                </button>
              );
            })}
          </div>
        </div>

        {/* Include Answer Key Page */}
        <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 cursor-pointer select-none transition-colors">
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-800 block leading-snug">
              Include Answer Key page
            </span>
            <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
              Appends solved path sheet at end of PDF
            </span>
          </div>
          <input
            type="checkbox"
            checked={includeAnswerKey}
            onChange={(e) => updateFormField('includeAnswerKey', e.target.checked)}
            className="w-4 h-4 rounded accent-slate-900 cursor-pointer shrink-0"
          />
        </label>

        {/* Generate New Maze Button */}
        <button
          type="button"
          onClick={handleShuffleSeed}
          className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-white text-slate-900 border border-slate-300 hover:border-slate-900 hover:bg-slate-50 active:bg-slate-100 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          <Shuffle className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
          <span>{puzzleCount > 1 ? 'Generate New Puzzle Pack' : 'Generate New Maze'}</span>
        </button>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            3. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/15 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Paper Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 24–65 lb (90–176 gsm) matte paper
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; in your PDF viewer so corridor widths, dead-end
          bulbs, and 36 pt safe margins stay crisp and proportional.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Ink-Friendly &amp; Dark Themes
          </strong>
          Use <strong>Ink Saver</strong> for everyday pencil handouts, or matte cardstock for
          full-bleed <strong>Midnight Chalkboard</strong> and <strong>Deep Blueprint</strong>{' '}
          posters.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Reusable Dry-Erase Sleeves
          </strong>
          Slip printed puzzle sheets into clear dry-erase pockets for classrooms, therapy rooms,
          or family puzzle nights—and keep the Answer Key handy.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle="Brain Maze Generator"
      toolSubtitle="Customize difficulty, corridor style, puzzle pack & themes"
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <BrainMazeCanvas
          title={title}
          subtitle={subtitle}
          mazes={mazes}
          corridorStyle={corridorStyle}
          includeAnswerKey={includeAnswerKey}
          showNameDate={showNameDate}
          showMarkers={showMarkers}
          paper={paper}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
