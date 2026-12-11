import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalAudio, buildEffectCues } from '@portalfx/audio';

class TestAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 24000;
  destination = {};
  static instances: TestAudioContext[] = [];
  oscillators: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  buffers: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  close = vi.fn(async () => {
    this.state = 'closed';
  });
  resume = vi.fn(async () => undefined);
  constructor() {
    TestAudioContext.instances.push(this);
  }
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  createBufferSource() {
    const source = {
      buffer: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      onended: null,
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.buffers.push(source);
    return source;
  }
  createBiquadFilter() {
    return {
      type: 'bandpass',
      frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      Q: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
  }
  createOscillator() {
    const oscillator = {
      type: 'sine',
      frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
      onended: null,
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain() {
    return {
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  TestAudioContext.instances = [];
});
describe('local audio scheduling (mocked nodes, no browser-autoplay claim)', () => {
  it('creates no context for mute default and does not autoplay without explicit unlock', () => {
    vi.stubGlobal('AudioContext', TestAudioContext);
    const muted = new LocalAudio();
    muted.unlock();
    muted.advance(200, true);
    expect(TestAudioContext.instances).toHaveLength(0);
    const enabled = new LocalAudio(true);
    enabled.advance(200, true);
    expect(TestAudioContext.instances).toHaveLength(0);
    muted.dispose();
    enabled.dispose();
  });
  it('schedules one short fixture cue per forward crossing, stops on pause/cancel and bounds concurrency', () => {
    vi.stubGlobal('AudioContext', TestAudioContext);
    const audio = new LocalAudio(true, 0.15);
    audio.unlock();
    audio.advance(0, false);
    audio.advance(200, true);
    audio.advance(220, true);
    const context = TestAudioContext.instances[0]!;
    expect(context.oscillators).toHaveLength(1);
    expect(audio.metrics().voices).toBe(1);
    for (let i = 0; i < 8; i++) {
      audio.advance(0, false);
      audio.advance(200, true);
    }
    expect(audio.metrics().voices).toBe(3);
    audio.stop();
    expect(audio.metrics().voices).toBe(0);
    audio.dispose();
    audio.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });
  it('denied audio unlock stays silent and never throws into rendering', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('audio blocked');
        }
      },
    );
    const audio = new LocalAudio(true);
    expect(() => audio.unlock()).not.toThrow();
    expect(() => audio.advance(200, true)).not.toThrow();
    expect(audio.metrics().unlocked).toBe(false);
    audio.dispose();
  });
  it('provides synchronized cue profiles for all flagship effects and bounds concurrency', () => {
    vi.stubGlobal('AudioContext', TestAudioContext);
    for (const id of [
      'black-hole',
      'dimensional-rift',
      'reality-shatter',
      'cyber-glitch',
      'ember-burn',
      'liquid-mercury',
    ] as const) {
      const cues = buildEffectCues(id, 'outgoing', 600);
      expect(cues.length).toBeGreaterThanOrEqual(2);
      expect(cues.every((cue) => cue.atMs < 600)).toBe(true);
      const audio = new LocalAudio(true, 0.25, id, 'outgoing', 600);
      audio.unlock();
      audio.advance(0, false);
      for (let t = 50; t <= 600; t += 50) audio.advance(t, true);
      expect(audio.metrics().voices).toBeGreaterThanOrEqual(1);
      expect(audio.metrics().voices).toBeLessThanOrEqual(4);
      audio.dispose();
    }
  });
});
