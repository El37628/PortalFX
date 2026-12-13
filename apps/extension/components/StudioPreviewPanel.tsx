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

export interface LivePreviewSignal {
  readonly nonce: number;
  readonly mode: 'replay' | 'peak';
  readonly note?: string;
}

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
  liveSignal?: LivePreviewSignal | null;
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
  liveSignal,
}: StudioPreviewPanelProps) {
  const staticCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveHostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<StudioPreviewController | null>(null);
  const lastSignalNonceRef = useRef(0);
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
  const [liveNote, setLiveNote] = useState<string | null>(null);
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
        setLiveNote(null);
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

  const triggerLaunch = useCallback(
    (
      options: {
        autoplay?: boolean;
        seekProgress?: number;
        allowSound?: boolean;
      },
      note?: string,
    ) => {
      if (document.visibilityState !== 'visible') return;
      pendingLaunchRef.current = options;
      setLiveActive(true);
      if (note) setLiveNote(note);
      setLaunchNonce((n) => n + 1);
    },
    [],
  );

  useEffect(() => {
    if (!liveSignal || liveSignal.nonce === lastSignalNonceRef.current) return;
    lastSignalNonceRef.current = liveSignal.nonce;
    if (liveSignal.mode === 'peak') {
      triggerLaunch(
        {
          autoplay: false,
          seekProgress: 0.52,
          allowSound: false,
        },
        liveSignal.note ?? 'Preview updated at peak effect',
      );
    } else {
      triggerLaunch(
        {
          autoplay: !reducedMotionPreview,
          ...(reducedMotionPreview ? { seekProgress: 0.55 } : {}),
          allowSound: true,
        },
        liveSignal.note ?? `Playing ${effectMeta.name}`,
      );
    }
  }, [liveSignal, reducedMotionPreview, triggerLaunch, effectMeta.name]);

  const handleStopLive = () => {
    controllerRef.current?.dispose();
    controllerRef.current = null;
    setLiveActive(false);
    setLiveNote(null);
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
              Live preview
            </h2>
            <Badge variant={liveActive ? 'default' : 'outline'}>
              {liveActive ? `Live WebGL (${snapshot.state})` : 'Static 2D sample'}
            </Badge>
            {previewOverride && (
              <Badge variant="default">Trying look: {previewOverride.label}</Badge>
            )}
            {liveActive && liveNote && !previewOverride && (
              <span role="status" className="text-[11px] font-medium text-primary">
                {liveNote}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Static synthetic source. Test {effectMeta.name} safely on a sample page before using it
            on real websites.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {previewOverride && onClearOverride && (
            <Button type="button" size="sm" variant="outline" onClick={onClearOverride}>
              Exit preview look
            </Button>
          )}
          <select
            aria-label="Fixture theme"
            value={theme}
            onChange={(event) => onChangeTheme(event.target.value as FixtureTheme)}
            className="min-h-8 w-auto min-w-[144px] rounded-lg border border-border bg-input px-2.5 py-1 text-xs text-foreground"
          >
            <option value="light">Sample: Light page</option>
            <option value="dark">Sample: Dark page</option>
          </select>
          {!liveActive ? (
            <Button
              type="button"
              size="sm"
              onClick={() =>
                triggerLaunch(
                  {
                    autoplay: !reducedMotionPreview,
                    ...(reducedMotionPreview ? { seekProgress: 0.55 } : {}),
                    allowSound: true,
                  },
                  reducedMotionPreview ? 'Paused at peak frame' : `Playing ${effectMeta.name}`,
                )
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
          className={`h-full w-full object-cover ${liveActive && stage !== 'arrival' ? 'hidden' : 'block'}`}
        />
        <div
          ref={liveHostRef}
          className={
            liveActive
              ? stage === 'arrival'
                ? 'pointer-events-none absolute inset-0 block'
                : 'block h-full w-full'
              : 'hidden'
          }
        />
        {!liveActive && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
            <span className="rounded-full border border-white/15 bg-background/85 px-3 py-1 text-center text-[11px] font-medium text-foreground shadow-lg backdrop-blur-md">
              Click Launch live preview or move any slider below to see {effectMeta.name} in action
            </span>
          </div>
        )}
      </div>

      <div className="pfx-inset-well flex flex-wrap items-center gap-3 rounded-xl border border-border/80 p-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() =>
              triggerLaunch({ autoplay: true, allowSound: true }, `Replaying ${effectMeta.name}`)
            }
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
                triggerLaunch(
                  { autoplay: false, seekProgress: frac, allowSound: false },
                  `Scrubbed to ${Math.round(frac * 100)}%`,
                );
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

      <details
        data-testid="preview-options-details"
        className="pfx-inset-well rounded-xl border border-border/80 px-3.5 py-2.5 text-xs"
      >
        <summary className="cursor-pointer select-none font-medium text-muted-foreground transition-colors hover:text-foreground">
          Preview options &amp; performance stats (optional)
        </summary>
        <div className="mt-3.5 space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]">
            <div className="min-w-0 space-y-1">
              <label
                htmlFor="preview-stage"
                className="block text-xs font-medium text-muted-foreground"
              >
                Transition phase
              </label>
              <select
                id="preview-stage"
                value={stage}
                onChange={(event) => setStage(event.target.value as EffectStage)}
                className="min-h-9 w-full rounded-lg border border-border bg-input px-2.5 text-xs"
              >
                <option value="in-place">Full cycle (on one page)</option>
                <option value="outgoing">Leaving a page</option>
                <option value="arrival">Arriving on a new page</option>
              </select>
            </div>

            <div className="min-w-0 space-y-1">
              <label
                htmlFor="preview-aspect"
                className="block text-xs font-medium text-muted-foreground"
              >
                Screen shape
              </label>
              <select
                id="preview-aspect"
                value={aspect}
                onChange={(event) => setAspect(event.target.value as PreviewAspect)}
                className="min-h-9 w-full rounded-lg border border-border bg-input px-2.5 text-xs"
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
                Sample sharpness
              </label>
              <select
                id="preview-resolution"
                value={resolution}
                onChange={(event) => setResolution(event.target.value as PreviewResolution)}
                className="min-h-9 w-full rounded-lg border border-border bg-input px-2.5 text-xs"
              >
                <option value="720p">720p standard</option>
                <option value="1080p">1080p sharp</option>
              </select>
            </div>

            <div className="min-w-0 space-y-1">
              <span className="block text-xs font-medium text-muted-foreground">Motion mode</span>
              <label
                htmlFor="reduced-motion-preview"
                className="flex min-h-9 cursor-pointer items-center justify-between gap-2.5 rounded-lg border border-border/80 bg-background/40 px-3 text-xs whitespace-nowrap"
              >
                <span>Freeze at peak frame</span>
                <input
                  id="reduced-motion-preview"
                  aria-label="Reduced-motion preview"
                  type="checkbox"
                  checked={reducedMotionPreview}
                  onChange={(event) => setReducedMotionPreview(event.target.checked)}
                />
              </label>
            </div>
          </div>

          <dl
            aria-label="Preview quality and performance metrics"
            className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5"
          >
            <div className="rounded-xl border border-border/75 bg-background/40 p-2.5">
              <dt className="text-[11px] text-muted-foreground">Quality tier</dt>
              <dd className="mt-1 font-mono text-xs font-semibold tabular-nums capitalize">
                {snapshot.tier}
              </dd>
            </div>
            <div className="rounded-xl border border-border/75 bg-background/40 p-2.5">
              <dt className="text-[11px] text-muted-foreground">Compile / first frame</dt>
              <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
                {snapshot.compileMs}ms / {snapshot.firstFrameMs}ms
              </dd>
            </div>
            <div className="rounded-xl border border-border/75 bg-background/40 p-2.5">
              <dt className="text-[11px] text-muted-foreground">Frame p50 / p95</dt>
              <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
                {snapshot.frameP50Ms}ms / {snapshot.frameP95Ms}ms
              </dd>
            </div>
            <div className="rounded-xl border border-border/75 bg-background/40 p-2.5">
              <dt className="text-[11px] text-muted-foreground">Active GPU objects</dt>
              <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
                {snapshot.activeResources}
              </dd>
            </div>
            <div className="col-span-2 rounded-xl border border-border/75 bg-background/40 p-2.5 sm:col-span-1">
              <dt className="text-[11px] text-muted-foreground">Estimated VRAM peak</dt>
              <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">
                {Math.round(snapshot.peakBytes / 1024)} KiB
              </dd>
            </div>
          </dl>
        </div>
      </details>
    </Card>
  );
}
