import { useCallback, useEffect, useRef, useState } from 'react';
import { effects, type EffectId, type EffectStage, type Preferences } from '@portalfx/contracts';
import { drawSyntheticPage, type FixtureTheme } from '@portalfx/fixtures';
import { Badge, Button, Card } from '@portalfx/ui';
import type {
  PreviewAspect,
  PreviewResolution,
  StudioPreviewController,
  StudioPreviewSnapshot,
} from '../browser/studio-preview';

export interface StudioPreviewPanelProps {
  preferences: Preferences;
  activeEffect: EffectId;
  activeParams: Record<string, number | boolean | string>;
  theme: FixtureTheme;
  onChangeTheme(theme: FixtureTheme): void;
  previewOverride?: {
    effectId: EffectId;
    params: Record<string, number | boolean | string>;
    label: string;
  } | null;
  onClearOverride?(): void;
}

const initialSnapshot = (durationMs: number): StudioPreviewSnapshot => ({
  state: 'idle',
  progress: 0,
  elapsedMs: 0,
  durationMs,
  frames: 0,
  decodeMs: 0,
  compileMs: 0,
  firstFrameMs: 0,
  frameP50Ms: 0,
  frameP95Ms: 0,
  activeResources: 0,
  peakBytes: 0,
  tier: 'low',
});

const aspectClass: Record<PreviewAspect, string> = {
  '16:9': 'aspect-video',
  '4:3': 'aspect-[4/3]',
  '21:9': 'aspect-[21/9]',
};

export function StudioPreviewPanel({
  preferences,
  activeEffect,
  activeParams,
  theme,
  onChangeTheme,
  previewOverride,
  onClearOverride,
}: StudioPreviewPanelProps) {
  const staticCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveHostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<StudioPreviewController | null>(null);
  const pendingLaunchRef = useRef<{
    autoplay?: boolean;
    seekProgress?: number;
    allowSound?: boolean;
  } | null>(null);

  const [liveActive, setLiveActive] = useState(false);
  const [launchNonce, setLaunchNonce] = useState(0);
  const [stage, setStage] = useState<EffectStage>('in-place');
  const [aspect, setAspect] = useState<PreviewAspect>('16:9');
  const [resolution, setResolution] = useState<PreviewResolution>('720p');
  const [reducedMotionPreview, setReducedMotionPreview] = useState(
    preferences.respectReducedMotion,
  );
  const [snapshot, setSnapshot] = useState<StudioPreviewSnapshot>(() =>
    initialSnapshot(preferences.durationMs),
  );

  const previewEffect = previewOverride?.effectId ?? activeEffect;
  const previewParams = previewOverride?.params ?? activeParams;
  const effectMeta = effects.find((entry) => entry.id === previewEffect) ?? effects[0]!;

  useEffect(() => {
    setReducedMotionPreview(preferences.respectReducedMotion);
  }, [preferences.respectReducedMotion]);

  useEffect(() => {
    if (!liveActive && staticCanvasRef.current) {
      drawSyntheticPage(staticCanvasRef.current, theme);
    }
  }, [liveActive, theme]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        controllerRef.current?.dispose();
        controllerRef.current = null;
        setLiveActive(false);
        setSnapshot(initialSnapshot(preferences.durationMs));
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [preferences.durationMs]);

  const startLive = useCallback(
    async (options: { autoplay?: boolean; seekProgress?: number; allowSound?: boolean } = {}) => {
      if (document.visibilityState !== 'visible') return;
      const mod = await import('../browser/studio-preview');
      if (!controllerRef.current) {
        controllerRef.current = new mod.StudioPreviewController((next) => setSnapshot(next));
      }
      const host = liveHostRef.current;
      if (!host) return;
      await controllerRef.current.start(
        host,
        {
          effectId: previewEffect,
          stage,
          quality: preferences.quality,
          durationMs: preferences.durationMs,
          params: previewParams,
          theme,
          aspect,
          resolution,
          reducedMotionPreview,
          soundEnabled: options.allowSound ? preferences.sound.enabled : false,
          soundVolume: preferences.sound.volume,
        },
        options,
      );
    },
    [
      previewEffect,
      stage,
      preferences.quality,
      preferences.durationMs,
      previewParams,
      theme,
      aspect,
      resolution,
      reducedMotionPreview,
      preferences.sound.enabled,
      preferences.sound.volume,
    ],
  );

  useEffect(() => {
    if (!liveActive) return;
    const launch = pendingLaunchRef.current ?? {
      autoplay: !reducedMotionPreview,
      ...(reducedMotionPreview ? { seekProgress: 0.55 } : {}),
      allowSound: false,
    };
    pendingLaunchRef.current = null;
    void startLive(launch);
  }, [liveActive, launchNonce, reducedMotionPreview, startLive]);

  const triggerLaunch = (options: {
    autoplay?: boolean;
    seekProgress?: number;
    allowSound?: boolean;
  }) => {
    if (document.visibilityState !== 'visible') return;
    pendingLaunchRef.current = options;
    setLiveActive(true);
    setLaunchNonce((n) => n + 1);
  };

  const handleStopLive = () => {
    controllerRef.current?.dispose();
    controllerRef.current = null;
    setLiveActive(false);
    setSnapshot(initialSnapshot(preferences.durationMs));
  };

  const progressPct = Math.round(snapshot.progress * 100);

  return (
    <Card
      id="studio-preview-section"
      aria-labelledby="studio-preview-heading"
      className="space-y-4 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="studio-preview-heading" className="text-lg font-semibold tracking-[-0.015em]">
              Interactive preview stage
            </h2>
            <Badge variant={liveActive ? 'default' : 'outline'}>
              {liveActive ? `Live WebGL (${snapshot.state})` : 'Static 2D sample'}
            </Badge>
            {previewOverride && (
              <Badge variant="default">Staging preset: {previewOverride.label}</Badge>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Static synthetic source. {effectMeta.name} renders only on local synthetic artwork,
            never on hidden tabs or real browsing pixels.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {previewOverride && onClearOverride && (
            <Button type="button" size="sm" variant="outline" onClick={onClearOverride}>
              Exit staged preset
            </Button>
          )}
          <select
            aria-label="Fixture theme"
            value={theme}
            onChange={(event) => onChangeTheme(event.target.value as FixtureTheme)}
            className="min-h-8 w-auto min-w-[128px] rounded-lg border border-border bg-input px-2.5 py-1 text-xs text-foreground"
          >
            <option value="light">Fixture: light</option>
            <option value="dark">Fixture: dark</option>
          </select>
          {!liveActive ? (
            <Button
              type="button"
              size="sm"
              onClick={() =>
                triggerLaunch({
                  autoplay: !reducedMotionPreview,
                  ...(reducedMotionPreview ? { seekProgress: 0.55 } : {}),
                  allowSound: true,
                })
              }
            >
              Launch live preview
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={handleStopLive}>
              Return to static canvas
            </Button>
          )}
        </div>
      </div>

      <div
        className={`relative overflow-hidden rounded-xl border border-white/10 bg-[#05080e] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${aspectClass[aspect]} max-h-[430px] w-full`}
      >
        <canvas
          ref={staticCanvasRef}
          aria-label="Original synthetic sample page. No real browsing data."
          className={`h-full w-full object-cover ${liveActive ? 'hidden' : 'block'}`}
        />
        <div ref={liveHostRef} className={`h-full w-full ${liveActive ? 'block' : 'hidden'}`} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]">
        <div className="min-w-0 space-y-1">
          <label
            htmlFor="preview-stage"
            className="block text-xs font-medium text-muted-foreground"
          >
            Stage
          </label>
          <select
            id="preview-stage"
            value={stage}
            onChange={(event) => setStage(event.target.value as EffectStage)}
            className="min-h-10 w-full rounded-lg border border-border bg-input px-2.5 text-xs"
          >
            <option value="in-place">In-place transition</option>
            <option value="outgoing">Outgoing dissolve</option>
            <option value="arrival">Arrival settle</option>
          </select>
        </div>

        <div className="min-w-0 space-y-1">
          <label
            htmlFor="preview-aspect"
            className="block text-xs font-medium text-muted-foreground"
          >
            Aspect ratio
          </label>
          <select
            id="preview-aspect"
            value={aspect}
            onChange={(event) => setAspect(event.target.value as PreviewAspect)}
            className="min-h-10 w-full rounded-lg border border-border bg-input px-2.5 text-xs"
          >
            <option value="16:9">16:9 widescreen</option>
            <option value="4:3">4:3 classic</option>
            <option value="21:9">21:9 ultrawide</option>
          </select>
        </div>

        <div className="min-w-0 space-y-1">
          <label
            htmlFor="preview-resolution"
            className="block text-xs font-medium text-muted-foreground"
          >
            Source resolution
          </label>
          <select
            id="preview-resolution"
            value={resolution}
            onChange={(event) => setResolution(event.target.value as PreviewResolution)}
            className="min-h-10 w-full rounded-lg border border-border bg-input px-2.5 text-xs"
          >
            <option value="720p">720p synthetic</option>
            <option value="1080p">1080p synthetic</option>
          </select>
        </div>

        <div className="min-w-0 space-y-1">
          <span className="block text-xs font-medium text-muted-foreground">Motion mode</span>
          <label
            htmlFor="reduced-motion-preview"
            className="pfx-inset-well flex min-h-10 cursor-pointer items-center justify-between gap-2.5 rounded-lg border border-border/80 px-3 text-xs whitespace-nowrap"
          >
            <span>Reduced-motion preview</span>
            <input
              id="reduced-motion-preview"
              type="checkbox"
              checked={reducedMotionPreview}
              onChange={(event) => setReducedMotionPreview(event.target.checked)}
            />
          </label>
        </div>
      </div>

      <div className="pfx-inset-well flex flex-wrap items-center gap-3 rounded-xl border border-border/80 p-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => triggerLaunch({ autoplay: true, allowSound: true })}
          >
            Replay
          </Button>
          {liveActive && snapshot.state === 'playing' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => controllerRef.current?.pause()}
            >
              Pause
            </Button>
          )}
          {liveActive && snapshot.state === 'paused' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => controllerRef.current?.resume()}
            >
              Resume
            </Button>
          )}
        </div>

        <div className="flex min-w-[180px] flex-1 items-center gap-3">
          <label
            htmlFor="preview-scrubber"
            className="text-xs font-medium whitespace-nowrap tabular-nums text-foreground"
          >
            Timeline {progressPct}%
          </label>
          <input
            id="preview-scrubber"
            type="range"
            min={0}
            max={100}
            step={1}
            value={progressPct}
            onChange={(event) => {
              const frac = Number(event.target.value) / 100;
              if (!liveActive) {
                triggerLaunch({ autoplay: false, seekProgress: frac, allowSound: false });
              } else {
                controllerRef.current?.seek(frac);
              }
            }}
            className="w-full"
          />
        </div>
      </div>

      {snapshot.error && (
        <p role="alert" className="text-xs text-destructive">
          {snapshot.error}
        </p>
      )}

      <dl
        aria-label="Preview quality and performance metrics"
        className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5"
      >
        <div className="pfx-inset-well rounded-xl border border-border/75 p-2.5">
          <dt className="text-[11px] text-muted-foreground">Quality tier</dt>
          <dd className="mt-1 font-mono text-xs font-semibold tabular-nums capitalize">
            {snapshot.tier}
          </dd>
        </div>
        <div className="pfx-inset-well rounded-xl border border-border/75 p-2.5">
          <dt className="text-[11px] text-muted-foreground">Compile / first frame</dt>
          <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
            {snapshot.compileMs}ms / {snapshot.firstFrameMs}ms
          </dd>
        </div>
        <div className="pfx-inset-well rounded-xl border border-border/75 p-2.5">
          <dt className="text-[11px] text-muted-foreground">Frame p50 / p95</dt>
          <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
            {snapshot.frameP50Ms}ms / {snapshot.frameP95Ms}ms
          </dd>
        </div>
        <div className="pfx-inset-well rounded-xl border border-border/75 p-2.5">
          <dt className="text-[11px] text-muted-foreground">Active GPU objects</dt>
          <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
            {snapshot.activeResources}
          </dd>
        </div>
        <div className="pfx-inset-well rounded-xl border border-border/75 p-2.5 col-span-2 sm:col-span-1">
          <dt className="text-[11px] text-muted-foreground">Estimated VRAM peak</dt>
          <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
            {Math.round(snapshot.peakBytes / 1024)} KiB
          </dd>
        </div>
      </dl>
    </Card>
  );
}
