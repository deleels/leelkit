import {
  Component,
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode
} from 'react';
import { Star } from 'lucide-react';
import type { ToolComponentProps, ToolDefinition } from '../../types/tool';

type ToolComponentType = React.ComponentType<ToolComponentProps>;
import { useT } from '../../i18n';
import { recordRecentTool, toggleFavorite, useFavorites } from '../../state/favorites-recents';
import {
  fileMatchesTool,
  getModeDefinition,
  loadToolComponent,
  peekToolComponent,
  prefetchTool
} from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';
import { ToolNav } from './ToolNav';

export interface ToolShellContextValue {
  setStatusText: (text: string) => void;
  setHeaderActions: (actions: ReactNode) => void;
}

const ToolShellContext = createContext<ToolShellContextValue>({
  setStatusText: () => undefined,
  setHeaderActions: () => undefined
});

export function useToolShell(): ToolShellContextValue {
  return useContext(ToolShellContext);
}

class ToolErrorBoundary extends Component<
  { children: ReactNode; slug: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prevProps: { slug: string }) {
    if (prevProps.slug !== this.props.slug && this.state.error) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured locally for clean recovery UI
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-6 jk-surface space-y-2">
          <h2 className="text-base font-bold">Local execution error</h2>
          <p className="text-sm text-[var(--ink-muted)]">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="jk-btn-ink !py-2 !px-4 text-sm"
          >
            Reset workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface ToolHeaderBarProps {
  tool: ToolDefinition;
  onNavigate: (canonicalPath: string) => void;
}

export function ToolTopBarHeader({ tool, onNavigate }: ToolHeaderBarProps) {
  const { t, toolMeta } = useT();
  const favorites = useFavorites();
  const starred = favorites.includes(tool.slug);
  const meta = toolMeta(tool.slug);

  return (
    <div className="flex items-center gap-2 min-w-0">
      <button
        type="button"
        onClick={() => onNavigate(`/${tool.category}/`)}
        className="flex items-center gap-2 min-w-0 text-sm text-[var(--ink-muted)] cursor-pointer"
      >
        <CategoryIcon category={tool.category} className="w-7 h-7" />
        <span className="jk-link truncate">{t(`categories.${tool.category}.name`)}</span>
      </button>
      <span className="text-sm text-[var(--ink-muted)] max-sm:hidden" aria-hidden="true">/</span>
      <span className="text-sm font-semibold truncate max-sm:hidden">{meta.name}</span>

      <button
        type="button"
        onClick={() => toggleFavorite(tool.slug)}
        aria-label={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
        aria-pressed={starred}
        title={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
        className="p-2 rounded-full hover:bg-white/60 transition-colors cursor-pointer shrink-0"
      >
        <Star
          className="w-4 h-4"
          fill={starred ? 'var(--accent-star)' : 'none'}
          stroke={starred ? '#9a6b00' : 'currentColor'}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

export interface ToolShellProps {
  tool: ToolDefinition;
  /** The slug in the URL: the tool's own slug or one of its modes. */
  activeMode?: string;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
  onNavigate: (canonicalPath: string) => void;
  onHeaderActionsChange?: (actions: ReactNode) => void;
}

export function ToolShell({
  tool,
  activeMode,
  initialFile,
  onClearInitialFile,
  onNavigate,
  onHeaderActionsChange
}: ToolShellProps) {
  const { t, toolMeta, modeMeta } = useT();
  const [statusText, setStatusText] = useState<string>('');
  // A grouped tool renders the definition of its active mode, so each mode keeps its own component.
  const modeSlug = activeMode && tool.modes?.includes(activeMode) ? activeMode : tool.slug;
  const modeTool = useMemo(() => getModeDefinition(modeSlug) ?? tool, [modeSlug, tool]);
  // File types this tool opens, from its extensions.
  const acceptedTypes = useMemo(() => {
    const extensions = [...new Set((modeTool.accepts?.extensions ?? []).map((ext) => ext.replace(/^\./, '').toUpperCase()))];
    return extensions.length > 18 ? [...extensions.slice(0, 18), `+${extensions.length - 18}`] : extensions;
  }, [modeTool]);

  // A component that is already loaded renders at once, so switching tabs shows no loading state.
  const [ToolComponent, setToolComponent] = useState<ToolComponentType | null>(() =>
    peekToolComponent(modeTool)
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  // The last file the user picked or dropped in this tool. A tab switch passes it to the next
  // mode when that mode accepts the file, so the user does not have to pick it again.
  const lastFileRef = useRef<File | null>(initialFile ?? null);
  const [carriedFile, setCarriedFile] = useState<File | null>(null);
  const previousModeRef = useRef(modeTool.slug);

  useEffect(() => {
    if (initialFile) lastFileRef.current = initialFile;
  }, [initialFile]);

  useEffect(() => {
    if (previousModeRef.current === modeTool.slug) return;
    previousModeRef.current = modeTool.slug;
    const file = lastFileRef.current;
    setCarriedFile(file && fileMatchesTool(file, modeTool) ? file : null);
  }, [modeTool]);

  useEffect(() => {
    // A different tool starts without a carried file.
    lastFileRef.current = initialFile ?? null;
    setCarriedFile(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.slug]);

  const rememberInputFile = useCallback((event: React.FormEvent<HTMLElement>) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === 'file' && target.files?.[0]) {
      lastFileRef.current = target.files[0];
    }
  }, []);

  const rememberDroppedFile = useCallback((event: React.DragEvent<HTMLElement>) => {
    const file = event.dataTransfer?.files?.[0];
    if (file) lastFileRef.current = file;
  }, []);

  const clearInitialFile = useCallback(() => {
    setCarriedFile(null);
    onClearInitialFile?.();
  }, [onClearInitialFile]);

  useEffect(() => {
    recordRecentTool(tool.slug);
  }, [tool.slug]);

  useEffect(() => {
    setStatusText('');
    onHeaderActionsChange?.(null);
  }, [modeTool.slug, onHeaderActionsChange]);

  useEffect(() => {
    let mounted = true;
    setLoadError(null);
    const ready = peekToolComponent(modeTool);
    if (ready) {
      setToolComponent(() => ready);
      return;
    }
    setToolComponent(null);
    loadToolComponent(modeTool)
      .then((component) => {
        if (mounted) {
          setToolComponent(() => component);
        }
      })
      .catch((err: unknown) => {
        if (mounted) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load tool');
        }
      });
    return () => {
      mounted = false;
    };
  }, [modeTool]);

  // Load the other sections' code while the browser is idle, so their tabs open without a wait.
  useEffect(() => {
    const modes = Object.values(tool.sections ?? {}).map(([first]) => first);
    if (modes.length < 2) return;
    const run = () => modes.forEach((slug) => prefetchTool(slug));
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = globalThis.setTimeout(run, 1500);
    return () => globalThis.clearTimeout(id);
  }, [tool]);

  const contextValue = useMemo<ToolShellContextValue>(
    () => ({
      setStatusText,
      setHeaderActions: (actions) => onHeaderActionsChange?.(actions)
    }),
    [onHeaderActionsChange]
  );

  const meta = toolMeta(tool.slug);

  return (
    <ToolShellContext.Provider value={contextValue}>
      <div className="flex flex-col min-h-[calc(100vh-60px)]">
        {/* Interactive Workspace */}
        <section
          aria-label={meta.name}
          className="flex-1 px-[var(--edge)] pt-6 sm:pt-9 pb-5"
          onChangeCapture={rememberInputFile}
          onDropCapture={rememberDroppedFile}
        >
          <header className="mb-5 sm:mb-7 max-w-3xl">
            <h1
              data-enter
              className="text-[clamp(1.6rem,3.2vw,2.4rem)] font-extrabold leading-[1.05] tracking-[-0.035em] text-balance"
            >
              {meta.name}
            </h1>
            <p data-enter="2" className="mt-2 text-[0.95rem] leading-relaxed text-[var(--ink-muted)] max-w-2xl">
              {modeTool.slug !== tool.slug ? modeMeta(modeTool.slug).shortDesc : meta.shortDesc}
            </p>
          </header>
          <ToolNav tool={tool} activeMode={modeSlug} onNavigate={onNavigate} />
          <ToolErrorBoundary slug={modeTool.slug}>
            {loadError ? (
              <div className="p-6 jk-surface space-y-2">
                <h2 className="text-base font-bold">{t('toolShell.toolUnavailableTitle')}</h2>
                <p className="text-sm text-[var(--ink-muted)]">{loadError}</p>
              </div>
            ) : ToolComponent ? (
              <Suspense
                fallback={
                  <div className="p-8 jk-surface text-sm text-[var(--ink-muted)]">
                    {t('toolShell.loadingTool')}
                  </div>
                }
              >
                <ToolComponent
                  key={modeTool.slug}
                  tool={modeTool}
                  initialFile={initialFile ?? carriedFile}
                  onClearInitialFile={clearInitialFile}
                />
              </Suspense>
            ) : (
              <div className="p-8 jk-surface text-sm text-[var(--ink-muted)]">
                {t('toolShell.loadingTool')}
              </div>
            )}
          </ToolErrorBoundary>
        </section>

        {/* Status of the tool, then the files it opens */}
        <div className="px-[var(--edge)] pb-28 lg:pb-8 text-[0.8rem] flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[var(--ink-muted)]">
          <span className="flex items-center gap-2 font-semibold text-[var(--ok-text)]">
            <span className="w-2 h-2 rounded-full bg-[#2f9e44] inline-block" aria-hidden="true" />
            <span>{statusText || t('toolShell.statusReady')}</span>
          </span>
          <span>
            {acceptedTypes.length > 0 && `${t('toolShell.opensLabel')} ${acceptedTypes.join(', ')} · `}
            {t('toolShell.statusFooter')}
          </span>
        </div>
      </div>
    </ToolShellContext.Provider>
  );
}
