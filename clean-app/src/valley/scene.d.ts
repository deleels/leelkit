export interface Valley {
  draw(): void;
  start(): void;
  stop(): void;
  resize(): void;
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
  covered: () => { top: number; bottom: number };
  onSlow: () => void;
  onVisit?: (here: boolean) => void;
  signal: AbortSignal;
}): Promise<Valley>;
