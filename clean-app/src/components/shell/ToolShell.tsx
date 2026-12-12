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
import { GitFork, Star } from 'lucide-react';
import type { ToolComponentProps, ToolDefinition } from '../../types/tool';

type ToolComponentType = React.ComponentType<ToolComponentProps>;
import { useT } from '../../i18n';
import { recordRecentTool, toggleFavorite, useFavorites } from '../../state/favorites-recents';
import {
  fileMatchesTool,
  getModeDefinition,
  getRelatedTools,
  loadToolComponent,
  peekToolComponent,
  prefetchTool
} from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';
import { buildRoutePath, withBasePath } from '../../utils/router';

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

      <button
        type="button"
        onClick={() => {
          document.getElementById('related-tools')?.scrollIntoView({ behavior: 'smooth' });
        }}
        className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hover:bg-white/60 transition-colors rounded-full cursor-pointer shrink-0"
      >
        <GitFork className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{t('toolShell.relatedBtn')}</span>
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

interface ToolModeTabsProps {
  tool: ToolDefinition;
  activeMode: string;
  onNavigate: (canonicalPath: string) => void;
}

function ToolModeTabs({ tool, activeMode, onNavigate }: ToolModeTabsProps) {
  const { modeMeta, toolMeta, locale } = useT();
  const listRef = useRef<HTMLUListElement>(null);
  const modes = tool.modes ?? [];

  // On phones the tabs sit in one row that scrolls sideways. Keep the active tab in view.
  useEffect(() => {
    const list = listRef.current;
    const activeLink = list?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!list || !activeLink || list.scrollWidth <= list.clientWidth) return;
    const item = activeLink.parentElement ?? activeLink;
    list.scrollLeft = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
  }, [activeMode]);

  if (modes.length < 2) return null;

  // Each mode has its own URL, so the tabs are links in a navigation landmark.
  // Arrow keys, Home and End move between them.
  const onKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const index = modes.indexOf(activeMode);
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    let next = -1;
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) {
      next = (index + step + modes.length) % modes.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = modes.length - 1;
    }
    if (next < 0) return;
    event.preventDefault();
    onNavigate(`/tools/${modes[next]}/`);
    requestAnimationFrame(() => {
      listRef.current?.querySelectorAll<HTMLAnchorElement>('a')[next]?.focus();
    });
  };

  return (
    <nav aria-label={toolMeta(tool.slug).name} className="mb-5 sm:mb-6">
      <ul ref={listRef} onKeyDown={onKeyDown} className="jk-tabs relative sm:flex-wrap sm:gap-y-1">
        {modes.map((slug) => {
          const active = slug === activeMode;
          return (
            <li key={slug} className="shrink-0">
              <a
                href={withBasePath(buildRoutePath(`/tools/${slug}/`, locale))}
                aria-current={active ? 'page' : undefined}
                onMouseEnter={() => prefetchTool(slug)}
                onClick={(event) => {
                  // Let modified clicks open a new tab; a plain click switches in place.
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                  event.preventDefault();
                  if (!active) onNavigate(`/tools/${slug}/`);
                }}
                className="jk-tab inline-block"
              >
                {modeMeta(slug).name}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function ToolShell({
  tool,
  activeMode,
  initialFile,
  onClearInitialFile,
  onNavigate,
  onHeaderActionsChange
}: ToolShellProps) {
  const { t, toolMeta, modeMeta, locale } = useT();
  const [statusText, setStatusText] = useState<string>('');
  // A grouped tool renders the definition of its active mode, so each mode keeps its own component.
  const modeSlug = activeMode && tool.modes?.includes(activeMode) ? activeMode : tool.slug;
  const modeTool = useMemo(() => getModeDefinition(modeSlug) ?? tool, [modeSlug, tool]);
  // File types this tool opens, from its extensions, for the About section.
  const acceptedTypes = useMemo(() => {
    const extensions = [...new Set((tool.accepts?.extensions ?? []).map((ext) => ext.replace(/^\./, '').toUpperCase()))];
    return extensions.length > 18 ? [...extensions.slice(0, 18), `+${extensions.length - 18}`] : extensions;
  }, [tool]);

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

  // Load the other modes' code while the browser is idle, so their tabs open without a wait.
  useEffect(() => {
    const modes = tool.modes ?? [];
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

  const related = useMemo(() => getRelatedTools(tool, 6), [tool]);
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
              className="text-[clamp(1.85rem,4.4vw,3.5rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-balance"
            >
              {meta.name}
            </h1>
            <p data-enter="2" className="mt-3 text-[0.95rem] sm:text-base leading-relaxed text-[var(--ink-muted)] max-w-xl">
              {modeTool.slug !== tool.slug ? modeMeta(modeTool.slug).shortDesc : meta.shortDesc}
            </p>
          </header>
          <ToolModeTabs tool={tool} activeMode={modeSlug} onNavigate={onNavigate} />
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

        {/* Bottom Status Bar */}
        <div
          className="mx-[var(--edge)] px-5 py-3 jk-film !rounded-full text-[0.8rem] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[var(--ink-muted)]"
        >
          <span className="flex items-center gap-2 font-semibold text-[var(--ok-text)]">
            <span
              className="w-2 h-2 rounded-full bg-[#2f9e44] shadow-[0_0_0_3px_rgb(200_242_196_/_0.9)] inline-block"
              aria-hidden="true"
            />
            <span>{statusText || t('toolShell.statusReady')}</span>
          </span>
          <span>{t('toolShell.statusFooter')}</span>
        </div>

        {/* About this tool: its modes and the files it opens, then related tools */}
        <div className="px-[var(--edge)] py-10 sm:py-14 w-full space-y-10">
          <section
            aria-labelledby="about-tool-heading"
            className="p-5 sm:p-8 jk-surface-lg space-y-4"
          >
            <h2 id="about-tool-heading" className="text-2xl font-extrabold tracking-[-0.025em]">
              {t('toolShell.aboutHeading')} · {meta.name}
            </h2>
            <p className="text-sm text-[var(--ink-muted)]">{meta.shortDesc}</p>
            {acceptedTypes.length > 0 && (
              <p className="text-xs">
                <span className="font-semibold">{t('toolShell.opensLabel')}:</span> {acceptedTypes.join(', ')}
              </p>
            )}
            {(tool.modes?.length ?? 0) > 1 && (
              <>
                <h3 className="pt-2 text-sm font-semibold">{t('toolShell.modesHeading', { count: tool.modes!.length })}</h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {tool.modes!.map((slug) => {
                    const active = slug === modeSlug;
                    return (
                      <li key={slug}>
                        <a
                          href={withBasePath(buildRoutePath(`/tools/${slug}/`, locale))}
                          aria-current={active ? 'page' : undefined}
                          onMouseEnter={() => prefetchTool(slug)}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                            event.preventDefault();
                            if (!active) onNavigate(`/tools/${slug}/`);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`jk-card-link block h-full p-4 rounded-[var(--radius-md)] shadow-[inset_0_0_0_1px_var(--line)] ${active ? 'bg-white' : 'bg-white/45'}`}
                        >
                          <span className="block text-sm font-semibold">{modeMeta(slug).name}</span>
                          <span className="mt-1 block text-xs leading-relaxed text-[var(--ink-muted)]">{modeMeta(slug).shortDesc}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          {related.length > 0 && (
            <section id="related-tools" aria-labelledby="related-tools-heading" className="space-y-4">
              <h2 id="related-tools-heading" className="text-2xl font-extrabold tracking-[-0.025em]">
                {t('toolShell.relatedHeading')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {related.map((rel) => {
                  const relMeta = toolMeta(rel.slug);
                  return (
                    <button
                      key={rel.slug}
                      type="button"
                      onMouseEnter={() => prefetchTool(rel.slug)}
                      onFocus={() => prefetchTool(rel.slug)}
                      onClick={() => onNavigate(`/tools/${rel.slug}/`)}
                      className="jk-surface jk-card-link p-4 sm:p-5 text-start cursor-pointer space-y-2"
                    >
                      <div className="flex items-center gap-3">
                        <CategoryIcon category={rel.category} className="w-9 h-9" />
                        <span className="font-semibold text-[0.95rem] truncate">{relMeta.name}</span>
                      </div>
                      <p className="text-xs text-[var(--ink-muted)] line-clamp-2">
                        {relMeta.shortDesc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </ToolShellContext.Provider>
  );
}
