import { z } from 'zod';
import { effectIdSchema } from './effects';
import { preferencesSchema, settingsPatchSchema } from './settings';

const id = z.string().uuid();
const url = z.string().max(8192);
export const originUvSchema = z.tuple([
  z.number().finite().min(0).max(1),
  z.number().finite().min(0).max(1),
]);
export const directionSchema = z.union([z.literal(1), z.literal(-1)]);
export const viewportSchema = z.strictObject({
  width: z.number().positive().max(16384),
  height: z.number().positive().max(16384),
  dpr: z.number().positive().max(8),
  scrollX: z.number().finite(),
  scrollY: z.number().finite(),
  scale: z.number().positive().max(8),
  offsetX: z.number().finite(),
  offsetY: z.number().finite(),
});
export type Viewport = z.infer<typeof viewportSchema>;
export const probeSchema = z.strictObject({
  ok: z.literal(true),
  href: url,
  viewport: viewportSchema,
  renderer: z.boolean().optional(),
});
export const contentMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ v: z.literal(1), type: z.literal('left-click-refresh') }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('left-click-check'),
    requestId: id,
    target: url,
  }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('left-click-commit'),
    requestId: id,
    target: url,
  }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('probe'),
    target: url.optional(),
    sessionId: id.optional(),
    respectReducedMotion: z.boolean().optional(),
  }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('begin'),
    sessionId: id,
    expiresAt: z.number().int().positive().max(8_640_000_000_000_000),
    viewport: viewportSchema,
    target: url.optional(),
    routeHref: url.optional(),
    queryTraversal: z.literal(true).optional(),
    respectReducedMotion: z.boolean().optional(),
  }),
  z.strictObject({ v: z.literal(1), type: z.literal('cancel'), sessionId: id }),
  z.strictObject({ v: z.literal(1), type: z.literal('finish-render'), sessionId: id }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('play'),
    sessionId: id,
    prepareExpiresAt: z.number().int().positive().max(8_640_000_000_000_000),
    expiresAt: z.number().int().positive().max(8_640_000_000_000_000),
    stage: z.enum(['in-place', 'outgoing', 'arrival']),
    routeChange: z.boolean().optional(),
    effectId: effectIdSchema.optional(),
    originUv: originUvSchema.optional(),
    direction: directionSchema.optional(),
    quality: z.enum(['low', 'medium', 'high']).optional(),
    durationMs: z.number().int().min(100).max(3000).optional(),
    respectReducedMotion: z.boolean().optional(),
    params: z
      .record(z.string(), z.union([z.number().finite(), z.boolean(), z.string()]))
      .optional(),
    pixels: z
      .string()
      .startsWith('data:image/png;base64,')
      .max(32 * 1024 * 1024)
      .optional(),
    viewport: viewportSchema.optional(),
  }),
]);
export type ContentMessage = z.infer<typeof contentMessageSchema>;
export const resultSchema = z.strictObject({
  outcome: z.enum(['completed', 'cancelled', 'failed']),
  decodeMs: z.number().nonnegative(),
  compileMs: z.number().nonnegative(),
  firstFrameMs: z.number().nonnegative(),
});
export const workerMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ v: z.literal(1), type: z.literal('left-click-config') }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('left-click'),
    requestId: id,
    target: url,
    createdAt: z.number().int().positive(),
    originUv: originUvSchema.optional(),
  }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('left-click-rule'),
    origin: url,
    enabled: z.boolean(),
  }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('arrival'),
    createdAt: z.number().int().positive().max(8_640_000_000_000_000),
  }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('route-notify'),
    reason: z.enum(['bfcache', 'popstate', 'back-forward', 'navigation']),
    href: url,
    queryTraversal: z.literal(true).optional(),
    direction: directionSchema.optional(),
  }),
  z.strictObject({ v: z.literal(1), type: z.literal('session-cancelled'), sessionId: id }),
  z.strictObject({ v: z.literal(1), type: z.literal('status') }),
  z.strictObject({ v: z.literal(1), type: z.literal('configure'), enabled: z.boolean() }),
  z.strictObject({ v: z.literal(1), type: z.literal('settings'), patch: settingsPatchSchema }),
  z.strictObject({ v: z.literal(1), type: z.literal('play-current') }),
  z.strictObject({ v: z.literal(1), type: z.literal('reconcile') }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('set-current-site-excluded'),
    excluded: z.boolean(),
  }),
  z.strictObject({
    v: z.literal(1),
    type: z.literal('arrival-rule'),
    origin: url,
    enabled: z.boolean(),
  }),
]);
export type WorkerMessage = z.infer<typeof workerMessageSchema>;
export const runResultSchema = z.strictObject({
  outcome: z.enum(['completed', 'cancelled', 'skipped', 'failed', 'navigation-requested']),
  capture: z.enum(['none', 'snapshot', 'procedural']),
  captureMs: z.number().nonnegative(),
  decodeMs: z.number().nonnegative(),
  compileMs: z.number().nonnegative(),
  firstFrameMs: z.number().nonnegative(),
  elapsedMs: z.number().nonnegative(),
});
export const diagnosticSchema = z.union([
  runResultSchema,
  z.strictObject({ outcome: z.enum(['idle', 'unsupported', 'failed']) }),
]);
export const activeTabStatusSchema = z.strictObject({
  status: z.enum(['allowed', 'excluded', 'arrival-enabled', 'disabled', 'unsupported']),
  origin: url.optional(),
  arrivalAllowed: z.boolean(),
});
export type ActiveTabStatus = z.infer<typeof activeTabStatusSchema>;

export const statusResponseSchema = z.strictObject({
  ok: z.literal(true),
  preferences: preferencesSchema,
  lastResult: diagnosticSchema,
  activeTab: activeTabStatusSchema.optional(),
});
