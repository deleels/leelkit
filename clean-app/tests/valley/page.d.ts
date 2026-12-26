type Place = [number, number, number];
interface Spring { x: number; v: number; to: number }
interface Attribute { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number; getW(i: number): number }
interface Vector { x: number; y: number; z: number; set(x: number, y: number, z: number): Vector; clone(): Vector; setFromMatrixPosition(matrix: unknown): Vector; applyMatrix4(matrix: unknown): Vector }
interface Mesh {
  name: string;
  visible: boolean;
  renderOrder: number;
  geometry: { instanceCount: number; index: { count: number }; attributes: Record<string, Attribute> };
}
interface Joint {
  g: { position: Vector; quaternion: { y: number }; matrix: unknown; matrixWorld: { elements: number[] } };
  rest: { o: Place };
}
interface Thing {
  id: number;
  name: string;
  foot: Place;
  tall: number;
  cloth: boolean;
  stiff: number;
  give: number;
  turns: number;
  speed: number;
  x: Spring;
  z: Spring;
  twist: Spring;
  long: Spring;
}
interface Hand { one: Thing | null; x: number; y: number; z: number; slot: Record<'deep' | 'x' | 'y' | 'z', Spring> }
interface Point { x: number; y: number; z: number }
interface Lap { lies: number[][] }

interface ValleyInTests {
  draw(): void;
  stop(): void;
  prepareVisit(): void;
  startVisit(): void;
  hold(on: boolean): void;
  clock(): number;
  sharpness(ratio: number): void;
  arriving(): boolean;
  eating(): boolean;
  at(x: number, y: number): string;
  piece(x: number, y: number): string | undefined;
  heightAt(x: number, z: number): number;
  isWater(x: number, z: number): boolean;
  lies(): { zoom: number; x: number; y: number; moving: boolean; glass: number[] };
  neck(): { shown: boolean; eats: boolean; tightest: number; roll: number; long: number; cloth: number };
  eye: Point;
  view: { mid: number; side: number; top: number; bottom: number };
  spin: { speed: number };
  meal: { next: number };
  heading: Spring & { next: number };
  played: { flap: number };
  pulled: { x: Spring; look: Spring; out: boolean };
  visit: { on: boolean; wet: number; from: number };
  clouds: { g: { position: Vector }; distance: number }[];
  joints: Record<'head' | 'egret', Joint>;
  herd: { meshes: Mesh[] };
  renderer: {
    setClearColor(colour: number, alpha: number): void;
    backend: { isWebGLBackend?: boolean; device: { queue: { writeBuffer(buffer: unknown, at: number, data: ArrayBufferView, from?: number, size?: number): void } } };
  };
  jelly: {
    things: { get(name: string): Thing; keys(): Iterable<string>; values(): Iterable<Thing> };
    held(): Hand | null;
    press(one: Thing | null, point: Point, normal: Point, distance: number): void;
    drag(x: number, y: number): void;
    release(): void;
    rideOf(x: number, y: number, z: number): Place;
  };
  stills: {
    page: object;
    cards: { children: Mesh[] };
    grass: { value: number };
    live: { mesh: Mesh };
    gauge(id: number): void;
    slobber(): { mesh: Mesh; lick(lap: Lap): void };
    balls: {
      lava: unknown[];
      heat(): number;
      since(): number;
      lies(): [number, number];
      burning(): { gone: number };
      erupt(): void;
      work(power: number): void;
      hitHouse(): void;
      settleHouse(one: null): void;
    };
  };
}

interface Window {
  __valley: ValleyInTests;
  studio: { leaves(layout: string): { foot: number; tip: number }[] };
  go(frames: number, long?: number): void;
  still(frames: number): void;
  pass(seconds: number): void;
  tilt(side: number, up: number, frames?: number): { gaps: number; x: number; y: number };
  turn(side: number): number;
  clicks: number;
  spot(thing: Thing): { x: number; y: number; high: number };
  pen?: CanvasRenderingContext2D;
  devices: { asked: number; made: number; off: number };
  building: boolean;
  allowed: boolean;
  asked: number;
  ears: number;
  changes: number;
  sizes: Record<string, number>;
  steps: number[][];
  tips: number[][];
  gaps: number[];
}
