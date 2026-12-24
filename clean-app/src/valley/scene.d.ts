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
  url: string;
  tall: boolean;
  covered: () => { top: number; bottom: number };
  onSlow: () => void;
  signal: AbortSignal;
}): Promise<Valley>;
