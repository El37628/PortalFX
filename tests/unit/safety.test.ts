import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CaptureGate,
  deadline,
  Session,
  type CaptureLease,
} from '../../apps/extension/browser/safety';

afterEach(() => vi.useRealTimers());
describe('extension-wide persisted capture budget', () => {
  const setup = () => {
    let lease: CaptureLease | undefined;
    let now = 10_000;
    const store = {
      read: async () => lease,
      write: async (next: CaptureLease) => {
        lease = next;
      },
    };
    return {
      store,
      gate: new CaptureGate(store, () => now),
      advance: (ms: number) => {
        now += ms;
      },
      current: () => lease,
    };
  };
  it('throttles bursts across a service-worker restart and never persists pixels', async () => {
    const state = setup();
    const capture = vi.fn(async () => 'transient pixels');
    expect(await state.gate.capture(capture)).toBe('transient pixels');
    const restarted = new CaptureGate(state.store, () => 10_100);
    expect(await restarted.capture(capture)).toBeUndefined();
    expect(capture).toHaveBeenCalledTimes(1);
    expect(state.current()).toEqual({ lastAt: 10_000, until: 0 });
    state.advance(600);
    expect(await state.gate.capture(capture)).toBe('transient pixels');
  });
  it('serializes concurrent tabs, releases after rejection, and skips stale leases', async () => {
    const state = setup();
    let finish: (() => void) | undefined;
    const first = state.gate.capture(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    expect(await state.gate.capture(async () => 'second tab')).toBeUndefined();
    await vi.waitFor(() => expect(finish).toBeDefined());
    expect(state.current()?.until).toBe(15_000);
    const restart = new CaptureGate(state.store, () => 11_000);
    expect(await restart.capture(async () => 'wrong capture')).toBeUndefined();
    finish!();
    await first;
    state.advance(600);
    await expect(
      state.gate.capture(async () => {
        throw new Error('permission denied');
      }),
    ).rejects.toThrow('permission denied');
    expect(state.current()?.until).toBe(0);
  });
  it('does not overlap captures after a consumer timeout', async () => {
    vi.useFakeTimers();
    const state = setup();
    let finish: ((result: string) => void) | undefined;
    const operation = state.gate.capture(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const timed = deadline(operation, 250);
    const assertion = expect(timed).rejects.toThrow('deadline');
    await vi.advanceTimersByTimeAsync(251);
    await assertion;
    state.advance(700);
    expect(await state.gate.capture(async () => 'overlap')).toBeUndefined();
    finish!('late image discarded');
    await operation;
    expect(state.current()?.until).toBe(0);
  });
});

describe('exactly one commit attempt', () => {
  const outgoing = () => {
    const session = new Session(crypto.randomUUID(), 1, 'document');
    session.move('capturing');
    session.move('preparing');
    session.move('outgoing');
    return session;
  };
  it('sets its guard before awaiting storage', async () => {
    const session = outgoing();
    const persist = vi.fn(async () => undefined),
      navigate = vi.fn(async () => undefined);
    expect(
      await Promise.all([session.commit(persist, navigate), session.commit(persist, navigate)]),
    ).toEqual([true, false]);
    expect(navigate).toHaveBeenCalledOnce();
  });
  it('does not navigate after cancellation during marker persistence', async () => {
    const session = outgoing();
    const navigate = vi.fn(async () => undefined);
    expect(
      await session.commit(async () => {
        session.cancel();
      }, navigate),
    ).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
  it('never retries ambiguous storage or navigation errors', async () => {
    for (const phase of ['storage', 'navigation']) {
      const session = outgoing();
      const persist = vi.fn(async () => {
        if (phase === 'storage') throw new Error('worker stopped');
      });
      const navigate = vi.fn(async () => {
        throw new Error('ambiguous commit');
      });
      await expect(session.commit(persist, navigate)).rejects.toThrow();
      expect(await session.commit(persist, navigate)).toBe(false);
      expect(navigate.mock.calls.length).toBe(phase === 'storage' ? 0 : 1);
    }
  });
  it('refuses out-of-order transitions and commits before outgoing', async () => {
    const session = new Session(crypto.randomUUID(), 1, 'document');
    expect(() => session.move('outgoing')).toThrow('Invalid session transition');
    const navigate = vi.fn(async () => undefined);
    expect(await session.commit(async () => undefined, navigate)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    session.move('capturing');
    session.cancel();
    expect(() => session.move('preparing')).toThrow();
  });
});
