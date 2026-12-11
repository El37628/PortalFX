import type { PlaybackResult } from './overlay';
import type { Viewport } from './policy';
import { deadline, Session } from './safety';

export interface Source {
  tabId: number;
  windowId: number;
  documentId: string;
  href: string;
  viewport: Viewport;
  epoch: number;
  target?: string;
  originUv?: [number, number];
  direction?: 1 | -1;
  routeChange?: boolean;
  queryTraversal?: true;
  hasRenderer?: boolean;
  leftClick?: { requestId: string; documentId: string; createdAt: number };
}
export interface Invocation {
  tabId: number;
  windowId: number;
  href: string;
  epoch: number;
  target?: string;
  originUv?: [number, number];
  direction?: 1 | -1;
  routeChange?: boolean;
  queryTraversal?: true;
  routeDocumentId?: string;
  hasRenderer?: boolean;
  leftClick?: { requestId: string; documentId: string; createdAt: number };
}
export interface CoordinatorPorts {
  prepare(invocation: Invocation): Promise<Source | undefined>;
  begin(source: Source, sessionId: string, expiresAt: number): Promise<boolean>;
  valid(source: Source, sessionId: string): Promise<boolean>;
  capture(source: Source, sessionId: string): Promise<string | undefined>;
  stopEffect(source: Source, sessionId: string): Promise<void>;
  play(
    source: Source,
    sessionId: string,
    pixels: string | undefined,
    outgoing: boolean,
    expiresAt: number,
    prepareExpiresAt: number,
  ): Promise<PlaybackResult>;
  cancel(source: Source, sessionId: string): Promise<void>;
  persistCommit(session: Session, source: Source, target: string): Promise<void>;
  navigate(source: Source, target: string): Promise<void>;
}
export interface RunResult {
  outcome: 'completed' | 'cancelled' | 'skipped' | 'failed' | 'navigation-requested';
  capture: 'none' | 'snapshot' | 'procedural';
  captureMs: number;
  decodeMs: number;
  compileMs: number;
  firstFrameMs: number;
  elapsedMs: number;
}

interface RunningSession {
  invocation: Invocation;
  source?: Source;
  session?: Session;
  invalidated: boolean;
  cancelAbort: AbortController;
  settled: Promise<void>;
  resolveSettled: () => void;
}

function raceCancel<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new Error('Cancelled'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new Error('Cancelled'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

export class Coordinator {
  private readonly running = new Map<number, RunningSession>();
  constructor(
    private readonly ports: CoordinatorPorts,
    private readonly now = performance.now.bind(performance),
  ) {}

  cancel(tabId?: number): void {
    for (const [id, run] of this.running) {
      if (tabId !== undefined && tabId !== id) continue;
      run.invalidated = true;
      run.cancelAbort.abort();
      run.session?.cancel();
      if (run.source && run.session)
        void this.ports.cancel(run.source, run.session.id).catch(() => undefined);
    }
  }
  cancelSession(tabId: number, documentId: string, sessionId: string): void {
    const run = this.running.get(tabId);
    if (run?.source?.documentId === documentId && run.session?.id === sessionId) this.cancel(tabId);
  }

  cancelNonRoute(tabId: number): void {
    const run = this.running.get(tabId);
    if (run && !run.invocation.routeChange) this.cancel(tabId);
  }

  async run(invocation: Invocation): Promise<RunResult> {
    const started = this.now();
    const result: RunResult = {
      outcome: 'skipped',
      capture: 'none',
      captureMs: 0,
      decodeMs: 0,
      compileMs: 0,
      firstFrameMs: 0,
      elapsedMs: 0,
    };
    const existing = this.running.get(invocation.tabId);
    if (existing) {
      if (existing.invalidated || existing.invocation.routeChange) {
        this.cancel(invocation.tabId);
        await Promise.race([
          existing.settled,
          new Promise<void>((resolve) => setTimeout(resolve, 120)),
        ]);
      }
      if (this.running.has(invocation.tabId)) return result;
    }
    let resolveSettled!: () => void;
    const settled = new Promise<void>((resolve) => {
      resolveSettled = resolve;
    });
    const run: RunningSession = {
      invocation,
      invalidated: false,
      cancelAbort: new AbortController(),
      settled,
      resolveSettled,
    };
    this.running.set(invocation.tabId, run);
    let pixels: string | undefined;
    const totalBudgetMs = invocation.leftClick
      ? Math.max(0, 780 - (Date.now() - invocation.leftClick.createdAt))
      : invocation.target
        ? 700
        : 1350;
    const remaining = () => totalBudgetMs - (this.now() - started);
    try {
      const source = await raceCancel(
        deadline(this.ports.prepare(invocation), 250),
        run.cancelAbort.signal,
      );
      if (!source || run.invalidated) return result;
      run.source = source;
      const session = new Session(crypto.randomUUID(), source.tabId, source.documentId);
      run.session = session;
      const expiresAt = Math.floor(Date.now() + Math.max(0, remaining()));
      const valid = async () =>
        !run.invalidated &&
        !session.cancelled &&
        remaining() > 0 &&
        (await raceCancel(
          deadline(this.ports.valid(source, session.id), Math.min(100, remaining())),
          run.cancelAbort.signal,
        )) &&
        !run.invalidated &&
        !session.cancelled;
      const navigate = async () => {
        if (!invocation.target) return;
        if (!(await valid())) {
          result.outcome = 'cancelled';
          return;
        }
        const committed = await session.commit(
          () =>
            deadline(
              this.ports.persistCommit(session, source, invocation.target!),
              Math.min(100, remaining()),
            ),
          async () => {
            if (!(await valid())) throw new Error('stale');
            await deadline(
              this.ports.navigate(source, invocation.target!),
              Math.max(1, remaining()),
            );
          },
        );
        result.outcome = committed ? 'navigation-requested' : 'cancelled';
      };
      if (
        !(await raceCancel(
          deadline(this.ports.begin(source, session.id, expiresAt), Math.min(100, remaining())),
          run.cancelAbort.signal,
        )) ||
        run.invalidated ||
        session.cancelled
      ) {
        result.outcome = 'cancelled';
        return result;
      }
      session.move('capturing');
      const captureStart = this.now();
      const captureBudget = Math.max(0, 250 - (this.now() - started));
      if (captureBudget > 0 && !invocation.routeChange) {
        try {
          pixels = await raceCancel(
            deadline(this.ports.capture(source, session.id), captureBudget),
            run.cancelAbort.signal,
          );
        } catch {
          if (run.invalidated) {
            result.outcome = 'cancelled';
            return result;
          }
          /* Screenshot unavailable: use a bounded procedural fallback. */
        }
      }
      result.captureMs = this.now() - captureStart;
      if (!(await valid())) {
        result.outcome = 'cancelled';
        return result;
      }
      result.capture = pixels ? 'snapshot' : 'procedural';
      session.move('preparing');
      try {
        session.move('outgoing');
        const reserveMs = invocation.target ? 80 : 20;
        const maxPlayMs = invocation.leftClick ? 560 : invocation.target ? 500 : 1260;
        const prepareLimitMs = invocation.routeChange ? 450 : 250;
        const playback = this.ports.play(
          source,
          session.id,
          pixels,
          Boolean(invocation.target),
          expiresAt,
          Math.floor(Date.now() + Math.max(0, Math.min(prepareLimitMs, remaining() - reserveMs))),
        );
        pixels = undefined;
        const played = await raceCancel(
          deadline(playback, Math.min(maxPlayMs, remaining() - reserveMs)),
          run.cancelAbort.signal,
        );
        result.decodeMs = played.decodeMs;
        result.compileMs = played.compileMs;
        result.firstFrameMs = played.firstFrameMs;
        if (played.outcome === 'cancelled' || run.invalidated) {
          session.cancel();
          result.outcome = 'cancelled';
          return result;
        }
        result.outcome = played.outcome;
      } catch {
        if (run.invalidated) {
          session.cancel();
          result.outcome = 'cancelled';
          return result;
        }
        result.outcome = 'failed';
        await deadline(this.ports.stopEffect(source, session.id), 50).catch(() => undefined);
      }
      // A failed effect may skip VFX; navigation still has a single commit owner.
      if (remaining() > 0 && !run.invalidated) await navigate();
    } catch {
      result.outcome = run.invalidated ? 'cancelled' : 'failed';
    } finally {
      // Drop the captured reference even when preparation or messaging failed.
      // eslint-disable-next-line no-useless-assignment
      pixels = undefined;
      if (run.source && run.session)
        await deadline(this.ports.cancel(run.source, run.session.id), 50).catch(() => undefined);
      if (this.running.get(invocation.tabId) === run) this.running.delete(invocation.tabId);
      run.resolveSettled();
      result.elapsedMs = this.now() - started;
    }
    return result;
  }
}
