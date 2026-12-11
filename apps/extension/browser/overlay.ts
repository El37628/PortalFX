import { parseEffectParams, type EffectId, type QualityTier } from '@portalfx/contracts';
import { Playback, ResourceScope } from '@portalfx/core';
import { createEffectsRegistry } from '@portalfx/effects';
import { ThreeStage, browserScheduler } from '@portalfx/renderer';
import type { Viewport } from './policy';
import { pageEligible, viewportUnchanged } from './page-guard';

export interface PlaybackRequest {
  sessionId: string;
  stage: 'in-place' | 'outgoing' | 'arrival';
  effectId?: EffectId | undefined;
  originUv?: [number, number] | undefined;
  direction?: 1 | -1 | undefined;
  quality?: QualityTier | undefined;
  durationMs?: number | undefined;
  respectReducedMotion?: boolean | undefined;
  params?: Record<string, number | boolean | string> | undefined;
  pixels?: string | undefined;
  viewport?: Viewport | undefined;
  expiresAt?: number;
  prepareExpiresAt?: number;
}
export interface PlaybackResult {
  outcome: 'completed' | 'cancelled' | 'failed';
  decodeMs: number;
  compileMs: number;
  firstFrameMs: number;
}
export async function playOverlay(
  request: PlaybackRequest,
  signal: AbortSignal,
): Promise<PlaybackResult> {
  const result: PlaybackResult = { outcome: 'failed', decodeMs: 0, compileMs: 0, firstFrameMs: 0 };
  const resources = new ResourceScope(64 * 1024 * 1024),
    listeners = new AbortController();
  let playback: Playback<ThreeStage> | undefined, host: HTMLElement | undefined;
  let cancelled = signal.aborted;
  const expired = () => request.expiresAt !== undefined && Date.now() >= request.expiresAt;
  const prepareExpired = () =>
    request.prepareExpiresAt !== undefined && Date.now() >= request.prepareExpiresAt;
  const cancel = () => {
    cancelled = true;
    playback?.cancel();
  };
  const fallbackDurationMs =
    request.stage === 'arrival' ? 200 : request.stage === 'outgoing' ? 220 : 550;
  const targetDurationMs = request.durationMs ?? fallbackDurationMs;
  const watchdog = window.setTimeout(
    () => playback?.fail(),
    request.stage === 'outgoing'
      ? Math.max(600, targetDurationMs + 450)
      : Math.max(950, targetDurationMs + 700),
  );
  signal.addEventListener('abort', cancel, { once: true });
  const overlayCancelEvents =
    request.stage === 'arrival'
      ? (['pagehide', 'resize', 'blur'] as const)
      : (['pagehide', 'resize', 'scroll', 'blur'] as const);
  for (const name of overlayCancelEvents)
    window.addEventListener(name, cancel, { signal: listeners.signal, capture: true });
  visualViewport?.addEventListener('resize', cancel, { signal: listeners.signal });
  document.addEventListener('visibilitychange', cancel, { signal: listeners.signal });
  document.addEventListener('fullscreenchange', cancel, { signal: listeners.signal });
  const respectReducedMotion = request.respectReducedMotion ?? true;
  if (respectReducedMotion)
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', cancel, {
      signal: listeners.signal,
    });
  document.addEventListener(
    'focusin',
    (event) => {
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.matches('input,textarea,select'))
      )
        cancel();
    },
    { signal: listeners.signal },
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' || event.isComposing) cancel();
    },
    { signal: listeners.signal, capture: true },
  );
  try {
    if (prepareExpired()) return result;
    if (
      cancelled ||
      expired() ||
      !pageEligible(undefined, respectReducedMotion) ||
      (request.stage !== 'arrival' && request.viewport && !viewportUnchanged(request.viewport))
    ) {
      result.outcome = 'cancelled';
      return result;
    }
    const effectId: EffectId = request.effectId ?? 'dimensional-rift';
    const quality: QualityTier = request.quality ?? 'low';
    const params = parseEffectParams(effectId, request.params ?? {});
    host = document.createElement('div');
    host.dataset.portalfxOverlay = effectId;
    host.style.cssText =
      'all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;pointer-events:none!important;contain:strict!important;';
    const shadow = host.attachShadow({ mode: 'closed' }),
      canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;';
    shadow.append(canvas);
    const source = request.pixels ? { pixels: request.pixels } : undefined;
    delete request.pixels;
    const stage = new ThreeStage({
      canvas,
      source,
      width: innerWidth,
      height: innerHeight,
      dpr: devicePixelRatio,
      quality,
      resources,
      onContextLost: () => playback?.fail(),
    });
    const effectDurationMs =
      request.durationMs !== undefined
        ? Math.max(200, Math.min(1000, request.durationMs))
        : fallbackDurationMs;
    playback = new Playback({
      request: {
        id: effectId,
        stage: request.stage,
        seed: 159,
        durationMs: effectDurationMs,
        originUv: request.originUv ?? [0.5, 0.5],
        direction: request.direction ?? 1,
        quality: stage.tier,
        params,
      } as unknown,
      renderer: stage,
      registry: createEffectsRegistry(),
      resources,
      scheduler: browserScheduler,
      autoplay: false,
      prepareTimeoutMs: Math.max(
        1,
        Math.min(450, (request.prepareExpiresAt ?? Date.now() + 250) - Date.now()),
      ),
    });
    if (!(await playback.ready)) {
      result.outcome = await playback.finished;
      return result;
    }
    result.decodeMs = stage.decodeMs;
    result.compileMs = stage.compileMs;
    result.firstFrameMs = playback.metrics().firstFrameMs;
    if (prepareExpired()) {
      playback.fail();
      result.outcome = 'failed';
      return result;
    }
    if (
      cancelled ||
      expired() ||
      !pageEligible(undefined, respectReducedMotion) ||
      (request.stage !== 'arrival' && request.viewport && !viewportUnchanged(request.viewport))
    )
      playback.cancel();
    else {
      document.documentElement.append(host);
      playback.play();
    }
    result.outcome = await playback.finished;
  } catch {
    result.outcome = cancelled ? 'cancelled' : 'failed';
    playback?.fail();
  } finally {
    delete request.pixels;
    window.clearTimeout(watchdog);
    listeners.abort();
    signal.removeEventListener('abort', cancel);
    resources.dispose();
    host?.remove();
  }
  return result;
}
