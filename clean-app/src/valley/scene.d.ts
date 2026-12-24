export interface Valley {
  draw(): void;
  start(): void;
  stop(): void;
  resize(): void;
  remake(): void;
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
