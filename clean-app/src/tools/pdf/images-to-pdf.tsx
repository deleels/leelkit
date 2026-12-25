import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FilePlus2, RefreshCw, Trash2 } from 'lucide-react';
import {
  convertImagesToPdf,
  createSolidSamplePngBytes,
  formatFileBytes,
  type ImagesToPdfOptions
} from '../../engines/pdf-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import { usePageFiles } from '../../state/page-files';
import { readFileBytes } from './pages-shared';
import {
  buildPreviewFromPdfBytes,
  ErrorAlertBanner,
  PdfOutputSection,
  revokeThumbs,
  type BuiltPdfPreview
} from './convert-shared';
import { FileDrop } from '../../components/shell/FileDrop';
import { tx } from '../../i18n/ui';


interface QueuedImage {
  id: string;
  name: string;
  bytes: Uint8Array;
  mime: string;
  previewUrl: string;
}

export function ImagesToPdfTool({
  initialFile,
  onClearInitialFile
}: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
}) {
  const { setStatusText } = useToolShell();
  const inputRef = useRef<HTMLInputElement>(null);
  const handledInitialRef = useRef<File | null>(null);
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [opts, setOpts] = useState<ImagesToPdfOptions>({ pageSize: 'a4', orientation: 'auto', marginPt: 24 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BuiltPdfPreview | null>(null);
  const itemsRef = useRef<QueuedImage[]>([]);
  itemsRef.current = items;
  const previewRef = useRef<BuiltPdfPreview | null>(null);
  previewRef.current = preview;

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      if (previewRef.current) revokeThumbs(previewRef.current.thumbs);
    };
  }, []);

  const buildPdf = useCallback(
    async (list: QueuedImage[], currentOpts: ImagesToPdfOptions) => {
      if (list.length === 0) return;
      setBusy(true);
      setError(null);
      try {
        const res = await convertImagesToPdf(
          list.map((it) => ({ name: it.name, bytes: it.bytes, mime: it.mime })),
          currentOpts
        );
        const nextPreview = await buildPreviewFromPdfBytes(
          'images-bundle.pdf',
          res.pdfBytes,
          res.pageCount,
          `${list.length} image(s) combined`
        );
        setPreview((prev) => {
          if (prev) revokeThumbs(prev.thumbs);
          return nextPreview;
        });
        setStatusText(tx('Built {pageCount}-page PDF ({v2})', { pageCount: res.pageCount, v2: formatFileBytes(res.pdfBytes.byteLength) }));
      } catch (err) {
        setError(err instanceof Error ? err.message : tx('Failed to convert images to PDF.'));
      } finally {
        setBusy(false);
      }
    },
    [setStatusText]
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      setError(null);
      const next: QueuedImage[] = [];
      for (const f of files) {
        const bytes = await readFileBytes(f);
        const mime = f.type || 'image/png';
        next.push({
          id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: f.name || 'image.png',
          bytes,
          mime,
          previewUrl: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }))
        });
      }
      const merged = [...itemsRef.current, ...next];
      setItems(merged);
      await buildPdf(merged, opts);
    },
    [buildPdf, opts]
  );

  useEffect(() => {
    if (initialFile && initialFile !== handledInitialRef.current) {
      handledInitialRef.current = initialFile;
      void addFiles([initialFile]).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, addFiles, onClearInitialFile]);

  usePageFiles((files) => void addFiles(files));

  const loadSampleImages = async () => {
    const samples: Array<{ name: string; color: [number, number, number] }> = [
      { name: 'sample-yellow.png', color: [255, 216, 77] },
      { name: 'sample-mint.png', color: [110, 231, 183] },
      { name: 'sample-coral.png', color: [255, 107, 94] }
    ];
    const next: QueuedImage[] = samples.map((s, idx) => {
      const bytes = createSolidSamplePngBytes(240, 160, s.color);
      return {
        id: `sample-${idx}`,
        name: s.name,
        bytes,
        mime: 'image/png',
        previewUrl: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      };
    });
    setItems((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return next;
    });
    await buildPdf(next, opts);
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setItems(copy);
  };

  const removeItem = (index: number) => {
    const target = items[index];
    if (target) URL.revokeObjectURL(target.previewUrl);
    setItems(items.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,image/*"
        aria-label={tx('Choose image files')}
        className="sr-only"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length > 0) void addFiles(list);
          e.target.value = '';
        }}
      />

      {items.length === 0 && (
        <FileDrop
          title={tx('Drop images here')}
          chooseLabel={tx('Add Images')}
          inputLabel={tx('Choose image files')}
          accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,image/*"
          multiple
          disabled={busy}
          onFiles={(files) => void addFiles(files)}
          samples={[{ label: tx('Load Sample Images'), onClick: () => void loadSampleImages() }]}
        />
      )}

      {items.length > 0 && (
      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          aria-label={tx('Add Images')}
          title={tx('Add Images')}
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
        </button>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => void buildPdf(items, opts)}
            disabled={busy}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tx('Build PDF (')}{items.length})</span>
          </button>
        )}
      </div>
      )}

      <ErrorAlertBanner error={error} />

      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs font-medium">
          <span className="block text-xs text-[var(--ink-muted)]">{tx('Page Size')}</span>
          <select
            value={opts.pageSize}
            onChange={(e) => setOpts((p) => ({ ...p, pageSize: e.target.value as ImagesToPdfOptions['pageSize'] }))}
            className="jk-select"
          >
            <option value="a4">A4</option>
            <option value="letter">{tx('US Letter')}</option>
            <option value="fit">{tx('Fit to Image')}</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium">
          <span className="block text-xs text-[var(--ink-muted)]">{tx('Orientation')}</span>
          <select
            value={opts.orientation}
            onChange={(e) => setOpts((p) => ({ ...p, orientation: e.target.value as ImagesToPdfOptions['orientation'] }))}
            disabled={opts.pageSize === 'fit'}
            className="jk-select disabled:opacity-60"
          >
            <option value="auto">{tx('Auto per Image')}</option>
            <option value="portrait">{tx('Portrait')}</option>
            <option value="landscape">{tx('Landscape')}</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium min-w-[140px]">
          <span className="block text-xs text-[var(--ink-muted)]">
            {tx('Margin (')}{opts.marginPt} {tx('pt)')}
          </span>
          <input
            type="range"
            min={0}
            max={72}
            step={6}
            value={opts.marginPt}
            onChange={(e) => setOpts((p) => ({ ...p, marginPt: Number(e.target.value) }))}
            className="w-full accent-[var(--accent)]"
          />
        </label>
      </div>

      {items.length > 0 && (
        <div className="p-4 jk-surface space-y-2">
          <div className="text-xs font-semibold text-[var(--ink-muted)]">
            {tx('Image Queue (')}{items.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {items.map((it, idx) => (
              <div key={it.id} className="p-2.5 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded flex items-center gap-2.5">
                <img src={it.previewUrl} alt={it.name} className="w-12 h-12 object-cover border border-[var(--line-strong)] bg-white shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate">{it.name}</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    #{idx + 1} · {formatFileBytes(it.bytes.byteLength)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={tx('Move {name} up', { name: it.name })}
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 bg-white border border-[var(--line-strong)] rounded disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={tx('Move {name} down', { name: it.name })}
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1 bg-white border border-[var(--line-strong)] rounded disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={tx('Remove {name}', { name: it.name })}
                    onClick={() => removeItem(idx)}
                    className="p-1 bg-[var(--accent-danger)] border border-[var(--line-strong)] rounded cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <PdfOutputSection preview={preview} />
    </div>
  );
}
