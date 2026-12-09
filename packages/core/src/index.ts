export type ErrorCode =
  | 'unsupported'
  | 'permission-denied'
  | 'stale-session'
  | 'timeout'
  | 'cancelled'
  | 'invalid-data'
  | 'render-failed';
export class PortalFxError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
    this.name = 'PortalFxError';
  }
}

/** Deterministic Mulberry32 stream; independent of browser, wall time and UI. */
export function seededRandom(seed: number): () => number {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff)
    throw new PortalFxError('invalid-data');
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

export interface Disposable {
  dispose(): void;
}
export interface FrameInfo {
  elapsedMs: number;
  deltaMs: number;
  progress: number;
}
export interface RendererPort extends Disposable {
  render(): void;
  resize(width: number, height: number, dpr: number): void;
}
export interface AudioPort extends Disposable {
  advance(elapsedMs: number, playing: boolean): void;
  stop(): void;
}
export interface PhysicsPort extends Disposable {
  step(deltaMs: number): void;
}
export interface EffectHandle {
  finished: Promise<'completed' | 'cancelled' | 'failed'>;
  cancel(reason: string): void;
}
export * from './resources';
export * from './time';
export * from './quality';
export * from './runtime';
export * from './frame-samples';
export type {
  StageContext as EffectContext,
  RuntimeEffect as EffectInstance,
  RuntimeDefinition as EffectDefinition,
} from './runtime';
