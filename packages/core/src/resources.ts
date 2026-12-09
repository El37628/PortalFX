import type { Disposable } from './index';

export interface ResourceStats {
  live: number;
  bytes: number;
  peakBytes: number;
  created: number;
  disposed: number;
  errors: number;
}

/** Exclusive ownership; LIFO cleanup, including resources acquired after cancellation. */
export class ResourceScope implements Disposable {
  private readonly entries = new Map<Disposable, number>();
  private readonly seen = new WeakSet<Disposable>();
  private closed = false;
  private readonly counters: ResourceStats = {
    live: 0,
    bytes: 0,
    peakBytes: 0,
    created: 0,
    disposed: 0,
    errors: 0,
  };
  private budget: number;
  constructor(limitBytes = 128 * 1024 * 1024) {
    if (!Number.isFinite(limitBytes) || limitBytes <= 0)
      throw new RangeError('Invalid resource budget');
    this.budget = limitBytes;
  }
  get limitBytes(): number {
    return this.budget;
  }
  /** A renderer may tighten its owner's budget, never raise an existing ceiling. */
  constrain(limitBytes: number): void {
    if (!Number.isFinite(limitBytes) || limitBytes <= 0)
      throw new RangeError('Invalid resource budget');
    const next = Math.min(this.budget, limitBytes);
    if (next < this.counters.bytes) throw new RangeError('Resource budget exceeded');
    this.budget = next;
  }
  own<T extends Disposable>(resource: T, bytes = 0): T {
    if (this.seen.has(resource)) return resource;
    if (!Number.isFinite(bytes) || bytes < 0) throw new RangeError('Invalid resource estimate');
    this.counters.created++;
    this.seen.add(resource);
    if (this.closed || this.counters.bytes + bytes > this.limitBytes) {
      this.destroy(resource);
      if (!this.closed) throw new RangeError('Resource budget exceeded');
      return resource;
    }
    this.entries.set(resource, bytes);
    this.counters.bytes += bytes;
    this.counters.live++;
    this.counters.peakBytes = Math.max(this.counters.peakBytes, this.counters.bytes);
    return resource;
  }
  estimate(resource: Disposable, bytes: number): void {
    const previous = this.entries.get(resource);
    if (previous === undefined || this.closed) return;
    if (
      !Number.isFinite(bytes) ||
      bytes < 0 ||
      this.counters.bytes - previous + bytes > this.limitBytes
    )
      throw new RangeError('Resource budget exceeded');
    this.counters.bytes += bytes - previous;
    this.entries.set(resource, bytes);
    this.counters.peakBytes = Math.max(this.counters.peakBytes, this.counters.bytes);
  }
  release(resource: Disposable): void {
    const bytes = this.entries.get(resource);
    if (bytes === undefined) return;
    this.entries.delete(resource);
    this.counters.bytes -= bytes;
    this.counters.live--;
    this.destroy(resource);
  }
  private destroy(resource: Disposable): void {
    try {
      resource.dispose();
    } catch {
      this.counters.errors++;
    } finally {
      this.counters.disposed++;
    }
  }
  stats(): Readonly<ResourceStats> {
    return { ...this.counters };
  }
  get disposed(): boolean {
    return this.closed;
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    for (const resource of [...this.entries.keys()].reverse()) this.release(resource);
  }
}
