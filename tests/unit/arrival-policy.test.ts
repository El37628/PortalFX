import { describe, expect, it } from 'vitest';
import { arrivalTicketMatches, freshArrival } from '../../apps/extension/browser/arrival-policy';
import { applyPreferencesPatch, defaults, settingsPatchSchema } from '@portalfx/contracts';

describe('short-lived arrival handoff data', () => {
  const ticket = {
    sessionId: crypto.randomUUID(),
    sourceDocumentId: 'source',
    origin: 'https://fixture.test',
    effectId: 'black-hole',
    createdAt: 10000,
    expiresAt: 20000,
  };
  it('accepts only a fresh exact-origin bounded ticket', () => {
    expect(arrivalTicketMatches(ticket, ticket.origin, 12000)).toBe(true);
    expect(arrivalTicketMatches(ticket, 'https://fixture.test:8443', 12000)).toBe(false);
    expect(arrivalTicketMatches(ticket, ticket.origin, 20000)).toBe(false);
    expect(arrivalTicketMatches(ticket, ticket.origin, 9000)).toBe(false);
    expect(arrivalTicketMatches({ ...ticket, expiresAt: 20001 }, ticket.origin, 12000)).toBe(false);
    expect(arrivalTicketMatches({ ...ticket, pixels: 'private' }, ticket.origin, 12000)).toBe(
      false,
    );
  });
  it('rejects delayed, future and non-integer ready messages', () => {
    expect(freshArrival(10000, 10000)).toBe(true);
    expect(freshArrival(10000, 19999)).toBe(true);
    expect(freshArrival(10000, 20000)).toBe(false);
    expect(freshArrival(10001, 10000)).toBe(false);
    expect(freshArrival(10000.1, 10001)).toBe(false);
  });
  it('updates exclusions without changing other preferences and rejects duplicates', () => {
    const siteRules = [{ origin: ticket.origin, excluded: true }];
    const patch = settingsPatchSchema.parse({ siteRules });
    expect(applyPreferencesPatch(defaults, patch)).toEqual({ ...defaults, siteRules });
    expect(settingsPatchSchema.safeParse({ siteRules: [...siteRules, ...siteRules] }).success).toBe(
      false,
    );
    expect(
      settingsPatchSchema.safeParse({ siteRules: [{ origin: 'https://*.test', excluded: true }] })
        .success,
    ).toBe(false);
  });
});
