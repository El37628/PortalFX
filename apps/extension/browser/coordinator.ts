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
  routeChange?: boolean;
  hasRenderer?: boolean;
  leftClick?: { requestId: string; documentId: string; createdAt: number };
}
export interface Invocation {
  tabId: number;
  windowId: number;
  href: string;
  epoch: number;
  target?: string;
  routeChange?: boolean;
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

export class Coordinator {
  private readonly running = new Map<
    number,
    { source?: Source; session?: Session; invalidated: boolean }
  >();
  constructor(
    private readonly ports: CoordinatorPorts,
    private readonly now = performance.now.bind(performance),
  ) {}

  cancel(tabId?: number): void {
    for (const [id, run] of this.running) {
      if (tabId !== undefined && tabId !== id) continue;
      run.invalidated = true;
      run.session?.cancel();
      if (run.source && run.session)
        void this.ports.cancel(run.source, run.session.id).catch(() => undefined);
    }
  }
  cancelSession(tabId: number, documentId: string, sessionId: string): void {
    const run = this.running.get(tabId);
    if (run?.source?.documentId === documentId && run.session?.id === sessionId) this.cancel(tabId);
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
    if (this.running.has(invocation.tabId)) return result;
    const run: { source?: Source; session?: Session; invalidated: boolean } = {
      invalidated: false,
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
      const source = await deadline(this.ports.prepare(invocation), 250);
      if (!source || run.invalidated) return result;
      run.source = source;
      const session = new Session(crypto.randomUUID(), source.tabId, source.documentId);
      run.session = session;
      const expiresAt = Math.floor(Date.now() + Math.max(0, remaining()));
      const valid = async () =>
        !run.invalidated &&
        !session.cancelled &&
        remaining() > 0 &&
        (await deadline(this.ports.valid(source, session.id), Math.min(100, remaining()))) &&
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
        !(await deadline(
          this.ports.begin(source, session.id, expiresAt),
          Math.min(100, remaining()),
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
          pixels = await deadline(this.ports.capture(source, session.id), captureBudget);
        } catch {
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
        const maxPlayMs = invocation.leftClick ? 560 : invocation.target ? 500 : 1150;
        const playback = this.ports.play(
          source,
          session.id,
          pixels,
          Boolean(invocation.target),
          expiresAt,
          Math.floor(Date.now() + Math.max(0, Math.min(250, remaining() - reserveMs))),
        );
        pixels = undefined;
        const played = await deadline(playback, Math.min(maxPlayMs, remaining() - reserveMs));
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
        result.outcome = 'failed';
        await deadline(this.ports.stopEffect(source, session.id), 50).catch(() => undefined);
      }
      // A failed effect may skip VFX; navigation still has a single commit owner.
      if (remaining() > 0) await navigate();
    } catch {
      result.outcome = 'failed';
    } finally {
      // Drop the captured reference even when preparation or messaging failed.
      // eslint-disable-next-line no-useless-assignment
      pixels = undefined;
      if (run.source && run.session)
        await deadline(this.ports.cancel(run.source, run.session.id), 50).catch(() => undefined);
      this.running.delete(invocation.tabId);
      result.elapsedMs = this.now() - started;
    }
    return result;
  }
}
