import { failureReason, type FailureReason } from '../../engines/pdf-compress/failure';
import type { EngineStage } from '../../engines/pdf-compress/engine';
import type { CompressPdfResult, CompressPreset } from '../../engines/pdf-inspect-crypto';

export interface CompressSettings {
  preset: CompressPreset;
  dpi?: number;
  jpegQuality?: number;
  removeHiddenNote: boolean;
}

export interface Step { stage?: EngineStage; done: number; total: number }

export interface FinishedFile extends Pick<CompressPdfResult, 'imagesFound' | 'imagesRecompressed' | 'imagesAtTarget' | 'hadHiddenNote'> {
  blob: Blob;
  name: string;
  keptOriginal: boolean;
}

export interface QueuedFile {
  id: number;
  file: File;
  cover?: string | null;
  state: 'waiting' | 'working' | 'done' | 'failed';
  settings?: CompressSettings;
  step?: Step;
  result?: FinishedFile;
  reason?: FailureReason | 'not-pdf' | 'too-big';
  cannotOpen?: boolean;
}

export interface QueueWork {
  cover: (bytes: Uint8Array) => Promise<string>;
  compress: (bytes: Uint8Array, settings: CompressSettings, run: { signal: AbortSignal; onProgress: (step: Step) => void }) => Promise<CompressPdfResult>;
}

export interface QueueView { files: readonly QueuedFile[]; running: boolean }

const sameSettings = (a?: CompressSettings, b?: CompressSettings) => JSON.stringify(a) === JSON.stringify(b);

const waitingAgain = ({ id, file, cover }: QueuedFile): QueuedFile => ({ id, file, cover, state: 'waiting' });

export const needsWork = (item: QueuedFile, settings: CompressSettings) =>
  item.state === 'waiting' || (item.state !== 'working' && !item.cannotOpen && !sameSettings(item.settings, settings));

export const withoutOldResult = (item: QueuedFile, settings: CompressSettings): QueuedFile =>
  item.state !== 'waiting' && needsWork(item, settings) ? waitingAgain(item) : item;

export const compressedName = (name: string) => `${name.replace(/\.pdf$/i, '') || 'document'}-compressed.pdf`;

async function isPdf(file: File): Promise<boolean> {
  const start = await file.slice(0, 1024).text().catch(() => '%PDF-');
  return start.includes('%PDF-');
}

export class CompressQueue {
  private view: QueueView = { files: [], running: false };
  private listeners = new Set<() => void>();
  private settings?: CompressSettings;
  private current?: { id: number; stop: AbortController };
  private busy = false;
  private nextId = 1;

  constructor(private work: QueueWork) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  snapshot = () => this.view;

  add(files: readonly File[]): void {
    const added = files.map((file): QueuedFile => ({ id: this.nextId++, file, state: 'waiting' }));
    this.show({ files: [...this.view.files, ...added] });
    void this.workThrough();
  }

  remove(id: number): void {
    this.show({ files: this.view.files.filter((item) => item.id !== id) });
    if (this.current?.id === id) this.current.stop.abort();
  }

  clear(): void {
    this.show({ files: [], running: false });
    this.current?.stop.abort();
  }

  start(settings: CompressSettings): void {
    this.settings = settings;
    this.show({
      running: true,
      files: this.view.files.map((item) => (needsWork(item, settings) ? waitingAgain(item) : item))
    });
    void this.workThrough();
  }

  cancel(): void {
    this.show({ running: false, files: this.view.files.map((item) => (item.state === 'working' ? waitingAgain(item) : item)) });
    this.current?.stop.abort();
  }

  private show(change: Partial<QueueView>): void {
    this.view = { ...this.view, ...change };
    for (const listener of this.listeners) listener();
  }

  private change(id: number, change: Partial<QueuedFile>): void {
    this.show({ files: this.view.files.map((item) => (item.id === id ? { ...item, ...change } : item)) });
  }

  private async workThrough(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    for (;;) {
      const waiting = this.view.running ? this.view.files.find(({ state }) => state === 'waiting') : undefined;
      if (this.view.running && !waiting) this.show({ running: false });
      const next = waiting ?? this.view.files.find(({ cover }) => cover === undefined);
      if (!next) break;
      const stop = new AbortController();
      this.current = { id: next.id, stop };
      if (waiting) await this.compress(next, this.settings!, stop.signal);
      else await this.makeCover(next, await next.file.arrayBuffer().then((data) => new Uint8Array(data), () => null));
      this.current = undefined;
    }
    this.busy = false;
  }

  private async makeCover({ id, file }: QueuedFile, bytes: Uint8Array | null): Promise<boolean> {
    try {
      this.change(id, { cover: bytes && (await this.work.cover(bytes)) });
    } catch (error) {
      const failed = failureReason(error);
      const reason = failed === 'restricted' ? 'locked' : failed;
      const cannotOpen = reason === 'locked' || reason === 'damaged';
      this.change(id, { cover: null, ...(cannotOpen && { state: 'failed', step: undefined, cannotOpen, reason: await this.exactReason(reason, file) }) });
      return !cannotOpen;
    }
    return true;
  }

  private async exactReason(reason: FailureReason, file: File): Promise<QueuedFile['reason']> {
    if (reason === 'unreadable') return file.slice(0, 1).text().then(() => 'too-big', () => reason);
    return (await isPdf(file)) ? reason : 'not-pdf';
  }

  private async compress(item: QueuedFile, settings: CompressSettings, signal: AbortSignal): Promise<void> {
    const { id, file } = item;
    const set = (change: Partial<QueuedFile>) => { if (!signal.aborted) this.change(id, change); };
    set({ state: 'working', settings });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (item.cover === undefined && !(await this.makeCover(item, bytes))) return;
      signal.throwIfAborted();
      const out = await this.work.compress(bytes, settings, { signal, onProgress: (step) => set({ step }) });
      const keptOriginal = Boolean(out.keptOriginal);
      set({
        state: 'done',
        step: undefined,
        result: {
          blob: keptOriginal ? file : new Blob([out.bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
          name: keptOriginal ? file.name : compressedName(file.name),
          keptOriginal,
          hadHiddenNote: out.hadHiddenNote,
          imagesFound: out.imagesFound,
          imagesRecompressed: out.imagesRecompressed,
          imagesAtTarget: out.imagesAtTarget
        }
      });
    } catch (error) {
      if (signal.aborted) return;
      set({ state: 'failed', step: undefined, reason: await this.exactReason(failureReason(error), file) });
    }
  }
}
