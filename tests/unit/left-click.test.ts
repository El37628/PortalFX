import { afterEach, expect, it, vi } from 'vitest';
import { workerMessageSchema } from '@portalfx/contracts';
import { clickRequestId } from '../../apps/extension/browser/left-click';

afterEach(() => vi.unstubAllGlobals());
it('creates valid distinct request identities even when HTTP lacks randomUUID', () => {
  const getRandomValues = crypto.getRandomValues.bind(crypto);
  vi.stubGlobal('crypto', { getRandomValues });
  const first = clickRequestId();
  expect(clickRequestId()).not.toBe(first);
  expect(
    workerMessageSchema.safeParse({
      v: 1,
      type: 'left-click',
      requestId: first,
      target: 'https://fixture.test/',
      createdAt: Date.now(),
    }).success,
  ).toBe(true);
});
