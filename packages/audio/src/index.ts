import type { EffectStage, RuntimeRequest } from '@portalfx/contracts';
import type { AudioPort } from '@portalfx/core';

export interface AudioCue {
  readonly id: string;
  readonly atMs: number;
  readonly durationMs: number;
  readonly kind: 'osc' | 'noise';
  readonly wave?: OscillatorType;
  readonly frequency: number;
  readonly endFrequency: number;
  readonly gain: number;
  readonly filterHz?: number;
}

/** Original local sound fixture: a short, quiet two-frequency oscillator cue. */
export const localCues: readonly AudioCue[] = [
  {
    id: 'probe-chime',
    atMs: 180,
    durationMs: 120,
    kind: 'osc',
    wave: 'sine',
    frequency: 440,
    endFrequency: 660,
    gain: 0.12,
  },
];

export function buildEffectCues(
  effectId: RuntimeRequest['id'],
  stage: EffectStage,
  durationMs: number,
): readonly AudioCue[] {
  if (effectId === 'texture-probe') return localCues;
  const span = Math.max(180, durationMs);
  const scale = (fraction: number, minMs = 24) => Math.max(minMs, Math.round(span * fraction));

  if (effectId === 'black-hole') {
    if (stage === 'arrival') {
      return [
        {
          id: 'bh-arrival-halo',
          atMs: scale(0.05, 12),
          durationMs: Math.min(240, Math.round(span * 0.6)),
          kind: 'osc',
          wave: 'sine',
          frequency: 240,
          endFrequency: 460,
          gain: 0.11,
        },
        {
          id: 'bh-arrival-sub',
          atMs: scale(0.28, 40),
          durationMs: Math.min(220, Math.round(span * 0.55)),
          kind: 'osc',
          wave: 'triangle',
          frequency: 110,
          endFrequency: 52,
          gain: 0.14,
        },
      ];
    }
    return [
      {
        id: 'bh-grav-pull',
        atMs: scale(0.06, 16),
        durationMs: Math.min(360, Math.round(span * 0.48)),
        kind: 'osc',
        wave: 'triangle',
        frequency: 118,
        endFrequency: 34,
        gain: 0.17,
      },
      {
        id: 'bh-disk-shimmer',
        atMs: scale(0.38, 80),
        durationMs: Math.min(280, Math.round(span * 0.35)),
        kind: 'osc',
        wave: 'sine',
        frequency: 330,
        endFrequency: 510,
        gain: 0.1,
      },
      {
        id: 'bh-horizon-rush',
        atMs: scale(stage === 'outgoing' ? 0.68 : 0.66, 140),
        durationMs: Math.min(260, Math.round(span * 0.3)),
        kind: 'noise',
        frequency: 440,
        endFrequency: stage === 'outgoing' ? 140 : 280,
        gain: 0.09,
        filterHz: 480,
      },
    ];
  }

  if (effectId === 'dimensional-rift') {
    if (stage === 'arrival') {
      return [
        {
          id: 'rift-arrival-tear',
          atMs: scale(0.04, 12),
          durationMs: Math.min(210, Math.round(span * 0.55)),
          kind: 'osc',
          wave: 'sine',
          frequency: 360,
          endFrequency: 720,
          gain: 0.1,
        },
        {
          id: 'rift-arrival-sparks',
          atMs: scale(0.35, 60),
          durationMs: Math.min(180, Math.round(span * 0.45)),
          kind: 'noise',
          frequency: 1600,
          endFrequency: 760,
          gain: 0.08,
          filterHz: 1400,
        },
      ];
    }
    return [
      {
        id: 'rift-tear-crack',
        atMs: scale(0.05, 14),
        durationMs: Math.min(180, Math.round(span * 0.25)),
        kind: 'noise',
        frequency: 1900,
        endFrequency: 640,
        gain: 0.11,
        filterHz: 1600,
      },
      {
        id: 'rift-portal-hum',
        atMs: scale(0.24, 56),
        durationMs: Math.min(320, Math.round(span * 0.42)),
        kind: 'osc',
        wave: 'triangle',
        frequency: 164,
        endFrequency: 310,
        gain: 0.13,
      },
      {
        id: 'rift-sparks',
        atMs: scale(0.56, 120),
        durationMs: Math.min(220, Math.round(span * 0.3)),
        kind: 'osc',
        wave: 'sine',
        frequency: 620,
        endFrequency: 940,
        gain: 0.09,
      },
    ];
  }

  if (effectId === 'cyber-glitch') {
    if (stage === 'arrival') {
      return [
        {
          id: 'glitch-arrival-sweep',
          atMs: scale(0.04, 12),
          durationMs: Math.min(180, Math.round(span * 0.45)),
          kind: 'osc',
          wave: 'sawtooth',
          frequency: 520,
          endFrequency: 920,
          gain: 0.08,
          filterHz: 1800,
        },
        {
          id: 'glitch-arrival-lock',
          atMs: scale(0.32, 50),
          durationMs: Math.min(160, Math.round(span * 0.4)),
          kind: 'noise',
          frequency: 2200,
          endFrequency: 1100,
          gain: 0.07,
          filterHz: 1600,
        },
      ];
    }
    return [
      {
        id: 'glitch-shear',
        atMs: scale(0.05, 14),
        durationMs: Math.min(160, Math.round(span * 0.24)),
        kind: 'noise',
        frequency: 2400,
        endFrequency: 980,
        gain: 0.11,
        filterHz: 1900,
      },
      {
        id: 'glitch-chirp',
        atMs: scale(0.24, 50),
        durationMs: Math.min(240, Math.round(span * 0.36)),
        kind: 'osc',
        wave: 'square',
        frequency: 420,
        endFrequency: 860,
        gain: 0.09,
        filterHz: 1400,
      },
      {
        id: 'glitch-settle',
        atMs: scale(0.6, 120),
        durationMs: Math.min(180, Math.round(span * 0.26)),
        kind: 'osc',
        wave: 'sine',
        frequency: 740,
        endFrequency: 480,
        gain: 0.08,
      },
    ];
  }

  if (effectId === 'ember-burn') {
    if (stage === 'arrival') {
      return [
        {
          id: 'ember-arrival-whoosh',
          atMs: scale(0.04, 12),
          durationMs: Math.min(220, Math.round(span * 0.52)),
          kind: 'noise',
          frequency: 900,
          endFrequency: 360,
          gain: 0.1,
          filterHz: 950,
        },
        {
          id: 'ember-arrival-warm',
          atMs: scale(0.32, 55),
          durationMs: Math.min(200, Math.round(span * 0.45)),
          kind: 'osc',
          wave: 'triangle',
          frequency: 220,
          endFrequency: 340,
          gain: 0.1,
        },
      ];
    }
    return [
      {
        id: 'ember-ignite',
        atMs: scale(0.05, 14),
        durationMs: Math.min(220, Math.round(span * 0.3)),
        kind: 'noise',
        frequency: 1400,
        endFrequency: 520,
        gain: 0.11,
        filterHz: 1100,
      },
      {
        id: 'ember-thermal',
        atMs: scale(0.28, 60),
        durationMs: Math.min(300, Math.round(span * 0.42)),
        kind: 'osc',
        wave: 'triangle',
        frequency: 160,
        endFrequency: 280,
        gain: 0.12,
      },
      {
        id: 'ember-sparks',
        atMs: scale(0.58, 120),
        durationMs: Math.min(210, Math.round(span * 0.3)),
        kind: 'noise',
        frequency: 2100,
        endFrequency: 960,
        gain: 0.08,
        filterHz: 1800,
      },
    ];
  }

  if (effectId === 'liquid-mercury') {
    if (stage === 'arrival') {
      return [
        {
          id: 'mercury-arrival-ripple',
          atMs: scale(0.04, 12),
          durationMs: Math.min(210, Math.round(span * 0.5)),
          kind: 'osc',
          wave: 'sine',
          frequency: 310,
          endFrequency: 560,
          gain: 0.1,
        },
        {
          id: 'mercury-arrival-gleam',
          atMs: scale(0.32, 55),
          durationMs: Math.min(180, Math.round(span * 0.42)),
          kind: 'osc',
          wave: 'sine',
          frequency: 780,
          endFrequency: 620,
          gain: 0.08,
        },
      ];
    }
    return [
      {
        id: 'mercury-drop',
        atMs: scale(0.05, 14),
        durationMs: Math.min(240, Math.round(span * 0.34)),
        kind: 'osc',
        wave: 'sine',
        frequency: 260,
        endFrequency: 540,
        gain: 0.12,
      },
      {
        id: 'mercury-swell',
        atMs: scale(0.3, 65),
        durationMs: Math.min(280, Math.round(span * 0.4)),
        kind: 'osc',
        wave: 'triangle',
        frequency: 390,
        endFrequency: 240,
        gain: 0.11,
      },
      {
        id: 'mercury-caustics',
        atMs: scale(0.58, 120),
        durationMs: Math.min(200, Math.round(span * 0.28)),
        kind: 'osc',
        wave: 'sine',
        frequency: 880,
        endFrequency: 1120,
        gain: 0.08,
      },
    ];
  }

  // reality-shatter
  if (stage === 'arrival') {
    return [
      {
        id: 'shatter-arrival-clear',
        atMs: scale(0.04, 12),
        durationMs: Math.min(190, Math.round(span * 0.5)),
        kind: 'osc',
        wave: 'sine',
        frequency: 1480,
        endFrequency: 980,
        gain: 0.09,
      },
      {
        id: 'shatter-arrival-glint',
        atMs: scale(0.3, 50),
        durationMs: Math.min(170, Math.round(span * 0.45)),
        kind: 'osc',
        wave: 'sine',
        frequency: 2040,
        endFrequency: 1420,
        gain: 0.07,
      },
    ];
  }
  return [
    {
      id: 'shatter-crack',
      atMs: scale(0.05, 14),
      durationMs: Math.min(130, Math.round(span * 0.18)),
      kind: 'noise',
      frequency: 2600,
      endFrequency: 1100,
      gain: 0.13,
      filterHz: 2200,
    },
    {
      id: 'shatter-impact-glass',
      atMs: scale(0.2, 45),
      durationMs: Math.min(240, Math.round(span * 0.32)),
      kind: 'osc',
      wave: 'sine',
      frequency: 1380,
      endFrequency: 880,
      gain: 0.1,
    },
    {
      id: 'shatter-sub-impact',
      atMs: scale(0.18, 40),
      durationMs: Math.min(220, Math.round(span * 0.3)),
      kind: 'osc',
      wave: 'triangle',
      frequency: 64,
      endFrequency: 28,
      gain: 0.15,
    },
    {
      id: 'shatter-glint',
      atMs: scale(0.45, 95),
      durationMs: Math.min(200, Math.round(span * 0.28)),
      kind: 'osc',
      wave: 'sine',
      frequency: 1960,
      endFrequency: 1260,
      gain: 0.08,
    },
  ];
}

interface ActiveVoice {
  stop(): void;
  disconnect(): void;
}

export class LocalAudio implements AudioPort {
  private context: AudioContext | undefined;
  private noiseBuffer: AudioBuffer | undefined;
  private readonly voices = new Set<ActiveVoice>();
  private readonly cues: readonly AudioCue[];
  private readonly maxVoices: number;
  private cursor = -1;
  private closed = false;
  constructor(
    private readonly enabled = false,
    private readonly volume = 0.25,
    effectId: RuntimeRequest['id'] = 'texture-probe',
    stage: EffectStage = 'in-place',
    durationMs = 1500,
  ) {
    if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Invalid gain');
    this.cues = buildEffectCues(effectId, stage, durationMs);
    this.maxVoices = effectId === 'texture-probe' ? 3 : 4;
  }
  /** Call directly from Play's user gesture. Muted mode creates no AudioContext. */
  unlock(): void {
    if (!this.enabled || this.closed || this.context) return;
    try {
      this.context = new AudioContext();
      void this.context.resume().catch(() => undefined);
    } catch {
      this.context = undefined;
    }
  }
  private getNoiseBuffer(context: AudioContext): AudioBuffer | undefined {
    if (this.noiseBuffer) return this.noiseBuffer;
    if (typeof context.createBuffer !== 'function') return undefined;
    const length = Math.max(1, Math.floor(context.sampleRate * 0.35));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const channel = buffer.getChannelData(0);
    // Deterministic LCG white noise; no Math.random dependency.
    let state = 0x51a7_39f1;
    for (let i = 0; i < length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      channel[i] = state / 0x8000_0000 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
  advance(elapsedMs: number, playing: boolean): void {
    const previous = this.cursor;
    this.cursor = elapsedMs;
    if (
      !playing ||
      this.closed ||
      !this.context ||
      this.context.state !== 'running' ||
      this.volume === 0 ||
      elapsedMs < previous
    )
      return;
    for (const cue of this.cues) {
      if (previous >= cue.atMs || elapsedMs < cue.atMs || this.voices.size >= this.maxVoices)
        continue;
      const context = this.context;
      const start = context.currentTime;
      const duration = cue.durationMs / 1000;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(this.volume * cue.gain, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      gain.connect(context.destination);

      if (cue.kind === 'noise') {
        const buffer = this.getNoiseBuffer(context);
        if (buffer && typeof context.createBufferSource === 'function') {
          const source = context.createBufferSource();
          source.buffer = buffer;
          const filter =
            typeof context.createBiquadFilter === 'function' ? context.createBiquadFilter() : null;
          if (filter) {
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(cue.frequency, start);
            filter.frequency.exponentialRampToValueAtTime(
              Math.max(40, cue.endFrequency),
              start + duration,
            );
            filter.Q.setValueAtTime(2.2, start);
            source.connect(filter);
            filter.connect(gain);
          } else {
            source.connect(gain);
          }
          const voice: ActiveVoice = {
            stop: () => {
              source.onended = null;
              try {
                source.stop();
              } catch {
                /* Already stopped. */
              }
            },
            disconnect: () => {
              source.disconnect();
              filter?.disconnect();
              gain.disconnect();
            },
          };
          this.voices.add(voice);
          source.onended = () => {
            voice.disconnect();
            this.voices.delete(voice);
          };
          source.start(start);
          source.stop(start + duration);
          continue;
        }
      }

      const oscillator = context.createOscillator();
      if (cue.wave) oscillator.type = cue.wave;
      oscillator.frequency.setValueAtTime(cue.frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, cue.endFrequency),
        start + duration,
      );
      oscillator.connect(gain);
      const voice: ActiveVoice = {
        stop: () => {
          oscillator.onended = null;
          try {
            oscillator.stop();
          } catch {
            /* Already stopped. */
          }
        },
        disconnect: () => {
          oscillator.disconnect();
          gain.disconnect();
        },
      };
      this.voices.add(voice);
      oscillator.onended = () => {
        voice.disconnect();
        this.voices.delete(voice);
      };
      oscillator.start(start);
      oscillator.stop(start + duration);
    }
  }
  stop(): void {
    for (const voice of this.voices) {
      voice.stop();
      voice.disconnect();
    }
    this.voices.clear();
  }
  metrics() {
    return {
      enabled: this.enabled,
      unlocked: this.context?.state === 'running',
      voices: this.voices.size,
    };
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.stop();
    this.noiseBuffer = undefined;
    const context = this.context;
    this.context = undefined;
    if (context) void context.close().catch(() => undefined);
  }
}
