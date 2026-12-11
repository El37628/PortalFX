import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { create } from 'zustand';
import { Badge, Brand, Button, Card, Input } from '@portalfx/ui';
import { fixtureSeed, type FixtureTheme } from '@portalfx/fixtures';
import {
  defaultEffectParams,
  effectParameterDescriptors,
  effects,
  type EffectId,
  type EffectStage,
  type Quality,
} from '@portalfx/contracts';
import '@portalfx/ui/styles.css';
import { Workbench, type WorkbenchEffectId, type WorkbenchMetrics } from './preview';

type ParamRecord = Record<string, number | boolean | string>;

const defaultParamsByEffect: Record<WorkbenchEffectId, ParamRecord> = {
  'black-hole': { ...defaultEffectParams('black-hole') },
  'dimensional-rift': { ...defaultEffectParams('dimensional-rift') },
  'reality-shatter': { ...defaultEffectParams('reality-shatter') },
  'cyber-glitch': { ...defaultEffectParams('cyber-glitch') },
  'ember-burn': { ...defaultEffectParams('ember-burn') },
  'liquid-mercury': { ...defaultEffectParams('liquid-mercury') },
  'texture-probe': { strength: 0.35, particles: true, bloom: false },
};

const useWorkbench = create<{
  theme: FixtureTheme;
  seed: number;
  effectId: WorkbenchEffectId;
  stage: EffectStage;
  originUv: [number, number];
  paramsByEffect: Record<WorkbenchEffectId, ParamRecord>;
  setTheme(theme: FixtureTheme): void;
  setSeed(seed: number): void;
  setEffect(effectId: WorkbenchEffectId): void;
  setStage(stage: EffectStage): void;
  setOriginUv(originUv: [number, number]): void;
  setParam(effectId: WorkbenchEffectId, key: string, value: number | boolean | string): void;
  resetParams(effectId: WorkbenchEffectId): void;
}>((set) => ({
  theme: 'light',
  seed: fixtureSeed,
  effectId: 'black-hole',
  stage: 'in-place',
  originUv: [0.5, 0.5],
  paramsByEffect: structuredClone(defaultParamsByEffect),
  setTheme: (theme) => set({ theme }),
  setSeed: (seed) => set({ seed }),
  setEffect: (effectId) => set({ effectId }),
  setStage: (stage) => set({ stage }),
  setOriginUv: (originUv) => set({ originUv }),
  setParam: (effectId, key, value) =>
    set((state) => ({
      paramsByEffect: {
        ...state.paramsByEffect,
        [effectId]: { ...state.paramsByEffect[effectId], [key]: value },
      },
    })),
  resetParams: (effectId) =>
    set((state) => ({
      paramsByEffect: {
        ...state.paramsByEffect,
        [effectId]: { ...defaultParamsByEffect[effectId] },
      },
    })),
}));

function Playground() {
  const {
    theme,
    seed,
    effectId,
    stage,
    originUv,
    paramsByEffect,
    setTheme,
    setSeed,
    setEffect,
    setStage,
    setOriginUv,
    setParam,
    resetParams,
  } = useWorkbench();
  const [visible, setVisible] = useState(document.visibilityState === 'visible');
  const [error, setError] = useState<string | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const workbench = useRef<Workbench | null>(null);
  const [quality, setQuality] = useState<Quality>('auto');
  const [durationMs, setDuration] = useState(1500);
  const [sound, setSound] = useState(false);
  const [metrics, setMetrics] = useState<WorkbenchMetrics | null>(null);

  const activeParams = paramsByEffect[effectId];
  const bloom = Boolean(activeParams['bloom']);
  const descriptors =
    effectId === 'texture-probe' ? [] : effectParameterDescriptors[effectId as EffectId];

  useEffect(() => {
    const listener = () => setVisible(document.visibilityState === 'visible');
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') workbench.current?.cancel();
    };
    document.addEventListener('visibilitychange', listener);
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('visibilitychange', listener);
      document.removeEventListener('keydown', keydown);
    };
  }, []);

  useEffect(() => {
    if (!visible || !host.current) return;
    setError(null);
    setMetrics(null);
    let current: Workbench;
    try {
      current = new Workbench({
        host: host.current,
        effectId,
        stage,
        theme,
        seed,
        quality,
        durationMs,
        originUv,
        params: activeParams,
        bloom,
        sound,
        onMetrics: setMetrics,
      });
      workbench.current = current;
    } catch {
      setError(
        'WebGL 2 could not start. Check browser graphics settings and reopen the workbench.',
      );
      return;
    }
    return () => {
      current.dispose();
      if (workbench.current === current) workbench.current = null;
    };
  }, [
    visible,
    effectId,
    stage,
    theme,
    seed,
    quality,
    durationMs,
    originUv,
    activeParams,
    bloom,
    sound,
  ]);

  async function exportFrame() {
    try {
      const blob = await workbench.current?.exportFrame();
      if (!blob) return;
      const url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = `portalfx-synthetic-${seed}-${Math.round(metrics?.elapsedMs ?? 0)}ms.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('A synthetic frame is not ready for export. Replay the study and try again.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <header className="mb-10 flex items-center justify-between border-b border-border pb-6">
        <Brand />
        <Badge>Standalone playground</Badge>
      </header>
      <main>
        <p className="text-xs uppercase tracking-[.2em] text-primary">The workbench</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Start with the source.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Deterministic WebGL 2 effects rendered over an original synthetic page texture.
          Independent of the extension, with no page capture or network assets.
        </p>
        <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <Card className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-border px-5 py-4 text-sm">
              <span>
                {effectId === 'texture-probe'
                  ? 'Engine study / texture probe'
                  : (effects.find((entry) => entry.id === effectId)?.name ?? effectId)}{' '}
                · {stage}
              </span>
              <Badge>WebGL 2 / sRGB</Badge>
            </div>
            <div
              ref={host}
              className="relative aspect-video w-full cursor-crosshair overflow-hidden"
              aria-label="WebGL synthetic page texture"
              data-testid="engine-viewport"
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const u = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
                const v = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
                setOriginUv([Number(u.toFixed(3)), Number(v.toFixed(3))]);
              }}
            />
            <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
              <Button
                size="sm"
                onClick={() => workbench.current?.play()}
                disabled={!visible || Boolean(error) || metrics?.state === 'preparing'}
              >
                Play
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => workbench.current?.pause()}
                disabled={metrics?.state !== 'playing'}
              >
                Pause
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => workbench.current?.replay()}
                disabled={!visible || Boolean(error)}
              >
                Replay
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => workbench.current?.cancel()}
                disabled={!metrics || ['completed', 'cancelled', 'failed'].includes(metrics.state)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void exportFrame()}
                disabled={!visible || Boolean(error) || metrics?.state === 'preparing'}
              >
                Export synthetic frame
              </Button>
            </div>
            <div className="px-5 py-3">
              <label
                className="flex items-center justify-between text-xs text-muted-foreground"
                htmlFor="timeline"
              >
                Timeline
                <span>
                  {Math.round(metrics?.elapsedMs ?? 0)} / {durationMs} ms
                </span>
              </label>
              <input
                id="timeline"
                aria-label="Timeline"
                aria-valuetext={`${Math.round(metrics?.elapsedMs ?? 0)} milliseconds`}
                className="mt-2 w-full accent-primary"
                type="range"
                min="0"
                max={durationMs}
                step="1"
                value={Math.round(metrics?.elapsedMs ?? 0)}
                disabled={!visible || Boolean(error) || metrics?.state === 'preparing'}
                onChange={(event) => workbench.current?.seek(event.target.valueAsNumber)}
              />
            </div>
            <p
              role="status"
              data-state={metrics?.state ?? 'preparing'}
              className="px-5 py-3 text-xs text-muted-foreground"
            >
              {error ??
                (!visible
                  ? 'Preview suspended while hidden'
                  : metrics?.state === 'playing'
                    ? `Playing ${effectId} · one render loop`
                    : metrics?.state === 'preparing'
                      ? 'Preparing bundled effect'
                      : 'Static render · no animation loop · synthetic fixture only')}
            </p>
          </Card>
          <Card>
            <h2 className="mb-4 text-sm font-semibold">Effect & source controls</h2>
            <label className="block text-xs text-muted-foreground" htmlFor="effect-select">
              Effect
            </label>
            <select
              id="effect-select"
              className="mt-1.5"
              value={effectId}
              onChange={(event) => setEffect(event.target.value as WorkbenchEffectId)}
            >
              {effects.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
              <option value="texture-probe">Texture Probe (study)</option>
            </select>

            <label className="mt-4 block text-xs text-muted-foreground" htmlFor="stage-select">
              Stage
            </label>
            <select
              id="stage-select"
              className="mt-1.5"
              value={stage}
              onChange={(event) => setStage(event.target.value as EffectStage)}
            >
              <option value="in-place">In-place</option>
              <option value="outgoing">Outgoing</option>
              <option value="arrival">Arrival</option>
            </select>

            <label className="mt-4 block text-xs text-muted-foreground" htmlFor="fixture-theme">
              Theme
            </label>
            <select
              id="fixture-theme"
              className="mt-1.5"
              value={theme}
              onChange={(event) => setTheme(event.target.value === 'dark' ? 'dark' : 'light')}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>

            <label className="mt-4 block text-xs text-muted-foreground" htmlFor="fixture-seed">
              Deterministic seed
            </label>
            <Input
              id="fixture-seed"
              className="mt-1.5"
              type="number"
              min="0"
              max="4294967295"
              step="1"
              value={seed}
              onChange={(event) => {
                const value = event.target.valueAsNumber;
                if (Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff) setSeed(value);
              }}
            />

            <div className="mt-3 flex gap-2">
              <Button
                className="flex-1"
                size="sm"
                variant="outline"
                onClick={() => {
                  setTheme('light');
                  setSeed(fixtureSeed);
                  setOriginUv([0.5, 0.5]);
                }}
              >
                Reset source
              </Button>
              <Button size="sm" variant="ghost" onClick={() => resetParams(effectId)}>
                Reset params
              </Button>
            </div>

            <label className="mt-4 block text-xs text-muted-foreground" htmlFor="quality">
              Quality
            </label>
            <select
              id="quality"
              className="mt-1.5"
              value={quality}
              onChange={(event) => setQuality(event.target.value as Quality)}
            >
              <option value="auto">Auto (conservative)</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>

            <label className="mt-4 block text-xs text-muted-foreground" htmlFor="duration">
              Duration (ms)
            </label>
            <Input
              id="duration"
              className="mt-1.5"
              type="number"
              min="400"
              max="3000"
              step="100"
              value={durationMs}
              onChange={(event) => {
                const value = event.target.valueAsNumber;
                if (Number.isInteger(value) && value >= 400 && value <= 3000) setDuration(value);
              }}
            />

            <p className="mt-3 text-[11px] text-muted-foreground">
              Origin UV: [{originUv[0].toFixed(2)}, {originUv[1].toFixed(2)}] (click viewport)
            </p>

            {descriptors.map((desc) => {
              if (desc.key === 'bloom') return null;
              const value = activeParams[desc.key];
              const inputId = `param-${desc.key}`;
              if (desc.type === 'number') {
                return (
                  <div key={desc.key} className="mt-3.5">
                    <label
                      className="flex items-center justify-between text-xs text-muted-foreground"
                      htmlFor={inputId}
                    >
                      <span>{desc.label}</span>
                      <span>{Number(value)}</span>
                    </label>
                    <input
                      id={inputId}
                      className="mt-1 w-full accent-primary"
                      type="range"
                      min={desc.min}
                      max={desc.max}
                      step={desc.step}
                      value={Number(value)}
                      onChange={(event) => setParam(effectId, desc.key, event.target.valueAsNumber)}
                    />
                  </div>
                );
              }
              if (desc.type === 'enum') {
                return (
                  <div key={desc.key} className="mt-3.5">
                    <label className="block text-xs text-muted-foreground" htmlFor={inputId}>
                      {desc.label}
                    </label>
                    <select
                      id={inputId}
                      className="mt-1"
                      value={String(value)}
                      onChange={(event) => setParam(effectId, desc.key, event.target.value)}
                    >
                      {desc.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }
              return (
                <label key={desc.key} className="mt-3.5 flex items-center gap-3 text-xs">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={Boolean(value)}
                    onChange={(event) => setParam(effectId, desc.key, event.target.checked)}
                  />
                  {desc.label}
                </label>
              );
            })}

            {effectId === 'texture-probe' && (
              <>
                <label className="mt-3.5 block text-xs text-muted-foreground" htmlFor="strength">
                  Distortion strength
                </label>
                <input
                  id="strength"
                  className="mt-1 w-full accent-primary"
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={Number(activeParams['strength'] ?? 0.35)}
                  onChange={(event) =>
                    setParam('texture-probe', 'strength', event.target.valueAsNumber)
                  }
                />
                <label className="mt-3.5 flex items-center gap-3 text-xs">
                  <input
                    type="checkbox"
                    checked={Boolean(activeParams['particles'] ?? true)}
                    onChange={(event) =>
                      setParam('texture-probe', 'particles', event.target.checked)
                    }
                  />
                  Analytic particles
                </label>
              </>
            )}

            <label className="mt-3.5 flex items-center gap-3 text-xs">
              <input
                type="checkbox"
                checked={bloom}
                onChange={(event) => setParam(effectId, 'bloom', event.target.checked)}
              />
              Selective bloom
            </label>
            <label className="mt-3.5 flex items-center gap-3 text-xs">
              <input
                type="checkbox"
                checked={sound}
                onChange={(event) => setSound(event.target.checked)}
              />
              Quiet local sound
            </label>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Sound is opt-in and starts only from a Play or Replay gesture. Low quality skips the
              optional bloom pass.
            </p>
          </Card>
        </div>
        <Card className="mt-5">
          <h2 className="text-sm font-semibold">Playback inspector</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Local estimates and observed frame intervals. These are not GPU memory readback or
            hardware performance certification.
          </p>
          <pre
            data-testid="engine-metrics"
            className="mt-4 max-h-72 overflow-auto rounded-lg bg-background p-4 text-[11px] leading-relaxed text-muted-foreground"
          >
            {JSON.stringify(metrics, null, 2)}
          </pre>
        </Card>
        <section className="mt-8">
          <h2 className="text-sm font-semibold">Flagship effect studies</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {effects.map((effect) => (
              <button
                key={effect.id}
                type="button"
                aria-pressed={effectId === effect.id}
                onClick={() => setEffect(effect.id)}
                className="rounded-xl border border-border bg-card p-5 text-left transition-colors hover:bg-muted/40 aria-pressed:border-primary aria-pressed:bg-primary/5"
              >
                <span
                  className="mb-3 block size-2 rounded-full"
                  style={{ backgroundColor: effect.color }}
                />
                <h3 className="text-sm font-semibold">{effect.name}</h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {effect.description}
                </p>
                <Badge className="mt-4">
                  {effectId === effect.id ? 'Active in workbench' : 'Ready to inspect'}
                </Badge>
              </button>
            ))}
          </div>
        </section>
      </main>
      <footer className="mt-8 border-t border-border pt-5 text-xs text-muted-foreground">
        Local assets. Deterministic inputs. No idle animation loop.
      </footer>
    </div>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing playground root');
createRoot(root).render(<Playground />);
