import { z } from 'zod';
import {
  blackHoleParamsSchema,
  cyberGlitchParamsSchema,
  dimensionalRiftParamsSchema,
  effectIdSchema,
  effects,
  emberBurnParamsSchema,
  liquidMercuryParamsSchema,
  presetSchema,
  qualitySchema,
  realityShatterParamsSchema,
  type EffectId,
} from './effects';

export const originSchema = z
  .string()
  .max(8192)
  .refine((raw) => {
    try {
      const url = new URL(raw);
      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.hostname.includes('*') &&
        url.origin === raw
      );
    } catch {
      return false;
    }
  }, 'Use an exact HTTP(S) origin');
const origins = z
  .array(originSchema)
  .max(32)
  .refine((values) => new Set(values).size === values.length, 'Duplicate origin');
export const siteRuleSchema = z.strictObject({
  origin: originSchema,
  excluded: z.boolean(),
  effectId: effectIdSchema.optional(),
});
const siteRules = z
  .array(siteRuleSchema)
  .max(100)
  .refine(
    (rules) => new Set(rules.map((rule) => rule.origin)).size === rules.length,
    'Duplicate site rule',
  );
const effectParametersSchema = z.strictObject({
  'black-hole': blackHoleParamsSchema.optional(),
  'dimensional-rift': dimensionalRiftParamsSchema.optional(),
  'reality-shatter': realityShatterParamsSchema.optional(),
  'cyber-glitch': cyberGlitchParamsSchema.optional(),
  'ember-burn': emberBurnParamsSchema.optional(),
  'liquid-mercury': liquidMercuryParamsSchema.optional(),
});
const soundSchema = z.strictObject({ enabled: z.boolean(), volume: z.number().min(0).max(1) });
const savedPresetsSchema = z.array(presetSchema).max(32);

export const preferencesSchema = z.strictObject({
  schemaVersion: z.literal(4),
  enabled: z.boolean(),
  mode: z.literal('explicit'),
  defaultEffect: effectIdSchema,
  shuffleEffects: z.boolean().default(false),
  quality: qualitySchema,
  durationMs: z.number().int().min(400).max(800),
  captureEnabled: z.boolean(),
  respectReducedMotion: z.boolean(),
  sound: soundSchema,
  arrivalOrigins: origins,
  leftClickEnabled: z.boolean(),
  leftClickOrigins: origins,
  siteRules,
  effectParameters: effectParametersSchema,
  savedPresets: savedPresetsSchema,
  onboardingDismissed: z.boolean(),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const defaults: Preferences = {
  schemaVersion: 4,
  enabled: true,
  mode: 'explicit',
  defaultEffect: 'dimensional-rift',
  shuffleEffects: false,
  quality: 'auto',
  durationMs: 550,
  captureEnabled: true,
  respectReducedMotion: true,
  sound: { enabled: false, volume: 0.25 },
  arrivalOrigins: [],
  leftClickEnabled: false,
  leftClickOrigins: [],
  siteRules: [],
  effectParameters: {},
  savedPresets: [],
  onboardingDismissed: false,
};
export const settingsPatchSchema = z
  .strictObject({
    enabled: z.boolean().optional(),
    leftClickEnabled: z.boolean().optional(),
    defaultEffect: effectIdSchema.optional(),
    shuffleEffects: z.boolean().optional(),
    quality: qualitySchema.optional(),
    captureEnabled: z.boolean().optional(),
    durationMs: z.number().int().min(400).max(800).optional(),
    respectReducedMotion: z.boolean().optional(),
    sound: soundSchema.optional(),
    siteRules: siteRules.optional(),
    effectParameters: effectParametersSchema.optional(),
    savedPresets: savedPresetsSchema.optional(),
    onboardingDismissed: z.boolean().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    'Empty settings update',
  );
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
export function applyPreferencesPatch(current: Preferences, patch: SettingsPatch): Preferences {
  return {
    ...current,
    enabled: patch.enabled ?? current.enabled,
    leftClickEnabled: patch.leftClickEnabled ?? current.leftClickEnabled,
    defaultEffect: patch.defaultEffect ?? current.defaultEffect,
    shuffleEffects: patch.shuffleEffects ?? current.shuffleEffects,
    quality: patch.quality ?? current.quality,
    captureEnabled: patch.captureEnabled ?? current.captureEnabled,
    durationMs: patch.durationMs ?? current.durationMs,
    respectReducedMotion: patch.respectReducedMotion ?? current.respectReducedMotion,
    sound: patch.sound ?? current.sound,
    siteRules: patch.siteRules ?? current.siteRules,
    effectParameters: patch.effectParameters
      ? { ...current.effectParameters, ...patch.effectParameters }
      : current.effectParameters,
    savedPresets: patch.savedPresets ?? current.savedPresets,
    onboardingDismissed: patch.onboardingDismissed ?? current.onboardingDismissed,
  };
}
const legacyV1Schema = z.strictObject({
  schemaVersion: z.literal(1),
  enabled: z.boolean(),
  arrivalOrigins: origins,
});
const legacyV2Schema = z.strictObject({
  schemaVersion: z.literal(2),
  enabled: z.boolean(),
  mode: z.literal('explicit'),
  defaultEffect: effectIdSchema,
  quality: qualitySchema,
  durationMs: z.number().int().min(400).max(800),
  captureEnabled: z.boolean(),
  respectReducedMotion: z.boolean(),
  sound: soundSchema,
  arrivalOrigins: origins,
  siteRules,
  effectParameters: effectParametersSchema,
});

const legacyV3Schema = preferencesSchema
  .omit({ leftClickEnabled: true, leftClickOrigins: true, shuffleEffects: true })
  .extend({ schemaVersion: z.literal(3) });

export function readPreferences(raw: unknown): {
  value: Preferences;
  status: 'current' | 'new' | 'migrated' | 'recovered';
} {
  const current = preferencesSchema.safeParse(raw);
  if (current.success) return { value: current.data, status: 'current' };
  const v3 = legacyV3Schema.safeParse(raw);
  if (v3.success)
    return {
      value: { ...structuredClone(defaults), ...v3.data, schemaVersion: 4 },
      status: 'migrated',
    };
  const v2 = legacyV2Schema.safeParse(raw);
  if (v2.success)
    return {
      value: { ...structuredClone(defaults), ...v2.data, schemaVersion: 4 },
      status: 'migrated',
    };
  const v1 = legacyV1Schema.safeParse(raw);
  if (v1.success)
    return {
      value: { ...structuredClone(defaults), ...v1.data, schemaVersion: 4 },
      status: 'migrated',
    };
  if (raw === undefined) return { value: structuredClone(defaults), status: 'new' };
  // Corrupt/future settings never silently re-enable a previously disabled user.
  return { value: { ...structuredClone(defaults), enabled: false }, status: 'recovered' };
}

export function isExcluded(rawUrl: string, preferences: Preferences): boolean {
  try {
    return preferences.siteRules.some(
      (rule) => rule.excluded && rule.origin === new URL(rawUrl).origin,
    );
  } catch {
    return true;
  }
}

export function resolveEffectForOrigin(
  rawUrl: string | undefined,
  preferences: Preferences,
  previousEffect?: EffectId,
  random: () => number = Math.random,
): EffectId {
  if (rawUrl) {
    try {
      const origin = new URL(rawUrl).origin;
      const pinned = preferences.siteRules.find(
        (rule) => !rule.excluded && rule.origin === origin && rule.effectId,
      );
      if (pinned?.effectId) return pinned.effectId;
    } catch {
      /* Ignore malformed URLs and fall back cleanly. */
    }
  }
  if (!preferences.shuffleEffects) return preferences.defaultEffect;
  const ids = effects.map((entry) => entry.id);
  const candidates =
    previousEffect && ids.length > 1 ? ids.filter((id) => id !== previousEffect) : ids;
  const index = Math.min(
    candidates.length - 1,
    Math.floor(Math.max(0, random()) * candidates.length),
  );
  return candidates[index] ?? preferences.defaultEffect;
}
