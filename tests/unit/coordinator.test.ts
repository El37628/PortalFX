import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Coordinator,
  type CoordinatorPorts,
  type Invocation,
  type Source,
} from '../../apps/extension/browser/coordinator';

const source: Source = {
  tabId: 1,
  windowId: 2,
  href: 'https://fixture.test/',
  documentId: 'source-document',
  epoch: 0,
  viewport: {
    width: 1200,
    height: 800,
    dpr: 1,
    scrollX: 0,
    scrollY: 0,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  },
};
const invocation: Invocation = { ...source, target: 'https://other.test/' };
function setup() {
  const ports = {
    prepare: vi.fn(async () => source),
    begin: vi.fn<CoordinatorPorts['begin']>(async () => true),
    valid: vi.fn(async () => true),
    capture: vi.fn(async (): Promise<string | undefined> => 'private image'),
    play: vi.fn<CoordinatorPorts['play']>(async () => ({
      outcome: 'completed' as 'completed' | 'cancelled' | 'failed',
      decodeMs: 2,
      compileMs: 1,
      firstFrameMs: 4,
    })),
    cancel: vi.fn(async () => undefined),
    stopEffect: vi.fn(async () => undefined),
    persistCommit: vi.fn(async () => undefined),
    navigate: vi.fn(async () => undefined),
  } satisfies CoordinatorPorts;
  return { ports, coordinator: new Coordinator(ports) };
}
afterEach(() => vi.useRealTimers());
describe('explicit browser sessions (mocked ports, not Chrome feasibility)', () => {
  it('captures before mounting, commits once, then cleans up without leaking pixels into diagnostics', async () => {
    const { ports, coordinator } = setup();
    const result = await coordinator.run(invocation);
    expect(result.outcome).toBe('navigation-requested');
    expect(ports.capture.mock.invocationCallOrder[0]).toBeLessThan(
      ports.play.mock.invocationCallOrder[0]!,
    );
    expect(ports.navigate).toHaveBeenCalledOnce();
    expect(ports.cancel).toHaveBeenCalledOnce();
    expect(JSON.stringify(result)).not.toContain('private image');
  });
  it.each(['denied', 'rate-limited'])('uses procedural fallback on %s capture', async (reason) => {
    const { ports, coordinator } = setup();
    ports.capture.mockImplementation(async () => {
      if (reason === 'denied') throw new Error(reason);
      return undefined;
    });
    expect((await coordinator.run(invocation)).capture).toBe('procedural');
    expect(ports.play).toHaveBeenCalledWith(
      source,
      expect.any(String),
      undefined,
      true,
      expect.any(Number),
      expect.any(Number),
    );
    expect(ports.navigate).toHaveBeenCalledOnce();
  });
  it('automatic links capture snapshot when allowed and fall back to procedural cleanly', async () => {
    const { ports, coordinator } = setup();
    const automatic = {
      ...invocation,
      leftClick: {
        requestId: crypto.randomUUID(),
        documentId: source.documentId,
        createdAt: Date.now(),
      },
    };
    ports.prepare.mockResolvedValue({ ...source, ...automatic });
    const snapshotResult = await coordinator.run(automatic);
    expect(snapshotResult.capture).toBe('snapshot');
    expect(ports.capture).toHaveBeenCalledOnce();
    expect(ports.play.mock.calls[0]?.[2]).toBe('private image');
    expect(JSON.stringify(snapshotResult)).not.toContain('private image');
    expect(ports.navigate).toHaveBeenCalledOnce();

    ports.capture.mockResolvedValueOnce(undefined);
    const proceduralResult = await coordinator.run(automatic);
    expect(proceduralResult.capture).toBe('procedural');
    expect(ports.play.mock.calls[1]?.[2]).toBeUndefined();
    expect(ports.navigate).toHaveBeenCalledTimes(2);
  });
  it('never navigates for in-place play', async () => {
    const { ports, coordinator } = setup();
    const inPlace = { ...invocation };
    delete inPlace.target;
    await coordinator.run(inPlace);
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it('route-change arrival transitions skip screenshot capture and never navigate', async () => {
    const { ports, coordinator } = setup();
    const route = { ...invocation, routeChange: true };
    delete route.target;
    const result = await coordinator.run(route);
    expect(result.capture).toBe('procedural');
    expect(ports.capture).not.toHaveBeenCalled();
    expect(ports.play.mock.calls[0]?.[2]).toBeUndefined();
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it.each(['switch', 'navigation', 'permission-revocation', 'resize'])(
    'discards capture on %s identity invalidation',
    async () => {
      const { ports, coordinator } = setup();
      ports.valid.mockResolvedValue(false);
      expect((await coordinator.run(invocation)).outcome).toBe('cancelled');
      expect(ports.play).not.toHaveBeenCalled();
      expect(ports.navigate).not.toHaveBeenCalled();
    },
  );
  it('cancels on Escape without committing a link', async () => {
    const { ports, coordinator } = setup();
    ports.play.mockResolvedValue({
      outcome: 'cancelled',
      decodeMs: 0,
      compileMs: 0,
      firstFrameMs: 0,
    });
    expect((await coordinator.run(invocation)).outcome).toBe('cancelled');
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it('navigates once after renderer failure', async () => {
    const { ports, coordinator } = setup();
    ports.play.mockRejectedValue(new Error('WebGL context lost'));
    expect((await coordinator.run(invocation)).outcome).toBe('navigation-requested');
    expect(ports.navigate).toHaveBeenCalledOnce();
  });
  it('cancels even if source preparation resolves after tab activation', async () => {
    const { ports, coordinator } = setup();
    ports.prepare.mockImplementation(async () => {
      coordinator.cancel();
      return source;
    });
    await coordinator.run(invocation);
    expect(ports.capture).not.toHaveBeenCalled();
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it('does not recreate/retry sessions after worker restart', async () => {
    const { ports } = setup();
    const restarted = new Coordinator(ports);
    restarted.cancel();
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it('settles a stuck effect within the navigation budget and cleans it up', async () => {
    vi.useFakeTimers();
    const { ports, coordinator } = setup();
    ports.play.mockImplementation(() => new Promise(() => undefined));
    const pending = coordinator.run(invocation);
    await vi.advanceTimersByTimeAsync(600);
    expect((await pending).outcome).toBe('navigation-requested');
    expect(ports.cancel).toHaveBeenCalled();
    expect(ports.navigate).toHaveBeenCalledOnce();
  });
  it('rejects a duplicate invocation while the first capture is pending', async () => {
    const { ports, coordinator } = setup();
    let finish: ((value: string) => void) | undefined;
    ports.capture.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = coordinator.run(invocation);
    await vi.waitFor(() => expect(finish).toBeDefined());
    expect((await coordinator.run(invocation)).outcome).toBe('skipped');
    coordinator.cancel(1);
    finish!('late image');
    await first;
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it('does not label cancellation during commit persistence as a navigation request', async () => {
    const { ports, coordinator } = setup();
    ports.persistCommit.mockImplementation(async () => {
      coordinator.cancel(1);
    });
    expect((await coordinator.run(invocation)).outcome).toBe('cancelled');
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it('requires a successful document reservation before capture', async () => {
    const { ports, coordinator } = setup();
    ports.begin.mockResolvedValue(false);
    expect((await coordinator.run(invocation)).outcome).toBe('cancelled');
    expect(ports.capture).not.toHaveBeenCalled();
    expect(ports.navigate).not.toHaveBeenCalled();
  });
  it('ignores stale cancellation messages and honors the matching document/session', async () => {
    const { ports, coordinator } = setup();
    let finish!: () => void;
    ports.capture.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(undefined);
        }),
    );
    const pending = coordinator.run(invocation);
    await vi.waitFor(() => expect(finish).toBeDefined());
    const sessionId = ports.begin.mock.calls[0]?.[1] as string;
    coordinator.cancelSession(1, 'old-document', sessionId);
    coordinator.cancelSession(1, source.documentId, crypto.randomUUID());
    expect(ports.cancel).not.toHaveBeenCalled();
    coordinator.cancelSession(1, source.documentId, sessionId);
    finish();
    expect((await pending).outcome).toBe('cancelled');
    expect(ports.play).not.toHaveBeenCalled();
  });
  it('bounds an ambiguous navigation API result and never retries it', async () => {
    vi.useFakeTimers();
    const { ports, coordinator } = setup();
    ports.navigate.mockImplementation(() => new Promise(() => undefined));
    const pending = coordinator.run(invocation);
    await vi.advanceTimersByTimeAsync(800);
    expect((await pending).outcome).toBe('failed');
    expect(ports.navigate).toHaveBeenCalledOnce();
    expect(ports.cancel).toHaveBeenCalled();
  });
  it('preempts an invalidated or active routeChange session cleanly on rapid navigation', async () => {
    const { ports, coordinator } = setup();
    let releaseStuck!: () => void;
    ports.play
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseStuck = () =>
              resolve({ outcome: 'completed', decodeMs: 0, compileMs: 0, firstFrameMs: 1 });
          }),
      )
      .mockResolvedValueOnce({ outcome: 'completed', decodeMs: 0, compileMs: 0, firstFrameMs: 1 })
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockResolvedValueOnce({ outcome: 'completed', decodeMs: 0, compileMs: 0, firstFrameMs: 1 });

    const firstRoute: Invocation = { ...source, routeChange: true };
    const firstPromise = coordinator.run(firstRoute);
    await vi.waitFor(() => expect(releaseStuck).toBeDefined());

    // Rapid consecutive route switch preempts the first routeChange overlay immediately.
    const secondPromise = coordinator.run({
      ...source,
      href: 'https://fixture.test/next',
      routeChange: true,
    });
    expect((await firstPromise).outcome).toBe('cancelled');
    expect((await secondPromise).outcome).toBe('completed');

    // Also verify an invalidated non-route session is preempted instead of skipped.
    const thirdPromise = coordinator.run(invocation);
    await vi.waitFor(() => expect(ports.play).toHaveBeenCalledTimes(3));
    coordinator.cancel(1);
    const fourthResult = await coordinator.run({ ...source, routeChange: true });
    expect((await thirdPromise).outcome).toBe('cancelled');
    expect(fourthResult.outcome).toBe('completed');
    releaseStuck();
  });
});
