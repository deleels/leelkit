import DOMPurify from 'dompurify';
import type katexModule from 'katex';

// KaTeX is large, so it loads only when a tool renders math.
let katexLib: typeof katexModule | null = null;
let katexLoading: Promise<void> | null = null;

/** Loads KaTeX. renderKatexMath renders math once this promise resolves. */
export function preloadKatex(): Promise<void> {
  katexLoading ??= import('katex').then((mod) => {
    katexLib = (mod as { default?: typeof katexModule }).default ?? (mod as unknown as typeof katexModule);
  });
  return katexLoading;
}

export function isKatexReady(): boolean {
  return katexLib !== null;
}

// ---------------------------------------------------------------------------
// 3. Markdown & HTML Suite (marked + DOMPurify + turndown + KaTeX)
// ---------------------------------------------------------------------------

export function sanitizeHtml(dirtyHtml: string): string {
  return DOMPurify.sanitize(dirtyHtml, {
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button', 'meta', 'link', 'base'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'onsubmit'],
    ALLOW_UNKNOWN_PROTOCOLS: false
  });
}

export function renderKatexMath(tex: string, displayMode = false): string {
  if (!katexLib) {
    // Show the source until KaTeX loads. Callers re-render when preloadKatex resolves.
    void preloadKatex();
    return sanitizeHtml(`<code>${escapeMathSource(tex)}</code>`);
  }
  try {
    const raw = katexLib.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml'
    });
    return sanitizeHtml(raw);
  } catch {
    return sanitizeHtml(`<code>${tex}</code>`);
  }
}

function escapeMathSource(tex: string): string {
  return tex.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function downloadTextOrBytes(
  filename: string,
  data: string | Uint8Array,
  mime = 'text/plain;charset=utf-8'
): void {
  const blobPart: BlobPart = typeof data === 'string' ? data : new Uint8Array(data);
  const blob = new Blob([blobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}


