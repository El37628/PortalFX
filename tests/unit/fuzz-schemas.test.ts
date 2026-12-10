import { describe, expect, it } from 'vitest';
import {
  contentMessageSchema,
  effectRequestSchema,
  exportPresetJson,
  MAX_PRESET_BYTES,
  originSchema,
  parseImportedPreset,
  preferencesSchema,
  presetSchema,
  readPreferences,
  settingsPatchSchema,
  workerMessageSchema,
} from '@portalfx/contracts';
import { fitQualityToBudget, seededRandom } from '@portalfx/core';
import { allowedUrl, exactOriginPattern } from '../../apps/extension/browser/policy';

const EDGE_VALUES: readonly unknown[] = [
  undefined,
  null,
  true,
  false,
  0,
  -0,
  NaN,
  Infinity,
  -Infinity,
  -1,
  1e12,
  '',
  '   ',
  '__proto__',
  'constructor',
  'prototype',
  'x'.repeat(256),
  'x'.repeat(9000),
  'javascript:alert(1)',
  'file:///etc/passwd',
  'chrome://settings',
  'data:image/png;base64,AAAA',
  'https://user:pass@example.com',
  'https://*.example.com',
  'https://example.com/path?token=abc',
  [],
  ['black-hole'],
  {},
  Object.create(null),
  JSON.parse('{"__proto__":{"polluted":true}}'),
];

function buildFuzzPayloads(seed: number, count: number): unknown[] {
  const random = seededRandom(seed);
  const keys = [
    'v',
    'type',
    'sessionId',
    'origin',
    'enabled',
    'schemaVersion',
    'effectId',
    'stage',
    'quality',
    'durationMs',
    'params',
    'patch',
    'url',
    'shader',
    'pixels',
    'expiresAt',
    'label',
    'density',
    'radius',
    'createdAt',
    'excluded',
    'respectReducedMotion',
    '__proto__',
    'extraKey',
  ];
  const out: unknown[] = [...EDGE_VALUES];
  for (let i = 0; i < count; i++) {
    const obj: Record<string, unknown> = {};
    const fields = 1 + Math.floor(random() * 5);
    for (let f = 0; f < fields; f++) {
      const k = keys[Math.floor(random() * keys.length)]!;
      const pick = EDGE_VALUES[Math.floor(random() * EDGE_VALUES.length)];
      if (k === '__proto__') {
        Object.defineProperty(obj, k, { value: pick, enumerable: true, configurable: true });
      } else {
        obj[k] = pick;
      }
    }
    out.push(obj);
  }
  return out;
}

describe('schema and URL policy adversarial fuzzing', () => {
  const fuzzed = buildFuzzPayloads(20261209, 250);

  it('rejects malformed, prototype-polluting, and out-of-range worker/content messages safely', () => {
    for (const sample of fuzzed) {
      expect(() => workerMessageSchema.safeParse(sample)).not.toThrow();
      expect(workerMessageSchema.safeParse(sample).success).toBe(false);
      expect(() => contentMessageSchema.safeParse(sample)).not.toThrow();
      expect(contentMessageSchema.safeParse(sample).success).toBe(false);
    }

    // Extra keys must fail strictObject checks on otherwise valid messages.
    expect(
      workerMessageSchema.safeParse({
        v: 1,
        type: 'status',
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      contentMessageSchema.safeParse({
        v: 1,
        type: 'play',
        sessionId: '00000000-0000-4000-8000-000000000000',
        prepareExpiresAt: 1000,
        expiresAt: 2000,
        stage: 'in-place',
        pixels: 'https://evil.test/steal.png',
      }).success,
    ).toBe(false);
    expect(
      contentMessageSchema.safeParse({
        v: 1,
        type: 'play',
        sessionId: '00000000-0000-4000-8000-000000000000',
        prepareExpiresAt: 1000,
        expiresAt: 2000,
        stage: 'in-place',
        durationMs: 999999,
      }).success,
    ).toBe(false);
  });

  it('bounds imported preset JSON sizes, prototype keys, unknown effects, and parameters', () => {
    for (const sample of fuzzed) {
      expect(() => presetSchema.safeParse(sample)).not.toThrow();
      expect(presetSchema.safeParse(sample).success).toBe(false);
      const serialized =
        typeof sample === 'string'
          ? sample
          : (() => {
              try {
                return JSON.stringify(sample);
              } catch {
                return '{invalid';
              }
            })();
      const parsed = parseImportedPreset(serialized);
      expect(parsed.ok).toBe(false);
    }

    // Exactly at 64 KiB boundary succeeds if schema is valid; 64 KiB + 1 rejects before JSON.parse.
    const validPresetJson = exportPresetJson('black-hole', 'EdgeFit', { radius: 0.25 });
    expect(Buffer.byteLength(validPresetJson, 'utf8')).toBeLessThan(MAX_PRESET_BYTES);
    expect(parseImportedPreset(validPresetJson).ok).toBe(true);

    const paddedOver = validPresetJson + ' '.repeat(MAX_PRESET_BYTES);
    expect(Buffer.byteLength(paddedOver, 'utf8')).toBeGreaterThan(MAX_PRESET_BYTES);
    expect(parseImportedPreset(paddedOver)).toEqual({
      ok: false,
      error: 'Preset exceeds the 64 KiB size limit.',
    });

    // Rejects unknown effect, prototype key inside params, and cross-effect params.
    expect(
      parseImportedPreset('{"schemaVersion":1,"effectId":"unknown","label":"X","params":{}}').ok,
    ).toBe(false);
    expect(
      parseImportedPreset(
        '{"schemaVersion":1,"effectId":"black-hole","label":"Proto","params":{"__proto__":1}}',
      ).ok,
    ).toBe(false);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('recovers corrupted preferences safely disabled across fuzzed storage payloads', () => {
    for (const sample of fuzzed) {
      if (sample === undefined) continue;
      expect(() => preferencesSchema.safeParse(sample)).not.toThrow();
      expect(preferencesSchema.safeParse(sample).success).toBe(false);
      expect(settingsPatchSchema.safeParse(sample).success).toBe(false);
      const recovered = readPreferences(sample);
      expect(recovered.status).toBe('recovered');
      expect(recovered.value.enabled).toBe(false);
      expect(recovered.value.schemaVersion).toBe(4);
      expect(preferencesSchema.safeParse(recovered.value).success).toBe(true);
    }
    expect(readPreferences({ schemaVersion: 5, enabled: true }).value.enabled).toBe(false);
    expect(readPreferences({ schemaVersion: 0, enabled: true }).value.enabled).toBe(false);
  });

  it('rejects non-HTTP(S), wildcard, credentialed, malformed-percent, and sensitive URLs', () => {
    const unsafeUrls = [
      'http://user:pass@localhost:4173/',
      'https://*.example.com/',
      'chrome://extensions/',
      'chrome-extension://abcdefghijklmnop/options.html',
      'file:///home/user/index.html',
      'javascript:alert(1)',
      'https://accounts.bank-example.com/home',
      'https://example.com/login',
      'https://example.com/checkout/confirm',
      'https://example.com/report.pdf',
      'https://example.com/?auth=secret',
      'https://example.com/%ZZ',
      'http://localhost:4173/extra-path',
    ];
    for (const raw of unsafeUrls) {
      expect(originSchema.safeParse(raw).success).toBe(false);
      expect(exactOriginPattern(raw)).toBeUndefined();
    }
    expect(allowedUrl('https://example.com/article?page=2')?.origin).toBe('https://example.com');
    expect(exactOriginPattern('https://example.com')).toBe('https://example.com:443/*');
    expect(exactOriginPattern('http://localhost:4174')).toBe(
      'http://localhost:4174:4174/*'.replace(':4174:4174', ':4174'),
    );
  });

  it('rejects unbounded effect requests and steps high tiers down under a 64 MiB overlay cap', () => {
    expect(
      effectRequestSchema.safeParse({
        id: 'black-hole',
        stage: 'in-place',
        seed: 0,
        durationMs: 2999,
        originUv: [0.5, 0.5],
        quality: 'low',
        params: {},
      }).success,
    ).toBe(true);
    expect(
      effectRequestSchema.safeParse({
        id: 'black-hole',
        stage: 'in-place',
        seed: 0,
        durationMs: 5000,
        originUv: [0.5, 0.5],
        quality: 'low',
        params: {},
      }).success,
    ).toBe(false);

    // 1920x1080 @ DPR 2 (2560x1440 high) exceeds 64 MiB with float bloom -> steps down safely.
    const cap64 = 64 * 1024 * 1024;
    expect(fitQualityToBudget('high', 1920, 1080, 2, cap64, true, true)).toBe('medium');
    expect(fitQualityToBudget('high', 1920, 1080, 2, 128 * 1024 * 1024, true, true)).toBe('high');
    expect(fitQualityToBudget('medium', 2560, 1440, 2, cap64, true, true)).toBe('medium');
    expect(fitQualityToBudget('high', 3840, 2160, 2, 32 * 1024 * 1024, true, true)).toBe('low');
  });
});
