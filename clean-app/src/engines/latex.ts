// LaTeX editor engine: BusyTeX compiler setup, projects in IndexedDB, ZIP import and export,
// and PDF preview. It lives apart from markdown-latex.ts so the Markdown and line tools load
// without the LaTeX compiler, pdf.js and fflate.
import { SiglumCompiler, type CompileResult } from '@siglum/engine/compiler';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import * as pdfjsLib from 'pdfjs-dist';
import { openLocalDb } from '../state/preferences';
import { resolveAssetUrl } from '../utils/assets';
import siglumRelease from './siglum-release.json';

// ---------------------------------------------------------------------------
// 4. BusyTeX / Siglum LaTeX Compiler Bridge (MV3 CSP & Offline Safe)
// ---------------------------------------------------------------------------

export interface BusyTexConfig {
  workerUrl: string;
  wasmUrl: string;
  jsUrl: string;
  bundlesUrl: string;
  xzwasmUrl: string;
  enableCtan: boolean;
  enableLazyFS: false;
  ctanProxyUrl: string | null;
}

/** The TeX Live release the staged bundles come from. Packages outside them come from here. */
export const SIGLUM_RELEASE_URL = `https://packages.siglum.org/releases/${siglumRelease.releaseId}`;

/**
 * Compiler settings. By default the compiler uses only the TeX files staged with the app and
 * makes no network requests. With allowOnlinePackages, a package missing from those files is
 * downloaded from packages.siglum.org. Only the package name is sent, never the document.
 */
export function getBusyTexConfig(allowOnlinePackages = false): BusyTexConfig {
  return {
    workerUrl: resolveAssetUrl('/tex/tex-worker.js'),
    wasmUrl: resolveAssetUrl('/tex/wasm/busytex.wasm'),
    jsUrl: resolveAssetUrl('/tex/wasm/busytex.js'),
    bundlesUrl: resolveAssetUrl('/tex/bundles').replace(/\/+$/, ''),
    xzwasmUrl: resolveAssetUrl('/tex/xzwasm.js'),
    enableCtan: allowOnlinePackages,
    enableLazyFS: false,
    ctanProxyUrl: allowOnlinePackages ? SIGLUM_RELEASE_URL : null
  };
}

/** Returns the TeX files a failed compile could not find, such as tikz.sty. */
export function findMissingTexFiles(log: string): string[] {
  const found = new Set<string>();
  for (const match of log.matchAll(/File [`'"]([^'"`\s]+)'? not found/g)) found.add(match[1]);
  for (const match of log.matchAll(/I can't find file [`'"]([^'"`\s]+)'/g)) found.add(match[1]);
  return [...found];
}

export interface LatexDiagnostic {
  severity: 'error' | 'warning';
  line?: number;
  message: string;
}

export interface LatexOutlineItem {
  level: number;
  command: string;
  title: string;
  line: number;
}

export function extractLatexOutline(tex: string): LatexOutlineItem[] {
  const lines = tex.replace(/\r\n?/g, '\n').split('\n');
  const levels: Record<string, number> = {
    part: 0,
    chapter: 1,
    section: 2,
    subsection: 3,
    subsubsection: 4
  };
  const outline: LatexOutlineItem[] = [];
  const re = /\\(part|chapter|section|subsection|subsubsection)\*?(?:\[[^\]]*\])?\{([^}]+)\}/;

  for (let i = 0; i < lines.length; i++) {
    const cleanLine = lines[i].replace(/(^|[^\\])%.*$/, '$1');
    const m = cleanLine.match(re);
    if (m) {
      outline.push({
        level: levels[m[1]] ?? 2,
        command: m[1],
        title: m[2].trim(),
        line: i + 1
      });
    }
  }
  return outline;
}

export function parseTexDiagnostics(log: string): LatexDiagnostic[] {
  if (!log) return [];
  const diagnostics: LatexDiagnostic[] = [];
  const lines = log.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fileErr = line.match(/^(.+?):(\d+):\s*(.+)$/);
    if (fileErr) {
      diagnostics.push({
        severity: 'error',
        line: Number(fileErr[2]),
        message: fileErr[3].trim()
      });
      continue;
    }
    if (line.startsWith('! ')) {
      const nextLine = lines[i + 1] ?? '';
      const lineMatch = nextLine.match(/^l\.(\d+)/);
      diagnostics.push({
        severity: 'error',
        line: lineMatch ? Number(lineMatch[1]) : undefined,
        message: line.slice(2).trim()
      });
      continue;
    }
    if (/LaTeX Warning:|Package .* Warning:|Overfull \\hbox|Underfull \\hbox/i.test(line)) {
      const lineMatch = line.match(/line(?:s)?\s+(\d+)/i);
      diagnostics.push({
        severity: 'warning',
        line: lineMatch ? Number(lineMatch[1]) : undefined,
        message: line.trim()
      });
    }
  }
  return diagnostics;
}

export type LatexEngineChoice = 'pdflatex' | 'xelatex' | 'bibtex';

export interface LatexCompileCallbacks {
  onLog?: (msg: string) => void;
  onProgress?: (stage: string, detail: string) => void;
}

export function createLatexCompiler(
  callbacks: LatexCompileCallbacks = {},
  allowOnlinePackages = false
): SiglumCompiler {
  const cfg = getBusyTexConfig(allowOnlinePackages);
  return new SiglumCompiler({
    workerUrl: cfg.workerUrl,
    wasmUrl: cfg.wasmUrl,
    jsUrl: cfg.jsUrl,
    bundlesUrl: cfg.bundlesUrl,
    enableCtan: cfg.enableCtan,
    enableLazyFS: cfg.enableLazyFS,
    ctanProxyUrl: cfg.ctanProxyUrl ?? undefined,
    xzwasmUrl: cfg.xzwasmUrl,
    onLog: callbacks.onLog,
    onProgress: callbacks.onProgress
  });
}

export type { CompileResult };

export const DEFAULT_LATEX_MAIN = `\\documentclass[11pt,a4paper]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath,amssymb}
\\usepackage{hyperref}

\\title{Offline \\LaTeX\\ Research Note}
\\author{LeelKit Local Workspace}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
This document is compiled 100\\% locally inside your browser using BusyTeX WebAssembly. Zero files leave your device.
\\end{abstract}

\\section{Introduction}
Browser-native typesetting enables reproducible papers and technical notes even completely offline. For foundational context, see~\\cite{knuth1984texbook}.

\\section{Mathematical Notation}
Gaussian normalization and Euler's identity render crisply via pdf\\LaTeX:
\\begin{equation}
  \\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}, \\qquad e^{i\\pi} + 1 = 0.
\\end{equation}

\\subsection{Summary Metrics}
\\begin{tabular}{@{}lcc@{}}
\\hline
Engine & Local Cache & Uploads \\\\
\\hline
pdf\\LaTeX & IndexedDB / SW & 0 bytes \\\\
Xe\\LaTeX  & IndexedDB / SW & 0 bytes \\\\
\\hline
\\end{tabular}

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}
`;

export const DEFAULT_LATEX_BIB = `@book{knuth1984texbook,
  author    = {Donald E. Knuth},
  title     = {The {\\TeX}book},
  year      = {1984},
  publisher = {Addison-Wesley}
}
`;

export interface LatexProject {
  id: string;
  name: string;
  mainFile: string;
  files: Record<string, string>;
  updatedAt: number;
}

export function createDefaultLatexProject(id = 'default-note'): LatexProject {
  return {
    id,
    name: 'Research Note',
    mainFile: 'main.tex',
    files: {
      'main.tex': DEFAULT_LATEX_MAIN,
      'references.bib': DEFAULT_LATEX_BIB
    },
    updatedAt: Date.now()
  };
}

export async function idbGetAllLatexProjects(): Promise<LatexProject[]> {
  try {
    const db = await openLocalDb();
    if (!db) return [];
    return await new Promise((resolve) => {
      const tx = db.transaction('latexProjects', 'readonly');
      const req = tx.objectStore('latexProjects').getAll();
      req.onsuccess = () => resolve((req.result as LatexProject[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function idbSaveLatexProject(project: LatexProject): Promise<void> {
  try {
    const db = await openLocalDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction('latexProjects', 'readwrite');
      tx.objectStore('latexProjects').put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB write errors
  }
}

export async function idbDeleteLatexProject(id: string): Promise<void> {
  try {
    const db = await openLocalDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction('latexProjects', 'readwrite');
      tx.objectStore('latexProjects').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB delete errors
  }
}

export interface LatexHighlightToken {
  text: string;
  kind: 'plain' | 'comment' | 'command' | 'math' | 'brace';
}

export function tokenizeLatexLine(line: string): LatexHighlightToken[] {
  // Group 2 also matches escaped symbols such as \% \$ \{ and \\, so \% does not start a comment.
  const tokenRe = /(%.*$)|(\\[a-zA-Z@]+\*?|\\[^a-zA-Z@\s])|(\$[^$\n]*\$)|([{}[\]])/g;
  const tokens: LatexHighlightToken[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(line)) !== null) {
    if (m.index > last) {
      tokens.push({ text: line.slice(last, m.index), kind: 'plain' });
    }
    const kind: LatexHighlightToken['kind'] = m[1]
      ? 'comment'
      : m[2]
        ? 'command'
        : m[3]
          ? 'math'
          : 'brace';
    tokens.push({ text: m[0], kind });
    last = m.index + m[0].length;
  }
  if (last < line.length) {
    tokens.push({ text: line.slice(last), kind: 'plain' });
  }
  return tokens.length > 0 ? tokens : [{ text: ' ', kind: 'plain' }];
}

export function exportLatexProjectZip(
  files: Record<string, string>,
  pdfBytes?: Uint8Array | null
): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, content] of Object.entries(files)) {
    entries[name] = strToU8(content);
  }
  if (pdfBytes) {
    entries['output.pdf'] = pdfBytes;
  }
  return zipSync(entries);
}

export async function parseImportedLatexFiles(
  fileList: FileList
): Promise<{ imported: Record<string, string>; firstTex: string }> {
  const imported: Record<string, string> = {};
  let firstTex = '';
  for (const f of Array.from(fileList)) {
    if (f.name.toLowerCase().endsWith('.zip')) {
      const unzipped = unzipSync(new Uint8Array(await f.arrayBuffer()));
      for (const [innerPath, bytes] of Object.entries(unzipped)) {
        if (/\.(tex|bib|sty|cls|txt|md)$/i.test(innerPath) && bytes.byteLength > 0) {
          const base = innerPath.split('/').pop() || innerPath;
          imported[base] = strFromU8(bytes);
          if (!firstTex && base.endsWith('.tex')) firstTex = base;
        }
      }
    } else {
      imported[f.name] = await f.text();
      if (!firstTex && f.name.endsWith('.tex')) firstTex = f.name;
    }
  }
  return { imported, firstTex };
}

export async function renderPdfBytesToContainer(
  container: HTMLElement,
  pdfBytes: Uint8Array,
  zoom: number,
  isCancelled: () => boolean
): Promise<number> {
  pdfjsLib.GlobalWorkerOptions.workerSrc = resolveAssetUrl('/pdfjs/pdf.worker.min.mjs');
  const pdfDoc = await pdfjsLib.getDocument({
    data: pdfBytes.slice(0),
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/')
  }).promise;

  try {
    if (isCancelled()) return 0;
    // Zoom 1 fits the page to the preview width. Pages render off screen and replace the old
    // pages in one step, so a recompile does not blank the preview or reset its scroll position.
    const availableWidth = Math.max(0, container.clientWidth - 12);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvases: HTMLCanvasElement[] = [];
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      if (isCancelled()) return 0;
      const baseWidth = page.getViewport({ scale: 1 }).width;
      const fitScale = availableWidth > 0 ? availableWidth / baseWidth : 1.35;
      const viewport = page.getViewport({ scale: fitScale * zoom });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      canvas.className = 'mx-auto bg-white border border-[var(--line-strong)] [box-shadow:var(--shadow-md)] block';
      canvas.setAttribute('data-testid', `latex-pdf-page-${pageNum}`);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        await page.render({ canvasContext: ctx, viewport }).promise;
      }
      page.cleanup();
      canvases.push(canvas);
    }
    if (isCancelled()) return 0;
    container.replaceChildren(...canvases);
    return pdfDoc.numPages;
  } finally {
    await pdfDoc.destroy();
  }
}
