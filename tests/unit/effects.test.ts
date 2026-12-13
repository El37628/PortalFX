import { describe, expect, it } from 'vitest';
import {
  defaultEffectParams,
  effectParameterDescriptors,
  effectRequestSchema,
  effects,
  parseEffectParams,
  presetSchema,
} from '@portalfx/contracts';
import { qualityBudgets, seededRandom } from '@portalfx/core';
import { ShatterSimulation, buildVoronoiFracture, createEffectsRegistry } from '@portalfx/effects';

describe('flagship effect contracts and parameter descriptors', () => {
  it('validates defaults, bounds, and descriptors for all six flagship effects', () => {
    for (const effect of effects) {
      const defaults = defaultEffectParams(effect.id);
      const descriptors = effectParameterDescriptors[effect.id];
      expect(descriptors.length).toBeGreaterThanOrEqual(6);
      for (const desc of descriptors) {
        expect(defaults).toHaveProperty(desc.key, desc.defaultValue);
      }
      expect(
        effectRequestSchema.safeParse({
          id: effect.id,
          stage: 'in-place',
          seed: 159,
          durationMs: 550,
          originUv: [0.22, 0.78],
          direction: -1,
          quality: 'low',
          params: {},
        }).success,
      ).toBe(true);
      expect(
        presetSchema.safeParse({
          schemaVersion: 1,
          effectId: effect.id,
          label: `${effect.name} default`,
          params: defaults,
        }).success,
      ).toBe(true);
    }
  });

  it('rejects out-of-range, non-finite, and cross-effect parameters', () => {
    expect(() => parseEffectParams('black-hole', { radius: 2 })).toThrow();
    expect(() => parseEffectParams('black-hole', { distortion: NaN })).toThrow();
    expect(() => parseEffectParams('black-hole', { shape: 'diagonal' })).toThrow();
    expect(() => parseEffectParams('dimensional-rift', { roughness: 0 })).toThrow();
    expect(() => parseEffectParams('dimensional-rift', { color: 'green' })).toThrow();
    expect(() => parseEffectParams('reality-shatter', { density: 5 })).toThrow();
    expect(() => parseEffectParams('reality-shatter', { density: 500 })).toThrow();
    expect(() => parseEffectParams('reality-shatter', { shardDepth: -0.1 })).toThrow();
    expect(() => parseEffectParams('cyber-glitch', { sliceCount: 2 })).toThrow();
    expect(() => parseEffectParams('cyber-glitch', { palette: 'neon' })).toThrow();
    expect(() => parseEffectParams('ember-burn', { burnSpeed: 5 })).toThrow();
    expect(() => parseEffectParams('ember-burn', { edgeGlow: -1 })).toThrow();
    expect(() => parseEffectParams('liquid-mercury', { sheen: 'plastic' })).toThrow();
    expect(() => parseEffectParams('liquid-mercury', { rippleCount: 99 })).toThrow();
  });

  it('registers all flagship effects and texture-probe for all stages', () => {
    const registry = createEffectsRegistry();
    expect(registry.ids()).toEqual([
      'black-hole',
      'dimensional-rift',
      'reality-shatter',
      'cyber-glitch',
      'ember-burn',
      'liquid-mercury',
      'texture-probe',
    ]);
    for (const effect of effects) {
      for (const stage of ['in-place', 'outgoing', 'arrival'] as const) {
        const parsed = effectRequestSchema.parse({
          id: effect.id,
          stage,
          seed: 42,
          durationMs: 550,
          originUv: [0.28, 0.72],
          direction: -1,
          quality: 'low',
          params: {},
        });
        expect(registry.get(parsed).id).toBe(effect.id);
      }
    }
  });
});

describe('seeded Voronoi fracture geometry', () => {
  it.each([16 / 9, 1, 9 / 16])(
    'produces watertight viewport coverage and valid UVs for aspect %s',
    (aspect) => {
      const fracture = buildVoronoiFracture(64, aspect, [0.5, 0.5], 0.02, seededRandom(159));
      expect(fracture.shards.length).toBeGreaterThanOrEqual(32);
      expect(fracture.shards.length).toBeLessThanOrEqual(64);

      const areaSum = fracture.shards.reduce((sum, s) => sum + s.area, 0);
      expect(areaSum).toBeCloseTo(aspect, 4);

      for (let i = 0; i < fracture.vertexCount; i++) {
        expect(Number.isFinite(fracture.positions[i * 3]!)).toBe(true);
        expect(Number.isFinite(fracture.positions[i * 3 + 1]!)).toBe(true);
        expect(Number.isFinite(fracture.positions[i * 3 + 2]!)).toBe(true);
        expect(fracture.uvs[i * 2]!).toBeGreaterThanOrEqual(0);
        expect(fracture.uvs[i * 2]!).toBeLessThanOrEqual(1);
        expect(fracture.uvs[i * 2 + 1]!).toBeGreaterThanOrEqual(0);
        expect(fracture.uvs[i * 2 + 1]!).toBeLessThanOrEqual(1);
      }
    },
  );

  it('is deterministic per seed, distinguishes different seeds, and respects tier shard caps', () => {
    const a = buildVoronoiFracture(48, 16 / 9, [0.4, 0.6], 0.02, seededRandom(159));
    const b = buildVoronoiFracture(48, 16 / 9, [0.4, 0.6], 0.02, seededRandom(159));
    const c = buildVoronoiFracture(48, 16 / 9, [0.4, 0.6], 0.02, seededRandom(160));
    expect(a.positions).toEqual(b.positions);
    expect(a.uvs).toEqual(b.uvs);
    expect(a.positions).not.toEqual(c.positions);

    const flat = buildVoronoiFracture(48, 16 / 9, [0.5, 0.5], 0, seededRandom(159));
    for (let i = 0; i < flat.vertexCount; i++) {
      expect(flat.shardMeta[i * 4 + 3]).toBe(0);
    }
    expect(qualityBudgets.low.shards).toBe(48);
    expect(qualityBudgets.medium.shards).toBe(120);
    expect(qualityBudgets.high.shards).toBe(220);
  });
});

describe('Reality Shatter deterministic analytic and impulse solvers', () => {
  it('starts intact at t=0, scrubs deterministically, and differentiates impulse collisions', () => {
    const fracture = buildVoronoiFracture(48, 16 / 9, [0.5, 0.5], 0.02, seededRandom(159));
    const analytic = new ShatterSimulation(
      fracture.shards,
      16 / 9,
      [0.5, 0.5],
      0.9,
      0.95,
      'analytic',
      seededRandom(159),
    );
    const impulse = new ShatterSimulation(
      fracture.shards,
      16 / 9,
      [0.5, 0.5],
      0.9,
      0.95,
      'impulse',
      seededRandom(159),
    );

    // At t = 0, every shard has zero translation and identity quaternion (0, 0, 0, 1)
    analytic.evaluate(0, 1500, 'outgoing');
    for (let i = 0; i < fracture.shards.length; i++) {
      expect(analytic.texels[i * 4]).toBe(0);
      expect(analytic.texels[i * 4 + 1]).toBe(0);
      expect(analytic.texels[i * 4 + 2]).toBe(0);
      expect(analytic.texels[(256 + i) * 4 + 3]).toBe(1);
    }

    // Deterministic forward/backward scrub in both analytic and impulse modes
    for (const sim of [analytic, impulse]) {
      sim.evaluate(0.55, 1500, 'outgoing');
      const midA = Float32Array.from(sim.texels);
      sim.evaluate(0.15, 1500, 'outgoing');
      sim.evaluate(0.95, 1500, 'outgoing');
      sim.evaluate(0.55, 1500, 'outgoing');
      expect(sim.texels).toEqual(midA);
      expect(sim.texels.every(Number.isFinite)).toBe(true);
    }

    // In-place restores intact positions at progress = 1
    analytic.evaluate(1, 1500, 'in-place');
    impulse.evaluate(1, 1500, 'in-place');
    for (let i = 0; i < fracture.shards.length; i++) {
      expect(Math.abs(analytic.texels[i * 4]!)).toBeLessThan(1e-5);
      expect(Math.abs(impulse.texels[i * 4]!)).toBeLessThan(1e-5);
    }

    // Compare analytic vs impulse at mid-flight
    analytic.evaluate(0.5, 1500, 'outgoing');
    impulse.evaluate(0.5, 1500, 'outgoing');
    let maxDiff = 0;
    for (let i = 0; i < fracture.shards.length * 4; i++) {
      maxDiff = Math.max(maxDiff, Math.abs(analytic.texels[i]! - impulse.texels[i]!));
    }
    expect(maxDiff).toBeGreaterThan(0.001);
  });

  it('reveals arrival shards progressively from origin to corners along the timeline in analytic and impulse modes', () => {
    const fracture = buildVoronoiFracture(48, 16 / 9, [0.5, 0.5], 0.02, seededRandom(159));
    const analytic = new ShatterSimulation(
      fracture.shards,
      16 / 9,
      [0.5, 0.5],
      0.9,
      0.95,
      'analytic',
      seededRandom(159),
    );
    const impulse = new ShatterSimulation(
      fracture.shards,
      16 / 9,
      [0.5, 0.5],
      0.9,
      0.95,
      'impulse',
      seededRandom(159),
    );

    let closestIdx = 0;
    let farthestIdx = 0;
    for (let i = 1; i < analytic.inits.length; i++) {
      if (analytic.inits[i]!.normDist < analytic.inits[closestIdx]!.normDist) closestIdx = i;
      if (analytic.inits[i]!.normDist > analytic.inits[farthestIdx]!.normDist) farthestIdx = i;
    }

    for (const sim of [analytic, impulse]) {
      // At t = 0: 100% opaque intact barrier with zero displacement and identity quaternion
      sim.evaluate(0, 1500, 'arrival');
      for (let i = 0; i < fracture.shards.length; i++) {
        expect(sim.texels[i * 4]).toBe(0);
        expect(sim.texels[i * 4 + 1]).toBe(0);
        expect(sim.texels[i * 4 + 2]).toBe(0);
        expect(sim.texels[i * 4 + 3]).toBe(1);
        expect(sim.texels[(256 + i) * 4 + 3]).toBe(1);
      }

      // At t = 0.35: closest shard has detached while farthest corner shard remains intact & opaque
      sim.evaluate(0.35, 1500, 'arrival');
      const mid35 = Float32Array.from(sim.texels);
      const closestDisp = Math.hypot(
        sim.texels[closestIdx * 4]!,
        sim.texels[closestIdx * 4 + 1]!,
        sim.texels[closestIdx * 4 + 2]!,
      );
      expect(closestDisp).toBeGreaterThan(0.01);
      expect(sim.texels[farthestIdx * 4]).toBe(0);
      expect(sim.texels[farthestIdx * 4 + 1]).toBe(0);
      expect(sim.texels[farthestIdx * 4 + 2]).toBe(0);
      expect(sim.texels[farthestIdx * 4 + 3]).toBe(1);

      // At t = 1: all shards have cleared to opacity 0
      sim.evaluate(1, 1500, 'arrival');
      for (let i = 0; i < fracture.shards.length; i++) {
        expect(sim.texels[i * 4 + 3]).toBe(0);
      }

      // Deterministic backward scrub back to t = 0.35
      sim.evaluate(0.35, 1500, 'arrival');
      expect(sim.texels).toEqual(mid35);
    }
  });
});
