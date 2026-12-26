import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Download, FileText, FileWarning, Lock, Minimize2, Plus, X } from 'lucide-react';
import { renderPdfThumbnails } from '../../engines/pdf-assembly';
import {
  COMPRESS_PRESET_DEFAULTS,
  compressPdf,
  createSamplePdf,
  warmCompression,
  type CompressPreset
} from '../../engines/pdf-inspect-crypto';
import { LockedPdfError } from '../../engines/open-pdf';
import { createStoredZip } from '../../engines/stored-zip';
import { FileDrop } from '../../components/shell/FileDrop';
import { SizeChart, savedLabel } from '../../components/shell/SizeChart';
import { usePageFiles } from '../../state/page-files';
import { addToList, useCarriedFile } from '../../state/picked-file';
import { saveFile } from '../../state/save-file';
import { useOfferResult } from '../../state/tool-result';
import { formatBytes } from '../../utils/format-bytes';
import { CompressQueue, needsWork, withoutOldResult, type CompressSettings, type FinishedFile, type QueuedFile, type Step } from './compress-queue';

const CHOICES: ReadonlyArray<readonly [CompressPreset, string, string]> = [
  ['ebook', 'Good quality, smaller file', 'Pictures lose a little detail. Good for printing and sending.'],
  ['screen', 'Smallest file, pictures less sharp', 'Good for reading on a screen. Small print inside pictures can get hard to read.'],
  ['lossless', 'No quality loss', 'Every page keeps its look. The file often shrinks less.'],
  ['flatten', 'Every page as one picture', 'For scanned pages. Text can no longer be selected or searched.']
];

const REASONS: Record<NonNullable<QueuedFile['reason']>, string> = {
  restricted: new LockedPdfError().message,
  locked: 'This PDF is locked with a password. Remove the lock with Unlock PDF first, then add the file here again.',
  damaged: 'This PDF is damaged and cannot be opened. Try to download or export it again.',
  memory: 'This PDF needs more memory than the browser can give. Close other tabs or use a computer with more memory.',
  unreadable: 'The browser can no longer read this file. It was moved, changed or deleted. Add it again.',
  'too-big': 'This PDF is too big for the browser to open. Split it with a program on your computer, then add the parts here.',
  picture: 'A picture in this PDF is damaged and cannot be drawn, so nothing was saved. Pick another choice above. The others leave the picture as it is.',
  'not-pdf': 'This file is not a PDF.',
  unknown: 'Something in this PDF cannot be read, so it was not made smaller.'
};

const STAGES: Record<string, readonly [from: number, to: number, text: string, counted?: boolean]> = {
  reading: [0, 5, 'Opening the file'],
  scans: [5, 20, 'Making pictures smaller', true],
  images: [20, 80, 'Making pictures smaller', true],
  fonts: [80, 83, 'Packing the text'],
  content: [83, 90, 'Packing the text'],
  writing: [90, 99, 'Writing the new file'],
  pages: [5, 99, 'Turning pages into pictures', true]
};

function stepView(step?: Step): { percent: number; text: string } {
  const [from, to, text, counted] = STAGES[step ? step.stage ?? 'pages' : 'reading'];
  const { done, total } = step ?? { done: 0, total: 1 };
  const percent = Math.round(from + (to - from) * (total > 0 ? Math.min(1, done / total) : 0));
  return { percent, text: counted && total > 1 ? `${text}, ${done} of ${total}` : text };
}

const COVER = { width: 92, height: 120 };
const coverSharpness = () => Math.min(3, Math.max(2, window.devicePixelRatio));

const makeQueue = () => new CompressQueue({
  cover: async (bytes) => (await renderPdfThumbnails(bytes, { maxPages: 1, targetWidth: COVER.width * coverSharpness(), targetHeight: COVER.height * coverSharpness() }))[0].dataUrl,
  compress: (bytes, settings, { signal, onProgress }) => compressPdf(bytes, settings.preset, {
    dpi: settings.dpi,
    jpegQuality: settings.jpegQuality,
    cleanup: { metadata: settings.removeHiddenNote },
    signal,
    onProgress: (done, total, stage) => onProgress({ done, total, stage })
  })
});

function resultNotes(result: FinishedFile, before: number, settings?: CompressSettings): string[] {
  const { imagesFound = 0, imagesRecompressed = 0, imagesAtTarget = 0, keptOriginal, hadHiddenNote, blob } = result;
  const notes: string[] = [];
  if (keptOriginal) {
    notes.push('It cannot get smaller with this choice, so your original file is kept.');
    if (settings?.removeHiddenNote && hadHiddenNote) notes.push('Its hidden note is still inside.');
  } else if (imagesRecompressed > 0) {
    notes.push(`${imagesRecompressed} of ${imagesFound} pictures made smaller.`);
  }
  if (imagesFound > 0 && imagesAtTarget / imagesFound >= 0.5 && blob.size > before * 0.75) {
    if (settings?.preset === 'ebook') notes.push('Most pictures were small already. "Smallest file" can save more.');
    if (settings?.preset === 'screen') notes.push('Most pictures were small already. A lower setting in More options can save more.');
  }
  return notes;
}

function useSaveResult() {
  const [lost, setLost] = useState<Blob | null>(null);
  const save = async ({ blob, name }: FinishedFile) => {
    try {
      await blob.slice(0, 1).arrayBuffer();
      setLost(null);
      saveFile(blob, name, 'application/pdf');
    } catch {
      setLost(blob);
    }
  };
  return { save, isLost: (result?: FinishedFile | null) => Boolean(lost) && lost === result?.blob };
}

const LostFile = () => <p role="alert" className="mt-2 text-sm text-[var(--danger-text)]">{REASONS.unreadable}</p>;

function Cover({ item }: { item: QueuedFile }) {
  const Icon = item.reason === 'locked' || item.reason === 'restricted' ? Lock : item.reason ? FileWarning : FileText;
  return (
    <div className="jk-cover">
      {item.cover
        ? <img src={item.cover} alt={`First page of ${item.file.name}`} />
        : <Icon className="w-6 h-6" strokeWidth={1.5} aria-hidden="true" />}
    </div>
  );
}

function FileRow({ item, alone, running, onRemove }: { item: QueuedFile; alone: boolean; running: boolean; onRemove: () => void }) {
  const { file, state, result, reason, settings } = item;
  const step = stepView(item.step);
  const { save, isLost } = useSaveResult();
  const notes = result ? resultNotes(result, file.size, settings) : [];
  return (
    <li className="jk-file-row" data-state={state} data-testid="pdf-row">
      <Cover item={item} />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold break-words">{file.name}</p>
        {state !== 'done' && <p className="text-[0.8125rem] text-[var(--ink-muted)]">{formatBytes(file.size)}{running && state === 'waiting' && ', waiting'}</p>}
        {state === 'working' && (
          <>
            <div role="progressbar" aria-label={`Progress of ${file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={step.percent} aria-valuetext={step.text} className="jk-progress">
              <span style={{ width: `${step.percent}%` }} />
            </div>
            <p className="text-[0.8125rem]">{step.text}</p>
          </>
        )}
        {result && !alone && !result.keptOriginal && (
          <p className="text-[0.8125rem] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="jk-pill jk-pill-mint">{savedLabel(file.size, result.blob.size)}</span>
            <span>{formatBytes(file.size)} before, {formatBytes(result.blob.size)} now</span>
          </p>
        )}
        {notes.length > 0 && <p className="text-[0.8125rem] text-[var(--ink-muted)]">{notes.join(' ')}</p>}
        {!alone && isLost(result) && <LostFile />}
        {reason && <p className="text-[0.8125rem] text-[var(--danger-text)]"><strong>Not done.</strong> {REASONS[reason]}</p>}
      </div>
      <div className="flex flex-col sm:flex-row items-start gap-1.5">
        {result && !alone && (
          <button type="button" aria-label={`Download ${result.name}`} title="Download PDF" onClick={() => void save(result)} className="jk-row-button">
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <button type="button" data-remove aria-label={`Remove ${file.name}`} title="Remove from the list" onClick={onRemove} className="jk-row-button">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

function Slider({ label, value, spoken, hint, ...range }: {
  label: string; value: ReactNode; spoken: string; hint: string; min: number; max: number; step: number; now: number; onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1 text-[0.8125rem]">
      <div className="flex justify-between gap-3 font-medium"><span>{label}</span><span>{value}</span></div>
      <input type="range" aria-label={label} aria-valuetext={spoken} min={range.min} max={range.max} step={range.step} value={range.now} onChange={(e) => range.onChange(Number(e.target.value))} className="w-full" />
      <p className="text-[var(--ink-muted)]">{hint}</p>
    </div>
  );
}

function useQuality() {
  const [preset, setPreset] = useState<CompressPreset>('ebook');
  const [dpi, setDpi] = useState(COMPRESS_PRESET_DEFAULTS.ebook.dpi);
  const [detail, setDetail] = useState<number | null>(null);
  const [removeHiddenNote, setRemoveHiddenNote] = useState(false);
  const choose = (next: CompressPreset) => {
    setPreset(next);
    if (next === 'lossless') return;
    setDpi(COMPRESS_PRESET_DEFAULTS[next].dpi);
    setDetail(next === 'flatten' ? COMPRESS_PRESET_DEFAULTS.flatten.jpegQuality : null);
  };
  const settings: CompressSettings = {
    preset,
    ...(preset === 'lossless' ? {} : { dpi, jpegQuality: detail ?? undefined }),
    removeHiddenNote: preset !== 'flatten' && removeHiddenNote
  };
  return { settings, preset, choose, dpi, setDpi, detail, setDetail, removeHiddenNote, setRemoveHiddenNote };
}

function QualityPanel({ quality, disabled }: { quality: ReturnType<typeof useQuality>; disabled: boolean }) {
  const { preset, choose, dpi, setDpi, detail, setDetail, removeHiddenNote, setRemoveHiddenNote } = quality;
  return (
    <fieldset disabled={disabled} className="space-y-3 min-w-0">
      <legend className="sr-only">Quality</legend>
      <div className="grid sm:grid-cols-2 gap-2">
        {CHOICES.map(([id, label, hint]) => (
          <label key={id} className="jk-option">
            <input type="radio" name="compress-quality" checked={preset === id} onChange={() => choose(id)} aria-label={label} aria-describedby={`quality-${id}`} />
            <span>
              <span className="block font-semibold">{label}</span>
              <span id={`quality-${id}`} className="block text-[0.8125rem] text-[var(--ink-muted)]">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      <details>
        <summary className="w-fit text-[0.8125rem] font-semibold cursor-pointer">More options</summary>
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4 pt-3">
          {preset !== 'lossless' && (
            <>
              <Slider
                label="Picture sharpness"
                value={`${dpi} dots per inch (DPI)`}
                spoken={`${dpi} dots per inch`}
                hint="Fewer dots make a smaller file. 300 suits printing, 100 suits a screen."
                min={48} max={300} step={6} now={dpi} onChange={setDpi}
              />
              <Slider
                label="Picture detail (JPEG quality)"
                value={(
                  <span className="flex items-center gap-3">
                    {detail !== null && `${Math.round(detail * 100)}%`}
                    {preset !== 'flatten' && (
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={detail === null} onChange={(e) => setDetail(e.target.checked ? null : COMPRESS_PRESET_DEFAULTS[preset].jpegQuality)} className="w-4 h-4" />
                        Automatic
                      </label>
                    )}
                  </span>
                )}
                spoken={detail === null ? 'Automatic' : `${Math.round(detail * 100)}%`}
                hint={preset === 'flatten' ? 'Less detail makes a smaller file.' : 'Automatic picks a value for each picture. Move the slider to pick one yourself. Less detail makes a smaller file.'}
                min={0.1} max={0.95} step={0.05} now={detail ?? COMPRESS_PRESET_DEFAULTS[preset].jpegQuality} onChange={setDetail}
              />
            </>
          )}
          {preset !== 'flatten' && (
            <label className="flex items-start gap-2 text-[0.8125rem] cursor-pointer">
              <input type="checkbox" checked={removeHiddenNote} onChange={(e) => setRemoveHiddenNote(e.target.checked)} aria-label="Remove the hidden note (XMP metadata)" aria-describedby="hidden-note" className="mt-0.5 w-4 h-4" />
              <span>
                <span className="block font-medium">Remove the hidden note (XMP metadata)</span>
                <span id="hidden-note" className="block text-[var(--ink-muted)]">Some programs store the author, title and dates in it. Other hidden details stay. Remove PDF Metadata takes out more.</span>
              </span>
            </label>
          )}
        </div>
      </details>
    </fieldset>
  );
}

function summary(files: readonly QueuedFile[]): string {
  const done = files.filter((item) => item.result);
  const failed = files.filter(({ state }) => state === 'failed').length;
  const saved = done.reduce((sum, { file, result }) => sum + file.size - result!.blob.size, 0);
  return [
    done.length > 0 && `${done.length} of ${files.length} ${files.length === 1 ? 'PDF' : 'PDFs'} done, ${formatBytes(saved)} saved.`,
    failed > 0 && `${failed} could not be done.`
  ].filter(Boolean).join(' ');
}

function startLabel(count: number, listed: number, again: boolean): string {
  const what = listed > 1 ? ` ${count} ${count === 1 ? 'PDF' : 'PDFs'}` : again ? '' : ' PDF';
  return `Compress${what}${again ? ' again' : ''}`;
}

function Results({ files, running }: { files: readonly QueuedFile[]; running: boolean }) {
  const [zip, setZip] = useState<'idle' | 'busy' | 'failed'>('idle');
  const { save, isLost } = useSaveResult();
  const done = files.filter((item) => item.result);
  if (done.length === 0) return null;
  const before = done.reduce((sum, { file }) => sum + file.size, 0);
  const after = done.reduce((sum, { result }) => sum + result!.blob.size, 0);
  const alone = files.length === 1 ? done[0].result! : null;
  const downloadAll = async () => {
    setZip('busy');
    try {
      saveFile(await createStoredZip(done.map(({ result }) => ({ name: result!.name, data: result!.blob }))), 'compressed-pdfs.zip');
      setZip('idle');
    } catch {
      setZip('failed');
    }
  };
  return (
    <section aria-label="Result" data-testid="compress-result">
      <SizeChart before={before} after={after} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {alone ? (
          <button type="button" data-download onClick={() => void save(alone)} className="jk-btn-ink">
            <Download className="w-4 h-4" aria-hidden="true" />Download PDF
          </button>
        ) : (
          <button type="button" data-download disabled={running || zip === 'busy'} onClick={() => void downloadAll()} className="jk-btn-ink">
            <Download className="w-4 h-4" aria-hidden="true" />{zip === 'busy' ? 'Making the ZIP...' : 'Download all (ZIP)'}
          </button>
        )}
        {!alone && (
          <p className="text-sm" data-testid="compress-total">{summary(files)}</p>
        )}
      </div>
      {isLost(alone) && <LostFile />}
      {zip === 'failed' && <p role="alert" className="mt-2 text-sm text-[var(--danger-text)]">The ZIP could not be made. The files are too large for one ZIP, or an original file was moved. Download them one by one.</p>}
    </section>
  );
}

export function PdfCompressTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const [queue] = useState(makeQueue);
  const { files: queued, running } = useSyncExternalStore(queue.subscribe, queue.snapshot);
  const quality = useQuality();
  const files = queued.map((item) => withoutOldResult(item, quality.settings));
  const root = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(warmCompression, []);
  useEffect(() => () => queue.clear(), [queue]);
  usePageFiles((list) => queue.add(list));
  useCarriedFile(initialFile, onClearInitialFile, (file) => queue.add([file]));

  const only = files.length === 1 ? files[0].result : undefined;
  useOfferResult(only?.blob, only?.name ?? '', 'application/pdf');

  const canOpen = files.filter(({ cannotOpen }) => !cannotOpen);
  const finished = canOpen.filter(({ state }) => state === 'done' || state === 'failed').length;

  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current !== running && document.activeElement === document.body) {
      root.current?.querySelector<HTMLElement>(running ? '[data-cancel]' : '[data-download]:enabled, [data-start]')?.focus({ preventScroll: true });
    }
    wasRunning.current = running;
  }, [running]);

  const remove = useCallback((id: number, index: number) => {
    queue.remove(id);
    requestAnimationFrame(() => {
      const buttons = root.current?.querySelectorAll<HTMLElement>('[data-remove]') ?? [];
      (buttons[Math.min(index, buttons.length - 1)] ?? root.current?.querySelector<HTMLElement>('button'))?.focus();
    });
  }, [queue]);

  if (files.length === 0) {
    return (
      <div ref={root}>
        <FileDrop
          multiple
          title="Drop one or more PDFs here"
          chooseLabel="Choose PDFs"
          accept="application/pdf,.pdf"
          onFiles={(list) => queue.add(list)}
          samples={[{
            label: 'Load Sample PDF',
            onClick: () => void addToList(createSamplePdf, (bytes) => queue.add([new File([bytes as Uint8Array<ArrayBuffer>], 'sample-report.pdf', { type: 'application/pdf' })]))
          }]}
        />
      </div>
    );
  }

  const todo = queued.filter((item) => needsWork(item, quality.settings));
  const again = todo.length > 0 && todo.every(({ state }) => state !== 'waiting');
  const label = startLabel(todo.length, files.length, again);
  const position = Math.min(finished + 1, canOpen.length);

  return (
    <div ref={root} className="space-y-5">
      <p role="status" className="sr-only">{running ? '' : summary(files)}</p>
      <Results files={files} running={running} />
      <div className="p-4 jk-surface space-y-4">
        <QualityPanel quality={quality} disabled={running} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {running ? (
            <>
              <button type="button" data-cancel onClick={() => queue.cancel()} className="jk-btn-glass">Cancel</button>
              {canOpen.length > 1 && <span className="text-sm">Working on {position} of {canOpen.length}</span>}
            </>
          ) : todo.length > 0 ? (
            <button type="button" data-start onClick={() => queue.start(quality.settings)} className="jk-btn-ink">
              <Minimize2 className="w-4 h-4" aria-hidden="true" />{label}
            </button>
          ) : (
            <p className="text-sm text-[var(--ink-muted)]">{canOpen.length > 0 ? `To use another quality, pick it above. Then press the "${startLabel(canOpen.length, files.length, true)}" button that appears here.` : 'None of these files can be opened. Add another PDF.'}</p>
          )}
        </div>
      </div>
      <section aria-label="Your PDFs" className="space-y-2">
        <ul className="jk-file-rows">
          {files.map((item, index) => (
            <FileRow key={item.id} item={item} alone={files.length === 1} running={running} onRemove={() => remove(item.id, index)} />
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <input
            ref={picker}
            type="file"
            multiple
            accept="application/pdf,.pdf"
            aria-label="Add more PDFs"
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => {
              queue.add(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <button type="button" onClick={() => picker.current?.click()} className="jk-btn-glass">
            <Plus className="w-4 h-4" aria-hidden="true" />Add more PDFs
          </button>
          {files.length > 1 && (
            <button type="button" onClick={() => { queue.clear(); requestAnimationFrame(() => root.current?.querySelector('button')?.focus()); }} className="jk-btn-glass">Remove all</button>
          )}
        </div>
      </section>
    </div>
  );
}
