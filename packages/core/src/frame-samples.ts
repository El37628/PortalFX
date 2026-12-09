/** Fixed-capacity observations; one sort per changed snapshot, never array shifts. */
export class FrameSamples {
  private readonly values: Float64Array;
  private count = 0;
  private cursor = 0;
  private cached: Readonly<{ p50: number; p95: number }> | undefined;
  constructor(capacity = 240) {
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 4096)
      throw new RangeError('Invalid frame sample capacity');
    this.values = new Float64Array(capacity);
  }
  add(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    this.values[this.cursor] = value;
    this.cursor = (this.cursor + 1) % this.values.length;
    this.count = Math.min(this.count + 1, this.values.length);
    this.cached = undefined;
  }
  summary(): Readonly<{ p50: number; p95: number }> {
    if (!this.cached) {
      const sorted = this.values.slice(0, this.count).sort();
      this.cached = {
        p50: this.count ? sorted[Math.ceil(this.count * 0.5) - 1]! : 0,
        p95: this.count ? sorted[Math.ceil(this.count * 0.95) - 1]! : 0,
      };
    }
    return this.cached;
  }
}
