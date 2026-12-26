import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FilePlus2, RefreshCw, Trash2 } from 'lucide-react';
import {
  convertImagesToPdf,
  createSolidSamplePngBytes,
  type ImagesToPdfOptions
} from '../../engines/pdf-convert';
import { useToolShell } from '../../components/shell/ToolShell';
import { usePageFiles } from '../../state/page-files';
import { useJob } from '../../state/job';
import { addFilesToList, addToList, useCarriedFile, useOnChange, usePicking } from '../../state/picked-file';
import { readFileBytes } from './pages-shared';
import {
  buildPreviewFromPdfBytes,
  ErrorAlertBanner,
  PdfOutputSection,
  releaseUrls,
  type BuiltPdfPreview
} from './convert-shared';
import { FileDrop } from '../../components/shell/FileDrop';
import { formatBytes } from '../../utils/format-bytes';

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
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [opts, setOpts] = useState<ImagesToPdfOptions>({ pageSize: 'a4', orientation: 'auto', marginPt: 24 });
  const [additions, setAdditions] = useState(0);
  const { reading, refusal } = usePicking();
  const job = useJob<BuiltPdfPreview>(items, [opts]);
  const busy = reading > 0 || job.busy;
  const itemsRef = useRef<QueuedImage[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      releaseUrls(itemsRef.current);
    };
  }, []);

  const build = (begin: typeof job.run) => {
    if (items.length === 0) return;
    void begin(async ({ isCurrent }) => {
      const res = await convertImagesToPdf(items.map(({ name, bytes, mime }) => ({ name, bytes, mime })), opts);
      const built = await buildPreviewFromPdfBytes('images-bundle.pdf', res.pdfBytes, res.pageCount, `${items.length} image(s) combined`);
      if (!isCurrent()) releaseUrls(built.thumbs);
      return built;
    }, ({ pageCount, bytes }) => setStatusText(`Built ${pageCount}-page PDF (${formatBytes(bytes.byteLength)})`));
  };
  useOnChange(additions || null, () => build(job.start));

  const openImage = async ({ name, bytes, mime }: Pick<QueuedImage, 'name' | 'bytes' | 'mime'>): Promise<QueuedImage> => {
    const previewUrl = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
    const image = new Image();
    image.src = previewUrl;
    try {
      await image.decode();
    } catch (problem) {
      URL.revokeObjectURL(previewUrl);
      throw problem;
    }
    return { name, bytes, mime, id: crypto.randomUUID(), previewUrl };
  };
  const showAdded = (added: QueuedImage[]) => {
    setItems((prev) => [...prev, ...added]);
    setAdditions((count) => count + 1);
  };

  const addFiles = (files: File[]) => addFilesToList(files, 'image', async (file) =>
    openImage({ name: file.name, bytes: await readFileBytes(file), mime: file.type || 'image/png' }), showAdded);
  useCarriedFile(initialFile, onClearInitialFile, (file) => void addFiles([file]));

  usePageFiles((files) => void addFiles(files));

  const loadSampleImages = async () => {
    const samples: Array<{ name: string; color: [number, number, number] }> = [
      { name: 'sample-yellow.png', color: [255, 216, 77] },
      { name: 'sample-mint.png', color: [110, 231, 183] },
      { name: 'sample-coral.png', color: [255, 107, 94] }
    ];
    await addToList(() => Promise.all(samples.map(({ name, color }) => openImage({ name, bytes: createSolidSamplePngBytes(240, 160, color), mime: 'image/png' }))), showAdded);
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
        aria-label="Choose image files"
        className="sr-only"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length > 0) void addFiles(list);
          e.target.value = '';
        }}
      />

      {items.length === 0 && (
        <FileDrop
          title="Drop images here"
          chooseLabel="Add Images"
          inputLabel="Choose image files"
          accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,image/*"
          multiple
          onFiles={(files) => void addFiles(files)}
          samples={[{ label: 'Load Sample Images', onClick: () => void loadSampleImages() }]}
        />
      )}

      {items.length > 0 && (
      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          aria-label="Add Images"
          title="Add Images"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
        </button>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => build(job.run)}
            disabled={busy}
            className="ms-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Build PDF ({items.length})</span>
          </button>
        )}
      </div>
      )}

      <ErrorAlertBanner error={refusal ?? job.error} />

      <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs font-medium">
          <span className="block text-xs text-[var(--ink-muted)]">Page Size</span>
          <select
            value={opts.pageSize}
            onChange={(e) => setOpts((p) => ({ ...p, pageSize: e.target.value as ImagesToPdfOptions['pageSize'] }))}
            className="jk-select"
          >
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
            <option value="fit">Fit to Image</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium">
          <span className="block text-xs text-[var(--ink-muted)]">Orientation</span>
          <select
            value={opts.orientation}
            onChange={(e) => setOpts((p) => ({ ...p, orientation: e.target.value as ImagesToPdfOptions['orientation'] }))}
            disabled={opts.pageSize === 'fit'}
            className="jk-select disabled:opacity-60"
          >
            <option value="auto">Auto per Image</option>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-medium min-w-[140px]">
          <span className="block text-xs text-[var(--ink-muted)]">
            Margin ({opts.marginPt} pt)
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
            Image Queue ({items.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {items.map((it, idx) => (
              <div key={it.id} className="p-2.5 bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded flex items-center gap-2.5">
                <img src={it.previewUrl} alt={it.name} className="w-12 h-12 object-cover border border-[var(--line-strong)] bg-white shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate">{it.name}</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    #{idx + 1} · {formatBytes(it.bytes.byteLength)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move ${it.name} up`}
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 bg-white border border-[var(--line-strong)] rounded disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${it.name} down`}
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1 bg-white border border-[var(--line-strong)] rounded disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${it.name}`}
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

      <PdfOutputSection preview={job.result} />
    </div>
  );
}
