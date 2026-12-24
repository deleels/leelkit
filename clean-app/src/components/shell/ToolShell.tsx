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
import { LoaderCircle } from 'lucide-react';
import type { ToolComponentProps, ToolDefinition } from '../../types/tool';

type ToolComponentType = React.ComponentType<ToolComponentProps>;
import { useT } from '../../i18n';
import { recordRecentTool } from '../../state/favorites-recents';
import {
  fileMatchesTool,
  getModeDefinition,
  getToolsByCategory,
  loadToolComponent,
  peekToolComponent,
  prefetchTool
} from '../../tools/registry';
import { ToolIcon } from '../layout/Icons';
import { Scene } from '../layout/Scene';
import { ToolNav } from './ToolNav';
import { ContinueBar } from './ContinueBar';
import { detectFileType, setPendingHandoff } from '../../state/file-handoff';
import { setToolResult, toFile, type ToolResult } from '../../state/tool-result';

export interface ToolShellContextValue {
  setStatusText: (text: string) => void;
}

const ToolShellContext = createContext<ToolShellContextValue>({
  setStatusText: () => undefined,
});

export function useToolShell(): ToolShellContextValue {
  return useContext(ToolShellContext);
}

const Waiting = ({ label }: { label: string }) => (
  <div className="p-8 jk-surface text-[var(--ink-muted)]">
    <LoaderCircle className="w-6 h-6 animate-spin" aria-hidden="true" />
    <span className="sr-only">{label}</span>
  </div>
);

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
          <h2 className="text-base font-semibold">Local execution error</h2>
          <p className="text-sm text-[var(--ink-muted)]">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="jk-btn-ink"
          >
            Reset workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface ToolShellProps {
  tool: ToolDefinition;
  /** The slug in the URL: the tool's own slug or one of its modes. */
  activeMode?: string;
  initialFile?: File | null;
  onClearInitialFile?: () => void;
  onNavigate: (canonicalPath: string) => void;
}

export function ToolShell({
  tool,
  activeMode,
  initialFile,
  onClearInitialFile,
  onNavigate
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

  // A result does not outlive the mode that made it.
  useEffect(() => () => setToolResult(null), [modeTool.slug]);

  const continueWith = useCallback(async (result: ToolResult, slug: string) => {
    const file = toFile(result);
    if (tool.modes?.includes(slug)) {
      // A tab of the same tool receives it as the carried file.
      lastFileRef.current = file;
    } else {
      setPendingHandoff({ file, source: 'pick', detected: await detectFileType(file), targetSlug: slug });
    }
    onNavigate(`/tools/${slug}/`);
  }, [tool, onNavigate]);

  const clearInitialFile = useCallback(() => {
    setCarriedFile(null);
    onClearInitialFile?.();
  }, [onClearInitialFile]);

  useEffect(() => {
    recordRecentTool(tool.slug);
  }, [tool.slug]);

  useEffect(() => {
    setStatusText('');
  }, [modeTool.slug]);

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
    () => ({ setStatusText }),
    []
  );

  const meta = toolMeta(tool.slug);
  const siblings = getToolsByCategory(tool.category).filter((other) => other.slug !== tool.slug);

  return (
    <ToolShellContext.Provider value={contextValue}>
      <Scene
        still
        name={tool.category}
        title={meta.name}
        lede={modeTool.slug !== tool.slug ? modeMeta(modeTool.slug).shortDesc : meta.shortDesc}
      />
      <div className="jk-content">
        <section
          aria-label={meta.name}
          onChangeCapture={rememberInputFile}
          onDropCapture={rememberDroppedFile}
        >
          <ToolNav tool={tool} activeMode={modeSlug} onNavigate={onNavigate} />
          <ToolErrorBoundary slug={modeTool.slug}>
            {loadError ? (
              <div className="p-6 jk-surface space-y-2">
                <h2 className="text-base font-semibold">{t('toolShell.toolUnavailableTitle')}</h2>
                <p className="text-sm text-[var(--ink-muted)]">{loadError}</p>
              </div>
            ) : ToolComponent ? (
              <Suspense
                fallback={
                  <Waiting label={t('toolShell.loadingTool')} />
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
              <Waiting label={t('toolShell.loadingTool')} />
            )}
          </ToolErrorBoundary>
          <ContinueBar activeMode={modeSlug} onContinue={(result, slug) => void continueWith(result, slug)} />
        </section>

        {/* Status of the tool, then the files it opens */}
        <div className="mt-6 text-xs flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[var(--ink-muted)]">
          <span role="status">{statusText}</span>
          <span>
            {acceptedTypes.length > 0 && `${t('toolShell.opensLabel')} ${acceptedTypes.join(', ')} · `}
            {t('toolShell.statusFooter')}
          </span>
        </div>
      </div>

        {siblings.length > 0 && (
          <nav aria-label={t('toolShell.moreTools')} className="jk-more jk-wrap">
            <h2 className="jk-heading">{t('toolShell.moreTools')}</h2>
            <div>
              {siblings.map((other) => (
                <button key={other.slug} type="button" onClick={() => onNavigate(`/tools/${other.slug}/`)}>
                  <ToolIcon slug={other.slug} category={other.category} />
                  {toolMeta(other.slug).name}
                </button>
              ))}
            </div>
          </nav>
        )}
    </ToolShellContext.Provider>
  );
}
