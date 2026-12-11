import { describe, expect, it } from 'vitest';
import {
  applyPreferencesPatch,
  contentMessageSchema,
  defaults,
  effectRequestSchema,
  exportPresetJson,
  isExcluded,
  MAX_PRESET_BYTES,
  originSchema,
  parseImportedPreset,
  preferencesSchema,
  presetSchema,
  readPreferences,
  resolveEffectForOrigin,
  settingsPatchSchema,
  starterPresets,
  workerMessageSchema,
} from '@portalfx/contracts';
import { PortalFxError, seededRandom } from '@portalfx/core';

describe('versioned preferences', () => {
  it('migrates v1 and v2 preferences to v4 without re-enabling disabled state or losing origins', () => {
    const v1 = readPreferences({
      schemaVersion: 1,
      enabled: false,
      arrivalOrigins: ['http://localhost:4174'],
    });
    expect(v1.status).toBe('migrated');
    expect(v1.value).toMatchObject({
      schemaVersion: 4,
      enabled: false,
      arrivalOrigins: ['http://localhost:4174'],
      captureEnabled: true,
      sound: { enabled: false },
      savedPresets: [],
      onboardingDismissed: false,
    });
    expect(preferencesSchema.safeParse(v1.value).success).toBe(true);

    const v2 = readPreferences({
      schemaVersion: 2,
      enabled: true,
      mode: 'explicit',
      defaultEffect: 'black-hole',
      quality: 'medium',
      durationMs: 650,
      captureEnabled: false,
      respectReducedMotion: false,
      sound: { enabled: true, volume: 0.4 },
      arrivalOrigins: ['https://example.test'],
      siteRules: [{ origin: 'https://skip.test', excluded: true }],
      effectParameters: { 'black-hole': { radius: 0.3 } },
    });
    expect(v2.status).toBe('migrated');
    expect(v2.value).toMatchObject({
      schemaVersion: 4,
      enabled: true,
      defaultEffect: 'black-hole',
      quality: 'medium',
      durationMs: 650,
      captureEnabled: false,
      respectReducedMotion: false,
      sound: { enabled: true, volume: 0.4 },
      arrivalOrigins: ['https://example.test'],
      siteRules: [{ origin: 'https://skip.test', excluded: true }],
      savedPresets: [],
      onboardingDismissed: false,
    });
    expect(preferencesSchema.safeParse(v2.value).success).toBe(true);
  });
  it('migrates v3 with automatic clicks off and preserves presets, exclusions and privacy choices', () => {
    const {
      leftClickEnabled: _enabled,
      leftClickOrigins: _origins,
      shuffleEffects: _shuffle,
      ...old
    } = structuredClone(defaults);
    void _enabled;
    void _origins;
    void _shuffle;
    const legacy = {
      ...old,
      schemaVersion: 3,
      enabled: false,
      captureEnabled: false,
      onboardingDismissed: true,
      siteRules: [{ origin: 'https://skip.test', excluded: true }],
      savedPresets: [starterPresets[0]!],
    };
    const result = readPreferences(legacy);
    expect(result.status).toBe('migrated');
    expect(result.value).toMatchObject({
      ...legacy,
      schemaVersion: 4,
      shuffleEffects: false,
      leftClickEnabled: false,
      leftClickOrigins: [],
    });
    const v4WithoutShuffle = { ...structuredClone(defaults) } as Record<string, unknown>;
    delete v4WithoutShuffle.shuffleEffects;
    const currentResult = readPreferences(v4WithoutShuffle);
    expect(currentResult.status).toBe('current');
    expect(currentResult.value.shuffleEffects).toBe(false);
    expect(readPreferences({ ...legacy, unexpected: true }).status).toBe('recovered');
    expect(
      settingsPatchSchema.safeParse({ leftClickOrigins: ['https://example.test'] }).success,
    ).toBe(false);
  });
  it('starts new installations with isolated default objects', () => {
    const one = readPreferences(undefined),
      two = readPreferences(undefined);
    one.value.sound.volume = 0.8;
    one.value.arrivalOrigins.push('https://example.test');
    expect(two.value.sound.volume).toBe(0.25);
    expect(two.value.arrivalOrigins).toEqual([]);
    expect(defaults.sound.enabled).toBe(false);
  });
  it.each([
    null,
    { schemaVersion: 99 },
    { ...defaults, durationMs: Infinity },
    { ...defaults, extra: 'ignored?' },
  ])('recovers invalid settings with playback disabled', (raw) => {
    const result = readPreferences(raw);
    expect(result.status).toBe('recovered');
    expect(result.value.enabled).toBe(false);
    expect(result.value.arrivalOrigins).toEqual([]);
  });
  it.each([
    'https://*.example.test',
    'https://user:password@example.test',
    'https://example.test/path',
    'file:///tmp',
    'https://example.test/',
  ])('rejects non-origin rule %s', (raw) => {
    expect(originSchema.safeParse(raw).success).toBe(false);
  });
  it('makes deny rules take precedence on the exact origin', () => {
    const preferences = {
      ...structuredClone(defaults),
      siteRules: [
        { origin: 'https://example.test', excluded: false },
        { origin: 'https://example.test', excluded: true },
      ],
    };
    expect(isExcluded('https://example.test/anything', preferences)).toBe(true);
    expect(isExcluded('https://sub.example.test/', preferences)).toBe(false);
    expect(isExcluded('not a URL', preferences)).toBe(true);
  });
});

describe('strict messages and preset data', () => {
  it.each([
    {},
    { durationMs: 1 },
    { quality: 'ultra' },
    { enabled: true, script: 'evil' },
    { captureEnabled: 1 },
  ])('rejects invalid settings patch', (patch) => {
    expect(settingsPatchSchema.safeParse(patch).success).toBe(false);
  });
  it('accepts bounded typed changes and refuses arbitrary navigation messages', () => {
    expect(
      settingsPatchSchema.parse({ enabled: false, defaultEffect: 'black-hole', quality: 'low' }),
    ).toMatchObject({ enabled: false });
    expect(
      workerMessageSchema.safeParse({ v: 1, type: 'play-current', url: 'https://attacker.test' })
        .success,
    ).toBe(false);
  });
  it('merges partial changes without losing explicit false values or unrelated settings', () => {
    const result = applyPreferencesPatch(defaults, {
      enabled: false,
      captureEnabled: false,
      quality: undefined,
    });
    expect(result.enabled).toBe(false);
    expect(result.captureEnabled).toBe(false);
    expect(result.quality).toBe('auto');
    expect(result.sound.enabled).toBe(false);
    expect(settingsPatchSchema.safeParse({ enabled: undefined }).success).toBe(false);
  });
  it('does not admit executable shaders, external assets or unknown parameters in presets', () => {
    const preset = { schemaVersion: 1, effectId: 'black-hole', label: 'My preset', params: {} };
    expect(presetSchema.safeParse(preset).success).toBe(true);
    for (const patch of [
      { shader: 'void main(){}' },
      { url: 'https://example.test' },
      { params: { arbitrary: 12 } },
      { label: 'x'.repeat(81) },
    ]) {
      expect(presetSchema.safeParse({ ...preset, ...patch }).success).toBe(false);
    }
  });
  it('validates starter presets, strict export JSON, and bounded 64 KiB import parsing', () => {
    expect(starterPresets.length).toBe(12);
    for (const preset of starterPresets) {
      expect(presetSchema.safeParse(preset).success).toBe(true);
      const json = exportPresetJson(preset.effectId, preset.label, preset.params);
      const imported = parseImportedPreset(json);
      expect(imported.ok).toBe(true);
      if (imported.ok) expect(imported.preset).toEqual(preset);
    }
    expect(parseImportedPreset('').ok).toBe(false);
    expect(parseImportedPreset('{not-json').ok).toBe(false);
    expect(parseImportedPreset('x'.repeat(MAX_PRESET_BYTES + 1)).ok).toBe(false);
    expect(
      parseImportedPreset(
        JSON.stringify({
          schemaVersion: 1,
          effectId: 'black-hole',
          label: 'Out of bounds',
          params: { radius: 99 },
        }),
      ).ok,
    ).toBe(false);
  });
  it('bounds effect requests before an adapter ever sees them', () => {
    const request = {
      id: 'black-hole',
      stage: 'in-place',
      seed: 0,
      durationMs: 550,
      originUv: [0.5, 0.5],
      direction: 1,
      quality: 'low',
      params: {},
    };
    expect(effectRequestSchema.safeParse(request).success).toBe(true);
    expect(effectRequestSchema.safeParse({ ...request, originUv: [-1, 0.5] }).success).toBe(false);
    expect(effectRequestSchema.safeParse({ ...request, direction: 2 }).success).toBe(false);
    expect(effectRequestSchema.safeParse({ ...request, seed: NaN }).success).toBe(false);
  });

  it('resolves per-site favorite effects, shuffle rotation, and directional protocol fields', () => {
    const pinnedPrefs = {
      ...structuredClone(defaults),
      defaultEffect: 'black-hole' as const,
      shuffleEffects: true,
      siteRules: [
        { origin: 'https://pinned.test', excluded: false, effectId: 'ember-burn' as const },
      ],
    };
    expect(resolveEffectForOrigin('https://pinned.test/page', pinnedPrefs, 'ember-burn')).toBe(
      'ember-burn',
    );
    const shuffled = resolveEffectForOrigin(
      'https://other.test/page',
      pinnedPrefs,
      'black-hole',
      () => 0,
    );
    expect(shuffled).not.toBe('black-hole');
    expect(
      resolveEffectForOrigin(
        'https://other.test/page',
        { ...pinnedPrefs, shuffleEffects: false },
        'cyber-glitch',
      ),
    ).toBe('black-hole');

    expect(
      workerMessageSchema.safeParse({
        v: 1,
        type: 'left-click',
        requestId: '11111111-1111-4111-8111-111111111111',
        target: 'https://example.test/next',
        createdAt: 1000,
        originUv: [0.25, 0.75],
      }).success,
    ).toBe(true);
    expect(
      workerMessageSchema.safeParse({
        v: 1,
        type: 'route-notify',
        reason: 'popstate',
        href: 'https://example.test/prev',
        direction: -1,
        queryTraversal: true,
      }).success,
    ).toBe(true);
    expect(
      contentMessageSchema.safeParse({
        v: 1,
        type: 'play',
        sessionId: '22222222-2222-4222-8222-222222222222',
        prepareExpiresAt: 2000,
        expiresAt: 3000,
        stage: 'arrival',
        effectId: 'liquid-mercury',
        quality: 'medium',
        durationMs: 700,
        originUv: [0.3, 0.7],
        direction: -1,
        params: {},
      }).success,
    ).toBe(true);
  });
});

describe('browser-free deterministic random stream', () => {
  it('keeps a stable seeded sequence and distinguishes different seeds', () => {
    const random = seededRandom(1);
    expect([random(), random(), random()]).toEqual([
      0.6270739405881613, 0.002735721180215478, 0.5274470399599522,
    ]);
    const a = seededRandom(159),
      b = seededRandom(159),
      c = seededRandom(160);
    const sequence = Array.from({ length: 100 }, a);
    expect(Array.from({ length: 100 }, b)).toEqual(sequence);
    expect(Array.from({ length: 100 }, c)).not.toEqual(sequence);
    expect(sequence.every((value) => value >= 0 && value < 1)).toBe(true);
  });
  it.each([-1, 1.5, Infinity, 0x1_0000_0000])('rejects invalid seed %s', (seed) => {
    expect(() => seededRandom(seed)).toThrow(PortalFxError);
  });
});
