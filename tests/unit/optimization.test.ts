import { describe, expect, it, vi } from 'vitest';
import { FrameSamples, ResourceScope, percentile, seededRandom } from '@portalfx/core';
import { buildVoronoiFracture, ShatterSimulation } from '@portalfx/effects';

describe('bounded cached frame observations', () => {
  it('matches reference percentiles across a wrap and reuses an unchanged summary', () => {
    const samples = new FrameSamples(5);
    expect(samples.summary()).toEqual({ p50: 0, p95: 0 });
    const values: number[] = [];
    for (const value of [16, 18, 15, 80, 20, 30, 17, 19]) {
      samples.add(value);
      values.push(value);
      if (values.length > 5) values.shift();
      expect(samples.summary()).toEqual({
        p50: percentile(values, 0.5),
        p95: percentile(values, 0.95),
      });
      expect(samples.summary()).toBe(samples.summary());
    }
    const valid = samples.summary();
    for (const value of [NaN, Infinity, -1]) samples.add(value);
    expect(samples.summary()).toBe(valid);
    expect(() => new FrameSamples(0)).toThrow();
  });
});

describe('resource ceilings never expand', () => {
  it('enforces the stricter caller/tier budget and cleans rejected acquisitions', () => {
    const scope = new ResourceScope(128);
    scope.constrain(64);
    scope.constrain(96);
    expect(scope.limitBytes).toBe(64);
    const acquired = { dispose: vi.fn() },
      rejected = { dispose: vi.fn() };
    scope.own(acquired, 48);
    expect(() => scope.own(rejected, 20)).toThrow('budget');
    expect(rejected.dispose).toHaveBeenCalledOnce();
    expect(() => scope.constrain(32)).toThrow('budget');
    expect(scope.limitBytes).toBe(64);
    scope.dispose();
    expect(scope.stats()).toMatchObject({ live: 0, bytes: 0, created: 2, disposed: 2, errors: 0 });
  });
});

describe('Shatter skips unchanged transforms without sharing mutable state', () => {
  it.each(['analytic', 'impulse'] as const)(
    'retains deterministic %s state through repeated frames, duration changes and backwards seek',
    (mode) => {
      const fracture = buildVoronoiFracture(48, 16 / 9, [0.5, 0.5], 0.02, seededRandom(159));
      const simulation = new ShatterSimulation(
        fracture.shards,
        16 / 9,
        [0.5, 0.5],
        0.9,
        0.95,
        mode,
        seededRandom(160),
      );
      expect(simulation.evaluate(0.55, 1500, 'outgoing')).toBe(true);
      const before = simulation.texels.slice();
      expect(simulation.evaluate(0.55, 1500, 'outgoing')).toBe(false);
      expect(simulation.texels).toEqual(before);
      expect(simulation.evaluate(0.55, 1000, 'outgoing')).toBe(true);
      simulation.evaluate(0.2, 1500, 'outgoing');
      simulation.evaluate(0.55, 1500, 'outgoing');
      expect(simulation.texels).toEqual(before);
      const other = new ShatterSimulation(
        fracture.shards,
        16 / 9,
        [0.5, 0.5],
        0.9,
        0.95,
        mode,
        seededRandom(160),
      );
      other.evaluate(0.55, 1500, 'outgoing');
      expect(other.texels).toEqual(before);
      expect(other.texels).not.toBe(simulation.texels);
    },
  );
});
