export interface Valley {
  draw(): void;
  start(): void;
  stop(): void;
  resize(shift?: [number, number]): void;
  remake(): void;
  hold(on: boolean): void;
  settled(): Promise<void>;
  arrive(from: { angle: number; speed: number; top: number; whole: number; follow(degrees: number): void }): void;
  explore(on: boolean): void;
  destroy(): void;
}

export function createValley(options: {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  card: Promise<unknown>;
  stitches: Promise<unknown>;
  pictures: Promise<Record<string, ImageBitmap>>;
  tall: boolean;
  aimAt: (box: DOMRect) => { left: number; top: number; width: number; height: number; over: { top: number; bottom: number }; cut: number; glides: boolean; whole: boolean };
  onMove?: (now: { cut: number; aside: number; high: number; moving: boolean }) => void;
  onSlow: () => void;
  onVisit?: (here: boolean) => void;
  signal: AbortSignal;
}): Promise<Valley>;
