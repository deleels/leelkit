import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'katex/dist/katex.min.css';
import {
  AlertTriangle, ChevronRight, Download, FilePlus, FileText, FolderOpen,
  Play, Plus, Star, Terminal, Trash2, Upload, X, ZoomIn, ZoomOut
} from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';
import { isExtensionRuntime } from '../../utils/assets';
import {
  downloadTextOrBytes,
  renderKatexMath,
  isKatexReady,
  preloadKatex
} from '../../engines/markdown-latex';
import {
  createDefaultLatexProject,
  createLatexCompiler,
  exportLatexProjectZip,
  extractLatexOutline,
  findMissingTexFiles,
  idbDeleteLatexProject,
  idbGetAllLatexProjects,
  idbSaveLatexProject,
  parseImportedLatexFiles,
  parseTexDiagnostics,
  renderPdfBytesToContainer,
  tokenizeLatexLine,
  type LatexEngineChoice,
  type LatexProject
} from '../../engines/latex';

const NOTICE_DISMISS_KEY = 'tb_latex_notice_dismissed';
const ACTIVE_PROJECT_KEY = 'tb_latex_active_project';
const ONLINE_PACKAGES_KEY = 'tb_latex_online_packages';
const TOKEN_CLS = {
  plain: '',
  comment: 'text-emerald-600 dark:text-emerald-400 italic',
  command: 'text-blue-600 dark:text-sky-400 font-semibold',
  math: 'text-amber-700 dark:text-amber-300',
  brace: 'text-rose-600 dark:text-pink-400 font-bold'
} as const;

export default function LatexEditorTool({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setHeaderActions, setStatusText } = useToolShell();
  const isExt = isExtensionRuntime();

  // KaTeX loads on demand for the math preview. This state re-renders once it has loaded.
  const [, setKatexReady] = useState(isKatexReady);
  useEffect(() => {
    let active = true;
    void preloadKatex().then(() => {
      if (active) setKatexReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  const [projects, setProjects] = useState<LatexProject[]>(() => [createDefaultLatexProject()]);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    try { return localStorage.getItem(ACTIVE_PROJECT_KEY) || 'default-note'; } catch { return 'default-note'; }
  });
  const [activeFile, setActiveFile] = useState<string>('main.tex');
  const [noticeDismissed, setNoticeDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem(NOTICE_DISMISS_KEY) === '1'; } catch { return false; }
  });
  const [engine, setEngine] = useState<LatexEngineChoice>('pdflatex');
  // Off by default: compiles use only the staged TeX files. When on, missing packages are
  // downloaded from packages.siglum.org. "Remember" stores the choice in this browser.
  const [onlinePackages, setOnlinePackages] = useState<boolean>(() => {
    try { return localStorage.getItem(ONLINE_PACKAGES_KEY) === '1'; } catch { return false; }
  });
  const [rememberOnline, setRememberOnline] = useState<boolean>(() => {
    try { return localStorage.getItem(ONLINE_PACKAGES_KEY) === '1'; } catch { return false; }
  });
  const onlinePackagesRef = useRef(onlinePackages);
  onlinePackagesRef.current = onlinePackages;
  const compilerOnlineRef = useRef(false);
  const [autoCompile, setAutoCompile] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [compiling, setCompiling] = useState(false);
  const [progressMsg, setProgressMsg] = useState('Click Compile or press Ctrl/Cmd+S to typeset PDF locally.');
  const [compileLog, setCompileLog] = useState('');
  const [showRawLog, setShowRawLog] = useState(false);
  const [showMathPreview, setShowMathPreview] = useState(false);
  // Below the lg breakpoint the editor and the PDF preview share the screen one at a time.
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [mathExpr, setMathExpr] = useState('\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [addingFile, setAddingFile] = useState(false);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );
  const currentCode = project.files[activeFile] ?? project.files[project.mainFile] ?? '';
  const codeLines = useMemo(() => currentCode.split('\n'), [currentCode]);
  const outline = useMemo(() => extractLatexOutline(project.files[project.mainFile] ?? ''), [project]);
  const diagnostics = useMemo(() => parseTexDiagnostics(compileLog), [compileLog]);
  const missingFiles = useMemo(() => findMissingTexFiles(compileLog), [compileLog]);
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const compilerRef = useRef<ReturnType<typeof createLatexCompiler> | null>(null);
  const compileInFlightRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const projectsDialogRef = useRef<HTMLDialogElement>(null);
  const loadedFromDbRef = useRef(false);

  useEffect(() => {
    let alive = true;
    void idbGetAllLatexProjects().then((stored) => {
      if (!alive) return;
      loadedFromDbRef.current = true;
      if (stored.length > 0) {
        const sorted = [...stored].sort((a, b) => b.updatedAt - a.updatedAt);
        setProjects(sorted);
        const savedId = (() => { try { return localStorage.getItem(ACTIVE_PROJECT_KEY); } catch { return null; } })();
        const target = sorted.find((p) => p.id === savedId) ?? sorted[0];
        setActiveProjectId(target.id);
        setActiveFile(target.mainFile);
      } else {
        void idbSaveLatexProject(createDefaultLatexProject());
      }
    });
    const onCleared = () => {
      const fresh = createDefaultLatexProject();
      setProjects([fresh]);
      setActiveProjectId(fresh.id);
      setActiveFile(fresh.mainFile);
      setPdfBytes(null);
      setCompileLog('');
      setNoticeDismissed(false);
    };
    window.addEventListener('jk-local-data-cleared', onCleared);
    return () => { alive = false; window.removeEventListener('jk-local-data-cleared', onCleared); };
  }, []);

  useEffect(() => () => { compilerRef.current?.unload(); compilerRef.current = null; }, []);

  const updateActiveProject = useCallback((updater: (prev: LatexProject) => LatexProject) => {
    setProjects((prevList) =>
      prevList.map((p) => {
        if (p.id !== project.id) return p;
        return { ...updater(p), updatedAt: Date.now() };
      })
    );
  }, [project.id]);

  // Save the active project 600 ms after the last edit instead of on every keystroke.
  useEffect(() => {
    if (!loadedFromDbRef.current) return;
    const timer = window.setTimeout(() => { void idbSaveLatexProject(project); }, 600);
    return () => window.clearTimeout(timer);
  }, [project]);
  const latestProjectRef = useRef(project);
  latestProjectRef.current = project;
  useEffect(() => () => {
    if (loadedFromDbRef.current) void idbSaveLatexProject(latestProjectRef.current);
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    let cancelled = false;
    void initialFile.text().then((text) => {
      if (cancelled) return;
      const safeName = initialFile.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'imported.tex';
      updateActiveProject((p) => ({
        ...p,
        mainFile: safeName.endsWith('.tex') ? safeName : p.mainFile,
        files: { ...p.files, [safeName]: text }
      }));
      setActiveFile(safeName);
      onClearInitialFile?.();
    });
    return () => { cancelled = true; };
  }, [initialFile, onClearInitialFile, updateActiveProject]);

  const handleCompile = useCallback(async () => {
    if (compileInFlightRef.current) return;
    compileInFlightRef.current = true;
    setCompiling(true);
    setProgressMsg('Initializing local BusyTeX WASM engine...');
    setStatusText('Compiling LaTeX locally...');
    setCompileLog('');

    try {
      const wantOnline = onlinePackagesRef.current;
      if (compilerRef.current && compilerOnlineRef.current !== wantOnline) {
        compilerRef.current.unload();
        compilerRef.current = null;
      }
      if (!compilerRef.current) {
        compilerRef.current = createLatexCompiler({
          onLog: (msg) => setCompileLog((prev) => (prev ? `${prev}\n${msg}` : msg)),
          onProgress: (_stage, detail) => { if (detail) setProgressMsg(detail); }
        }, wantOnline);
        compilerOnlineRef.current = wantOnline;
      }
      await compilerRef.current.init();
      const mainSource = project.files[project.mainFile] ?? '';
      const additionalFiles: Record<string, string> = {};
      for (const [fname, content] of Object.entries(project.files)) {
        if (fname !== project.mainFile) additionalFiles[fname] = content;
      }

      const result = await compilerRef.current.compile(mainSource, {
        engine: engine === 'bibtex' ? 'pdflatex' : engine,
        mainFile: project.mainFile,
        additionalFiles
      });
      if (result.log) setCompileLog(result.log);

      if (result.success && result.pdf) {
        const copy = new Uint8Array(result.pdf.byteLength);
        copy.set(result.pdf);
        setPdfBytes(copy);
        setShowRawLog(false);
        setMobilePane('preview');
        setProgressMsg(`Compiled ${(copy.byteLength / 1024).toFixed(1)} KB PDF locally`);
        setStatusText(`PDF compiled (${(copy.byteLength / 1024).toFixed(1)} KB) · 0 uploads`);
      } else {
        const errText = result.error || 'LaTeX compilation failed';
        setCompileLog((prev) => `${prev}\n! ${errText}`);
        setProgressMsg(errText);
        setShowRawLog(true);
        setStatusText('Compilation reported errors — inspect Raw log');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'LaTeX compilation failed';
      setCompileLog((prev) => `${prev}\n! ${msg}`);
      setProgressMsg(msg);
      setShowRawLog(true);
      setStatusText(msg);
    } finally {
      compileInFlightRef.current = false;
      setCompiling(false);
    }
  }, [engine, project, setStatusText]);

  useEffect(() => {
    if (!autoCompile) return;
    const timer = window.setTimeout(() => { void handleCompile(); }, 1200);
    return () => window.clearTimeout(timer);
  }, [autoCompile, project.files, engine, handleCompile]);

  // Re-render the pages when the preview width changes by more than a few pixels.
  const [previewWidth, setPreviewWidth] = useState(0);
  useEffect(() => {
    const container = previewWrapRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width / 24) * 24;
      setPreviewWidth((prev) => (prev === width ? prev : width));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [pdfBytes !== null]);

  useEffect(() => {
    const container = previewWrapRef.current;
    if (!container || !pdfBytes) return;
    let cancelled = false;
    void renderPdfBytesToContainer(container, pdfBytes, zoom, () => cancelled)
      .then((count) => { if (!cancelled && count > 0) setPageCount(count); })
      .catch((err: unknown) => {
        if (!cancelled) setProgressMsg(err instanceof Error ? err.message : 'PDF preview render error');
      });
    return () => { cancelled = true; };
  }, [pdfBytes, zoom, previewWidth]);

  const handleNewProject = useCallback(() => {
    const id = `proj-${Date.now()}`;
    const fresh = createDefaultLatexProject(id);
    fresh.name = `Project ${projects.length + 1}`;
    setProjects((prev) => [fresh, ...prev]);
    setActiveProjectId(id);
    setActiveFile(fresh.mainFile);
    setPdfBytes(null);
    setCompileLog('');
    try { localStorage.setItem(ACTIVE_PROJECT_KEY, id); } catch { /* ignore */ }
    void idbSaveLatexProject(fresh);
  }, [projects.length]);

  const handleExportZip = useCallback(() => {
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'latex-project';
    downloadTextOrBytes(`${slug}.zip`, exportLatexProjectZip(project.files, pdfBytes), 'application/zip');
  }, [pdfBytes, project]);

  const handleDownloadPdf = useCallback(() => {
    if (!pdfBytes) return;
    const name = `${project.mainFile.replace(/\.tex$/i, '') || 'document'}.pdf`;
    downloadTextOrBytes(name, pdfBytes, 'application/pdf');
  }, [pdfBytes, project.mainFile]);

  const handleImportFiles = useCallback(async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const { imported, firstTex } = await parseImportedLatexFiles(fileList);
    if (Object.keys(imported).length > 0) {
      updateActiveProject((p) => ({ ...p, mainFile: firstTex || p.mainFile, files: { ...p.files, ...imported } }));
      setActiveFile(firstTex || Object.keys(imported)[0]);
    }
  }, [updateActiveProject]);

  useEffect(() => {
    setHeaderActions(
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => setProjectsModalOpen(true)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded">
          <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /><span>Projects</span>
        </button>
        <button type="button" onClick={handleNewProject} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded">
          <FilePlus className="w-3.5 h-3.5" aria-hidden="true" /><span>New</span>
        </button>
        <button type="button" onClick={() => importInputRef.current?.click()} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded">
          <Upload className="w-3.5 h-3.5" aria-hidden="true" /><span>Import</span>
        </button>
        <button type="button" onClick={handleExportZip} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer rounded">
          <Download className="w-3.5 h-3.5" aria-hidden="true" /><span>Export ZIP</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [handleExportZip, handleNewProject, setHeaderActions]);

  useEffect(() => {
    const dlg = projectsDialogRef.current;
    if (!dlg) return;
    if (projectsModalOpen && !dlg.open) dlg.showModal();
    else if (!projectsModalOpen && dlg.open) dlg.close();
  }, [projectsModalOpen]);

  const insertSnippet = (snippet: string) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? currentCode.length;
    const end = ta.selectionEnd ?? currentCode.length;
    const next = currentCode.slice(0, start) + snippet + currentCode.slice(end);
    updateActiveProject((p) => ({ ...p, files: { ...p.files, [activeFile]: next } }));
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(start + snippet.length, start + snippet.length); });
  };

  const jumpToLine = (lineNumber: number) => {
    setActiveFile(project.mainFile);
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      const lines = (project.files[project.mainFile] ?? '').split('\n');
      let offset = 0;
      for (let i = 0; i < Math.min(lineNumber - 1, lines.length); i++) offset += lines[i].length + 1;
      ta.focus();
      ta.setSelectionRange(offset, offset);
      ta.scrollTop = Math.max(0, (lineNumber - 4) * 20);
      if (highlightRef.current) highlightRef.current.scrollTop = ta.scrollTop;
    });
  };

  return (
    <div className="space-y-3">
      <input ref={importInputRef} type="file" multiple aria-label="Import LaTeX files" accept=".tex,.bib,.sty,.cls,.txt,.zip" className="sr-only" onChange={(e) => { void handleImportFiles(e.target.files); e.target.value = ''; }} />

      {!noticeDismissed && (
        <div role="status" className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm rounded-lg">
          <p className="text-xs sm:text-sm font-bold">
            {isExt
              ? 'TeX Live assets are bundled locally in this extension. Projects and PDFs never leave this device.'
              : 'The first compile downloads TeX Live (~63 MB) into this browser once. Projects and PDFs never leave this device.'}
          </p>
          <button type="button" aria-label="Dismiss notice" onClick={() => { setNoticeDismissed(true); try { localStorage.setItem(NOTICE_DISMISS_KEY, '1'); } catch { /* ignore */ } }} className="p-1 rounded hover:bg-black/10 cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="lg:hidden flex items-center gap-2">
        <div role="tablist" aria-label="Editor or preview" className="inline-flex border border-[var(--line-strong)] rounded overflow-hidden bg-[var(--surface)]">
          {(['edit', 'preview'] as const).map((pane) => (
            <button
              key={pane}
              type="button"
              role="tab"
              aria-selected={mobilePane === pane}
              onClick={() => setMobilePane(pane)}
              className={`px-3 py-1 text-xs font-extrabold cursor-pointer ${mobilePane === pane ? 'bg-[var(--ink)] text-[var(--surface)]' : ''}`}
            >
              {pane === 'edit' ? 'Edit' : `Preview${errorCount > 0 ? ` (${errorCount} errors)` : ''}`}
            </button>
          ))}
        </div>
        {mobilePane === 'edit' && (
          <button type="button" disabled={compiling} onClick={() => void handleCompile()} className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-60 rounded">
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>{compiling ? 'Compiling...' : 'Compile'}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)] gap-3 items-stretch min-h-[72vh]">
        <aside className={`jk-surface flex flex-col overflow-hidden bg-[var(--surface)] ${mobilePane === 'preview' ? 'max-lg:hidden' : ''}`}>
          <div className="px-3 py-2 flex items-center justify-between bg-[var(--bg-subtle)] border-b-2 border-[var(--line)]">
            <span className="font-mono-jk text-xs font-extrabold uppercase">FILES</span>
            <button type="button" onClick={() => setAddingFile((v) => !v)} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded">
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
          {addingFile && (
            <form
              className="p-2 flex gap-1 bg-[var(--bg-subtle)] border-b-2 border-[var(--line)]"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = newFileName.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
                if (!trimmed) return;
                const finalName = /\.[a-z]+$/i.test(trimmed) ? trimmed : `${trimmed}.tex`;
                updateActiveProject((p) => ({ ...p, files: { ...p.files, [finalName]: p.files[finalName] ?? '% New LaTeX file\n' } }));
                setActiveFile(finalName);
                setNewFileName('');
                setAddingFile(false);
              }}
            >
              <input type="text" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} placeholder="chapter1.tex" className="jk-input py-1 px-2 text-xs font-mono-jk" aria-label="New file name" />
              <button type="submit" className="px-2 py-1 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer">OK</button>
            </form>
          )}
          <ul className="p-2 space-y-1">
            {Object.keys(project.files).map((fname) => {
              const isActive = fname === activeFile;
              const isMain = fname === project.mainFile;
              return (
                <li key={fname} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveFile(fname)}
                    className={`flex-1 flex items-center gap-1.5 px-2 py-1.5 text-start font-mono-jk text-xs font-bold rounded cursor-pointer truncate ${
                      isActive ? 'bg-[var(--accent-primary)] text-[#111111] border border-[var(--line-strong)]' : 'hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{fname}</span>
                    {isMain && <Star className="w-3 h-3 shrink-0 fill-current" aria-label="Main file" />}
                  </button>
                  {!isMain && (
                    <button
                      type="button"
                      aria-label={`Delete ${fname}`}
                      onClick={() => {
                        updateActiveProject((p) => { const next = { ...p.files }; delete next[fname]; return { ...p, files: next }; });
                        if (activeFile === fname) setActiveFile(project.mainFile);
                      }}
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="px-3 py-2 bg-[var(--bg-subtle)] border-y-2 border-[var(--line)] font-mono-jk text-xs font-extrabold uppercase">OUTLINE</div>
          <div className="flex-1 overflow-auto p-2 space-y-1 jk-scroll-area">
            {outline.length === 0 ? (
              <p className="text-[11px] text-[var(--ink-muted)] px-1">No \section headings yet.</p>
            ) : (
              outline.map((item, idx) => (
                <button key={`${item.line}-${idx}`} type="button" onClick={() => jumpToLine(item.line)} className="w-full flex items-center gap-1 px-2 py-1 text-start text-xs hover:bg-[var(--bg-subtle)] rounded cursor-pointer" style={{ paddingInlineStart: `${0.4 + Math.max(0, item.level - 2) * 0.7}rem` }}>
                  <ChevronRight className="w-3 h-3 shrink-0 text-[var(--ink-muted)]" />
                  <span className="truncate font-semibold">{item.title}</span>
                </button>
              ))
            )}
          </div>
        </aside>

        <section className={`jk-surface flex flex-col overflow-hidden bg-[var(--surface)] min-h-[420px] ${mobilePane === 'preview' ? 'max-lg:hidden' : ''}`}>
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-subtle)] border-b-2 border-[var(--line)]">
            <span className="font-mono-jk text-xs font-extrabold uppercase">{activeFile.toUpperCase()} · {codeLines.length} lines</span>
            <div className="flex flex-wrap items-center gap-1">
              {[
                { label: '\\section', code: '\\section{Section Title}\n' },
                { label: '\\textbf', code: '\\textbf{bold}' },
                { label: 'Equation', code: '\\begin{equation}\n  E = mc^2\n\\end{equation}\n' },
                { label: '\\frac', code: '\\frac{a}{b}' },
                { label: '\\cite', code: '\\cite{knuth1984texbook}' }
              ].map((s) => (
                <button key={s.label} type="button" onClick={() => insertSnippet(s.code)} className="px-1.5 py-0.5 font-mono-jk text-[11px] font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded">{s.label}</button>
              ))}
              <button type="button" onClick={() => setShowMathPreview((v) => !v)} className={`px-1.5 py-0.5 font-mono-jk text-[11px] font-bold jk-tactile-sm cursor-pointer rounded ${showMathPreview ? 'bg-[var(--accent-primary)] text-[#111111]' : 'bg-[var(--surface)]'}`}>KaTeX</button>
            </div>
          </div>

          {showMathPreview && (
            <div className="p-2.5 bg-[var(--surface-raised)] border-b-2 border-[var(--line)] space-y-2">
              <div className="flex items-center gap-2">
                <input type="text" value={mathExpr} onChange={(e) => setMathExpr(e.target.value)} className="jk-input py-1 px-2 font-mono-jk text-xs" aria-label="Quick KaTeX math preview input" />
                <button type="button" onClick={() => insertSnippet(`$${mathExpr}$`)} className="px-2 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer shrink-0">Insert</button>
              </div>
              <div className="p-2 bg-[var(--surface)] border border-[var(--line)] rounded text-sm overflow-auto" dangerouslySetInnerHTML={{ __html: renderKatexMath(mathExpr, true) }} />
            </div>
          )}

          <div className="relative flex-1 min-h-[360px] bg-[var(--surface)] font-mono-jk text-[13px] leading-5 overflow-hidden">
            <pre ref={highlightRef} aria-hidden="true" className="absolute inset-0 m-0 p-3 overflow-hidden whitespace-pre-wrap break-words pointer-events-none select-none font-mono-jk text-[13px] leading-5">
              {codeLines.map((line, i) => (
                <div key={i}>
                  {tokenizeLatexLine(line).map((tok, k) => (
                    <Fragment key={k}>{tok.kind === 'plain' ? tok.text : <span className={TOKEN_CLS[tok.kind]}>{tok.text}</span>}</Fragment>
                  ))}
                </div>
              ))}
            </pre>
            <textarea
              ref={textareaRef}
              aria-label="LaTeX source editor"
              spellCheck={false}
              value={currentCode}
              onScroll={(e) => {
                if (highlightRef.current) {
                  highlightRef.current.scrollTop = e.currentTarget.scrollTop;
                  highlightRef.current.scrollLeft = e.currentTarget.scrollLeft;
                }
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void handleCompile(); }
                else if (e.key === 'Tab') { e.preventDefault(); insertSnippet('  '); }
              }}
              onChange={(e) => updateActiveProject((p) => ({ ...p, files: { ...p.files, [activeFile]: e.target.value } }))}
              className="relative z-10 w-full h-full min-h-[360px] p-3 bg-transparent text-transparent caret-[var(--ink)] resize-none outline-none font-mono-jk text-[13px] leading-5 whitespace-pre-wrap break-words overflow-auto"
            />
          </div>
        </section>

        <section className={`jk-surface flex flex-col overflow-hidden bg-[var(--surface)] min-h-[420px] ${mobilePane === 'edit' ? 'max-lg:hidden' : ''}`}>
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-subtle)] border-b-2 border-[var(--line)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" disabled={compiling} onClick={() => void handleCompile()} className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-60 rounded">
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>{compiling ? 'Compiling...' : 'Compile'}</span>
              </button>
              <div className="inline-flex border border-[var(--line-strong)] rounded overflow-hidden bg-[var(--surface)]">
                <button
                  type="button"
                  aria-pressed={engine !== 'xelatex'}
                  title="pdfLaTeX. BibTeX runs automatically when the document has a bibliography."
                  onClick={() => setEngine('pdflatex')}
                  className="px-2 py-1 text-[11px] font-extrabold cursor-pointer bg-[var(--ink)] text-[var(--surface)]"
                >
                  pdfLaTeX
                </button>
                {/* XeTeX in the current engine build aborts at startup ("cannot read font names"),
                    so the button stays visible but disabled until the engine is fixed upstream. */}
                <button
                  type="button"
                  disabled
                  title="XeLaTeX does not start in this TeX engine build yet. pdfLaTeX handles most documents, including accented text with \usepackage[T1]{fontenc}."
                  className="px-2 py-1 text-[11px] font-extrabold opacity-50 cursor-not-allowed"
                >
                  XeLaTeX
                </button>
              </div>
              <button type="button" role="switch" aria-checked={autoCompile} onClick={() => setAutoCompile((v) => !v)} className={`px-2 py-1 text-[11px] font-extrabold border border-[var(--line-strong)] rounded cursor-pointer ${autoCompile ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--surface)]'}`}>
                Auto {autoCompile ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))} className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded"><ZoomOut className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => setZoom(1)} className="px-1.5 py-0.5 font-mono-jk text-[11px] font-bold bg-[var(--surface)] border border-[var(--line)] rounded cursor-pointer">{Math.round(zoom * 100)}%</button>
              <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))} className="p-1 bg-[var(--surface)] jk-tactile-sm cursor-pointer rounded"><ZoomIn className="w-3.5 h-3.5" /></button>
              <button type="button" disabled={!pdfBytes} onClick={handleDownloadPdf} aria-label="Download PDF" className="inline-flex items-center gap-1 px-2 py-1 text-xs font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-40 rounded">
                <Download className="w-3.5 h-3.5" /><span>PDF</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 bg-[var(--bg-subtle)] jk-scroll-area space-y-4">
            {!pdfBytes ? (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center p-6">
                <p className="font-mono-jk text-xs font-bold text-[var(--ink-muted)]" data-testid="latex-progress">{progressMsg}</p>
              </div>
            ) : (
              <div ref={previewWrapRef} className="space-y-4" data-testid="latex-pdf-preview" />
            )}
          </div>

          {missingFiles.length > 0 && !compiling && (
            <div className="p-3 space-y-2 bg-[var(--accent-primary)] text-[#111111] text-xs border-t-2 border-[var(--line)]" data-testid="latex-missing-packages">
              <p className="font-bold">
                {onlinePackages
                  ? `Could not find ${missingFiles.join(', ')}, even on packages.siglum.org. Check the package name.`
                  : `${missingFiles.join(', ')} ${missingFiles.length === 1 ? 'is' : 'are'} not in the offline TeX files.`}
              </p>
              {!onlinePackages && (
                <>
                  <p>LeelKit can download the package from packages.siglum.org. Only the package name is sent; your document stays in this browser. Downloaded packages are cached for offline use.</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onlinePackagesRef.current = true;
                        setOnlinePackages(true);
                        try {
                          if (rememberOnline) localStorage.setItem(ONLINE_PACKAGES_KEY, '1');
                        } catch { /* ignore */ }
                        void handleCompile();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 font-extrabold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm cursor-pointer rounded"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download and compile</span>
                    </button>
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input type="checkbox" checked={rememberOnline} onChange={(e) => setRememberOnline(e.target.checked)} />
                      Always download missing packages
                    </label>
                  </div>
                </>
              )}
            </div>
          )}

          {showRawLog && (
            <div className="max-h-48 overflow-auto p-3 bg-[#111111] text-[#f4f0e8] font-mono-jk text-[11px] whitespace-pre-wrap border-t-2 border-[var(--line)]">
              {compileLog || 'No compiler output yet.'}
            </div>
          )}

          <div className="px-3 py-1.5 flex items-center justify-between gap-2 bg-[var(--surface)] font-mono-jk text-xs border-t-2 border-[var(--line)]">
            <span className="inline-flex items-center gap-1.5 font-bold">
              {errorCount > 0 && <AlertTriangle className="w-3.5 h-3.5 text-[var(--danger-text)]" />}
              <span>{errorCount} errors · {warningCount} warnings{pageCount > 0 ? ` · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}` : ''}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <button
                type="button"
                role="switch"
                aria-checked={onlinePackages}
                title="Download packages missing from the offline TeX files from packages.siglum.org"
                onClick={() => {
                  const next = !onlinePackages;
                  onlinePackagesRef.current = next;
                  setOnlinePackages(next);
                  setRememberOnline(next);
                  try {
                    if (next) localStorage.setItem(ONLINE_PACKAGES_KEY, '1');
                    else localStorage.removeItem(ONLINE_PACKAGES_KEY);
                  } catch { /* ignore */ }
                }}
                className={`px-2 py-0.5 text-[11px] font-bold border border-[var(--line)] rounded cursor-pointer ${onlinePackages ? 'bg-[var(--accent-success)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`}
              >
                Online packages {onlinePackages ? 'ON' : 'OFF'}
              </button>
              <button type="button" onClick={() => setShowRawLog((v) => !v)} className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-[var(--bg-subtle)] border border-[var(--line)] rounded cursor-pointer">
                <Terminal className="w-3 h-3" /><span>{showRawLog ? 'Hide log' : 'Raw log'}</span>
              </button>
            </span>
          </div>
        </section>
      </div>

      <dialog ref={projectsDialogRef} className="jk-dialog" aria-label="Local LaTeX Projects" onCancel={(e) => { e.preventDefault(); setProjectsModalOpen(false); }} onClick={(e) => { if (e.target === projectsDialogRef.current) setProjectsModalOpen(false); }}>
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold uppercase">Saved Local Projects</h2>
            <button type="button" onClick={() => setProjectsModalOpen(false)} className="p-1 rounded hover:bg-[var(--bg-subtle)] cursor-pointer" aria-label="Close projects dialog"><X className="w-4 h-4" /></button>
          </div>
          <ul className="space-y-2 max-h-72 overflow-auto">
            {projects.map((p) => (
              <li key={p.id} className="p-3 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-extrabold text-sm truncate">{p.name}</div>
                  <div className="font-mono-jk text-[11px] text-[var(--ink-muted)]">{Object.keys(p.files).length} files · main: {p.mainFile}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => { setActiveProjectId(p.id); setActiveFile(p.mainFile); setPdfBytes(null); try { localStorage.setItem(ACTIVE_PROJECT_KEY, p.id); } catch { /* ignore */ } setProjectsModalOpen(false); }} className="px-2.5 py-1 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer">Open</button>
                  {projects.length > 1 && (
                    <button type="button" aria-label={`Delete project ${p.name}`} onClick={() => { void idbDeleteLatexProject(p.id); const rem = projects.filter((x) => x.id !== p.id); setProjects(rem); if (activeProjectId === p.id && rem[0]) { setActiveProjectId(rem[0].id); setActiveFile(rem[0].mainFile); } }} className="p-1.5 text-[var(--danger-text)] cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </div>
  );
}
