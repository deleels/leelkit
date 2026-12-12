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
  getCategoryMeta,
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
          <h2 className="text-base font-extrabold">Local execution error</h2>
          <p className="text-sm text-[var(--ink-muted)]">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="px-3 py-1.5 text-xs font-bold bg-[var(--accent-yellow)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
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
  const catMeta = getCategoryMeta(tool.category);
  const meta = toolMeta(tool.slug);

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <button
        type="button"
        onClick={() => onNavigate(`/${tool.category}/`)}
        title={t(`categories.${tool.category}.name`)}
        className="w-8 h-8 shrink-0 inline-flex items-center justify-center cursor-pointer"
        style={{
          backgroundColor: catMeta.accentVar,
          color: '#111111',
          border: '2px solid #111111',
          borderRadius: 'var(--radius-sm)'
        }}
      >
        <CategoryIcon category={tool.category} className="w-4 h-4" />
      </button>

      <div className="min-w-0">
        <div className="font-mono-jk text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] leading-none">
          {t(`categories.${tool.category}.name`)}
        </div>
        <h1 className="text-sm sm:text-base font-extrabold uppercase tracking-tight truncate leading-tight">
          {meta.name}
        </h1>
      </div>

      <button
        type="button"
        onClick={() => toggleFavorite(tool.slug)}
        aria-label={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
        aria-pressed={starred}
        title={starred ? t('toolShell.favoriteRemove') : t('toolShell.favoriteAdd')}
        className="p-1.5 rounded hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
      >
        <Star
          className="w-4 h-4"
          fill={starred ? 'var(--accent-yellow)' : 'none'}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        onClick={() => {
          document.getElementById('related-tools')?.scrollIntoView({ behavior: 'smooth' });
        }}
        className="hidden sm:inline-flex items-center gap-1 px-2 py-1 font-mono-jk text-[11px] font-bold uppercase hover:bg-[var(--bg-subtle)] rounded cursor-pointer shrink-0"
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
    <nav aria-label={toolMeta(tool.slug).name} className="mb-3 sm:mb-4">
      <ul
        ref={listRef}
        onKeyDown={onKeyDown}
        className="relative flex gap-1.5 overflow-x-auto pb-1 -mb-1 max-sm:[scrollbar-width:none] sm:flex-wrap sm:overflow-visible"
      >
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
                className={`inline-block whitespace-nowrap px-2.5 py-1 text-xs font-bold cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-yellow)] text-[#111111]'
                    : 'bg-[var(--surface)] hover:bg-[var(--bg-subtle)]'
                }`}
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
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
      <div className="flex flex-col min-h-[calc(100vh-56px)]">
        {/* Interactive Workspace */}
        <section
          aria-label={meta.name}
          className="flex-1 p-3 sm:p-5"
          onChangeCapture={rememberInputFile}
          onDropCapture={rememberDroppedFile}
        >
          <ToolModeTabs tool={tool} activeMode={modeSlug} onNavigate={onNavigate} />
          <ToolErrorBoundary slug={modeTool.slug}>
            {loadError ? (
              <div className="p-6 jk-surface space-y-2">
                <h2 className="text-base font-extrabold">{t('toolShell.toolUnavailableTitle')}</h2>
                <p className="text-sm text-[var(--ink-muted)]">{loadError}</p>
              </div>
            ) : ToolComponent ? (
              <Suspense
                fallback={
                  <div className="p-8 jk-surface font-mono-jk text-xs">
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
              <div className="p-8 jk-surface font-mono-jk text-xs">
                {t('toolShell.loadingTool')}
              </div>
            )}
          </ToolErrorBoundary>
        </section>

        {/* Bottom Status Bar */}
        <div
          className="px-4 py-2 bg-[var(--surface)] font-mono-jk text-xs flex flex-wrap items-center justify-between gap-2"
          style={{ borderBlockStart: 'var(--border)', borderBlockEnd: 'var(--border)' }}
        >
          <span className="flex items-center gap-2 font-semibold">
            <span
              className="w-2 h-2 rounded-full bg-[var(--accent-mint)] border border-[#111111] inline-block"
              aria-hidden="true"
            />
            <span>{statusText || t('toolShell.statusReady')}</span>
          </span>
          <span className="text-[var(--ink-muted)]">{t('toolShell.statusFooter')}</span>
        </div>

        {/* About this tool: its modes and the files it opens, then related tools */}
        <div className="px-4 sm:px-6 py-8 max-w-6xl w-full mx-auto space-y-8">
          <section
            aria-labelledby="about-tool-heading"
            className="p-5 sm:p-6 bg-[var(--surface)] jk-surface space-y-4"
          >
            <h2 id="about-tool-heading" className="text-lg font-extrabold uppercase tracking-tight">
              {t('toolShell.aboutHeading')} · {meta.name}
            </h2>
            <p className="text-sm text-[var(--ink-muted)]">{meta.shortDesc}</p>
            {acceptedTypes.length > 0 && (
              <p className="text-xs font-mono-jk">
                <span className="font-extrabold">{t('toolShell.opensLabel')}:</span> {acceptedTypes.join(', ')}
              </p>
            )}
            {(tool.modes?.length ?? 0) > 1 && (
              <>
                <h3 className="text-sm font-extrabold">{t('toolShell.modesHeading', { count: tool.modes!.length })}</h3>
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
                          className={`block h-full p-3 ${active ? 'bg-[var(--accent-yellow)] text-[#111111]' : 'bg-[var(--bg-subtle)] hover:bg-[var(--surface)]'}`}
                          style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                        >
                          <span className="block text-sm font-extrabold">{modeMeta(slug).name}</span>
                          <span className={`block text-xs leading-relaxed ${active ? '' : 'text-[var(--ink-muted)]'}`}>{modeMeta(slug).shortDesc}</span>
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
              <h2 id="related-tools-heading" className="text-lg font-extrabold uppercase tracking-tight">
                {t('toolShell.relatedHeading')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {related.map((rel) => {
                  const relCat = getCategoryMeta(rel.category);
                  const relMeta = toolMeta(rel.slug);
                  return (
                    <button
                      key={rel.slug}
                      type="button"
                      onMouseEnter={() => prefetchTool(rel.slug)}
                      onFocus={() => prefetchTool(rel.slug)}
                      onClick={() => onNavigate(`/tools/${rel.slug}/`)}
                      className="p-4 text-start bg-[var(--surface)] jk-tactile cursor-pointer space-y-1.5"
                      style={{ borderRadius: 'var(--radius-md)' }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-6 h-6 shrink-0 inline-flex items-center justify-center"
                          style={{
                            backgroundColor: relCat.accentVar,
                            color: '#111111',
                            border: '1.5px solid #111111',
                            borderRadius: '5px'
                          }}
                        >
                          <CategoryIcon category={rel.category} className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-extrabold text-sm truncate">{relMeta.name}</span>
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
