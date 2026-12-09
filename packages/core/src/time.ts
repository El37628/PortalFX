import type { FrameInfo } from './index';

export const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
export const smoothstep = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
export const envelope = (progress: number): number => Math.sin(Math.PI * clamp01(progress)) ** 2;
export function frameAt(elapsedMs: number, durationMs: number, deltaMs = 0): FrameInfo {
  if (
    !Number.isFinite(elapsedMs) ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0 ||
    !Number.isFinite(deltaMs)
  )
    throw new RangeError('Invalid timeline');
  const elapsed = Math.min(durationMs, Math.max(0, elapsedMs));
  return {
    elapsedMs: elapsed,
    deltaMs: Math.min(50, Math.max(0, deltaMs)),
    progress: elapsed / durationMs,
  };
}

/** A manually driven monotonic clock. Pause/resume never integrates paused time. */
export class PlaybackClock {
  private previous: number | undefined;
  private elapsed = 0;
  constructor(readonly durationMs: number) {
    frameAt(0, durationMs);
  }
  resetTimestamp(): void {
    this.previous = undefined;
  }
  seek(elapsedMs: number): FrameInfo {
    const frame = frameAt(elapsedMs, this.durationMs);
    this.elapsed = frame.elapsedMs;
    this.resetTimestamp();
    return frame;
  }
  tick(timestamp: number): FrameInfo {
    if (!Number.isFinite(timestamp)) throw new RangeError('Invalid clock');
    const delta =
      this.previous === undefined ? 0 : Math.min(50, Math.max(0, timestamp - this.previous));
    this.previous = this.previous === undefined ? timestamp : Math.max(timestamp, this.previous);
    this.elapsed = Math.min(this.durationMs, this.elapsed + delta);
    return frameAt(this.elapsed, this.durationMs, delta);
  }
}

/** Optional fixed-step adapter for future stateful simulation; never unbounded catch-up. */
export class FixedStepper {
  private remainder = 0;
  constructor(
    readonly stepMs = 1000 / 60,
    readonly maxSteps = 4,
  ) {
    if (
      !Number.isFinite(stepMs) ||
      stepMs <= 0 ||
      !Number.isInteger(maxSteps) ||
      maxSteps < 1 ||
      maxSteps > 16
    )
      throw new RangeError('Invalid fixed step');
  }
  reset(): void {
    this.remainder = 0;
  }
  advance(deltaMs: number, step: (seconds: number) => void): number {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) throw new RangeError('Invalid delta');
    this.remainder = Math.min(this.remainder + deltaMs, this.stepMs * this.maxSteps);
    let count = 0;
    while (this.remainder + 1e-8 >= this.stepMs && count < this.maxSteps) {
      step(this.stepMs / 1000);
      this.remainder -= this.stepMs;
      count++;
    }
    return count;
  }
}

export function percentile(values: readonly number[], quantile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(clamp01(quantile) * sorted.length) - 1)]!;
}

export interface Motion {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  spin: number;
}
export function ballistic(
  motion: Motion,
  elapsedSeconds: number,
): { x: number; y: number; angle: number } {
  if (
    !Object.values(motion).every(Number.isFinite) ||
    !Number.isFinite(elapsedSeconds) ||
    elapsedSeconds < 0
  )
    throw new RangeError('Invalid analytic motion');
  return {
    x: motion.x + motion.vx * elapsedSeconds,
    y: motion.y + motion.vy * elapsedSeconds - 0.5 * motion.gravity * elapsedSeconds ** 2,
    angle: motion.spin * elapsedSeconds,
  };
}
