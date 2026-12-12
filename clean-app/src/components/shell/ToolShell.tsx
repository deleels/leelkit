import {
  Component,
  createContext,
  Suspense,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ErrorInfo,
  type ReactNode
} from 'react';
import { GitFork, Star } from 'lucide-react';
import type { ToolDefinition } from '../../types/tool';
import { useT } from '../../i18n';
import { recordRecentTool, toggleFavorite, useFavorites } from '../../state/favorites-recents';
import { getCategoryMeta, getModeDefinition, getRelatedTools } from '../../tools/registry';
import { CategoryIcon } from '../layout/Icons';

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
  const { modeMeta, toolMeta } = useT();
  const modes = tool.modes ?? [];
  if (modes.length < 2) return null;
  return (
    <nav aria-label={toolMeta(tool.slug).name} className="mb-3 sm:mb-4">
      <ul role="tablist" className="flex flex-wrap gap-1.5">
        {modes.map((slug) => {
          const active = slug === activeMode;
          return (
            <li key={slug} role="presentation">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (!active) onNavigate(`/tools/${slug}/`);
                }}
                className={`inline-block px-2.5 py-1 text-xs font-bold cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-yellow)] text-[#111111]'
                    : 'bg-[var(--surface)] hover:bg-[var(--bg-subtle)]'
                }`}
                style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
              >
                {modeMeta(slug).name}
              </button>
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
  const { t, toolMeta } = useT();
  const [statusText, setStatusText] = useState<string>('');
  const [ToolComponent, setToolComponent] = useState<React.ComponentType<{
    tool: ToolDefinition;
    initialFile?: File | null;
    onClearInitialFile?: () => void;
  }> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // A grouped tool renders the definition of its active mode, so each mode keeps its own component.
  const modeSlug = activeMode && tool.modes?.includes(activeMode) ? activeMode : tool.slug;
  const modeTool = useMemo(() => getModeDefinition(modeSlug) ?? tool, [modeSlug, tool]);

  useEffect(() => {
    recordRecentTool(tool.slug);
  }, [tool.slug]);

  useEffect(() => {
    setStatusText('');
    onHeaderActionsChange?.(null);
  }, [modeTool.slug, onHeaderActionsChange]);

  useEffect(() => {
    let mounted = true;
    setToolComponent(null);
    setLoadError(null);
    modeTool
      .load()
      .then((mod) => {
        if (mounted) {
          setToolComponent(() => mod.default);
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
        <section aria-label={meta.name} className="flex-1 p-3 sm:p-5">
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
                  initialFile={initialFile}
                  onClearInitialFile={onClearInitialFile}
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

        {/* 3-Step How To Use + 6 Related Tools */}
        <div className="px-4 sm:px-6 py-8 max-w-6xl w-full mx-auto space-y-8">
          <section
            aria-labelledby="how-to-use-heading"
            className="p-5 sm:p-6 bg-[var(--surface)] jk-surface"
          >
            <h2 id="how-to-use-heading" className="text-lg font-extrabold uppercase tracking-tight mb-4">
              {t('toolShell.howToUseHeading')} · {meta.name}
            </h2>
            <p className="text-sm text-[var(--ink-muted)] mb-5">{meta.shortDesc}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { title: t('toolShell.step1Title'), desc: t('toolShell.step1Desc') },
                { title: t('toolShell.step2Title'), desc: t('toolShell.step2Desc') },
                { title: t('toolShell.step3Title'), desc: t('toolShell.step3Desc') }
              ].map((step) => (
                <div
                  key={step.title}
                  className="p-4 bg-[var(--bg-subtle)]"
                  style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
                >
                  <h3 className="text-sm font-extrabold mb-1">{step.title}</h3>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>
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
