export async function deadline<T>(operation: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('deadline')), Math.max(0, ms));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export interface CaptureLease {
  lastAt: number;
  until: number;
}
export interface LeaseStore {
  read(): Promise<CaptureLease | undefined>;
  write(lease: CaptureLease): Promise<void>;
}

/** One extension-wide lease. Persist before capturing so a worker restart fails closed. */
export class CaptureGate {
  private busy = false;
  constructor(
    private readonly store: LeaseStore,
    private readonly now = Date.now,
  ) {}

  async capture<T>(operation: () => Promise<T>): Promise<T | undefined> {
    if (this.busy) return;
    this.busy = true;
    try {
      const previous = await this.store.read();
      const at = this.now();
      if (previous && (at - previous.lastAt < 600 || previous.until > at)) return;
      await this.store.write({ lastAt: at, until: at + 5000 });
      try {
        return await operation();
      } finally {
        await this.store.write({ lastAt: at, until: 0 });
      }
    } finally {
      this.busy = false;
    }
  }
}

export type Phase =
  | 'validating'
  | 'capturing'
  | 'preparing'
  | 'outgoing'
  | 'committing'
  | 'completed'
  | 'cancelled'
  | 'failed';
export class Session {
  phase: Phase = 'validating';
  cancelled = false;
  committed = false;
  constructor(
    readonly id: string,
    readonly tabId: number,
    readonly documentId: string,
  ) {}
  move(next: 'capturing' | 'preparing' | 'outgoing'): void {
    const previous = { capturing: 'validating', preparing: 'capturing', outgoing: 'preparing' }[
      next
    ];
    if (this.cancelled || this.phase !== previous) throw new Error('Invalid session transition');
    this.phase = next;
  }
  cancel(): void {
    this.cancelled = true;
    if (!this.committed) this.phase = 'cancelled';
  }
  async commit(persist: () => Promise<void>, navigate: () => Promise<void>): Promise<boolean> {
    if (this.cancelled || this.committed || this.phase !== 'outgoing') return false;
    this.committed = true; // Synchronous compare-and-set before any await.
    this.phase = 'committing';
    await persist(); // No retry if this or navigation fails, including after restart.
    if (this.cancelled) return false;
    await navigate();
    this.phase = 'completed';
    return true;
  }
}
