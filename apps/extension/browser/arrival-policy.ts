import { z } from 'zod';
import { effectIdSchema, originSchema } from '@portalfx/contracts';

export const arrivalTtlMs = 10_000;
export const arrivalTicketSchema = z.strictObject({
  sessionId: z.string().uuid(),
  sourceDocumentId: z.string().min(1).max(128),
  origin: originSchema,
  effectId: effectIdSchema,
  createdAt: z.number().int().positive(),
  expiresAt: z.number().int().positive(),
});
export type ArrivalTicket = z.infer<typeof arrivalTicketSchema>;
export function arrivalTicketMatches(
  raw: unknown,
  origin: string,
  now = Date.now(),
): raw is ArrivalTicket {
  const parsed = arrivalTicketSchema.safeParse(raw);
  return (
    parsed.success &&
    parsed.data.origin === origin &&
    parsed.data.createdAt <= now &&
    parsed.data.expiresAt > now &&
    parsed.data.expiresAt - parsed.data.createdAt <= arrivalTtlMs
  );
}
export function freshArrival(createdAt: number, now = Date.now()): boolean {
  return Number.isSafeInteger(createdAt) && createdAt <= now && now - createdAt < arrivalTtlMs;
}
