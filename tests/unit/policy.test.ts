import { describe, expect, it } from 'vitest';
import { allowedUrl, exactOriginPattern, sameViewport } from '../../apps/extension/browser/policy';
import {
  contentMessageSchema,
  defaults,
  preferencesSchema,
  resultSchema,
  workerMessageSchema,
} from '../../apps/extension/browser/protocol';

describe('URL policy', () => {
  it.each([
    'chrome://settings',
    'edge://settings',
    'chrome-extension://abc/index.html',
    'extension://abc/index.html',
    'file:///tmp/a',
    'javascript:alert(1)',
    'data:text/plain,a',
    'https://user:password@example.test/',
    'https://chromewebstore.google.com/detail/x',
    'https://chrome.google.com/webstore/detail/x',
    'https://microsoftedge.microsoft.com/addons/detail/x',
    'https://example.test/login',
    'https://example.test/a/%6cogin',
    'https://example.test/checkout/ok',
    'https://example.test/?access_token=private',
    'https://example.test/report.pdf',
    'https://mybank.test/',
    'https://paypal.com/',
    'invalid',
    'https://example.test/%zz',
  ])('refuses %s', (raw) => {
    expect(allowedUrl(raw)).toBeUndefined();
  });
  it.each(['http://localhost:4173/', 'https://example.test/article?a=2#section'])(
    'allows %s',
    (raw) => {
      expect(allowedUrl(raw)).toBeInstanceOf(URL);
    },
  );
  it('uses an explicit port and disallows wildcard/path origins', () => {
    expect(exactOriginPattern('http://localhost:4173')).toBe('http://localhost:4173/*');
    expect(exactOriginPattern('https://example.test')).toBe('https://example.test:443/*');
    expect(exactOriginPattern('https://example.test/path')).toBeUndefined();
    expect(exactOriginPattern('https://*.example.test')).toBeUndefined();
  });
  it('invalidates capture on scroll, DPR or zoom change', () => {
    const view = {
      width: 1200,
      height: 800,
      dpr: 1,
      scrollX: 0,
      scrollY: 0,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    };
    expect(sameViewport(view, { ...view })).toBe(true);
    for (const key of Object.keys(view) as (keyof typeof view)[])
      expect(sameViewport(view, { ...view, [key]: view[key] + 1 })).toBe(false);
  });
});

describe('untrusted boundaries', () => {
  it('rejects page-supplied unknown keys, executable content, invalid IDs and nonfinite metrics', () => {
    expect(
      contentMessageSchema.safeParse({ v: 1, type: 'probe', script: 'alert(1)' }).success,
    ).toBe(false);
    expect(
      contentMessageSchema.safeParse({ v: 1, type: 'play', sessionId: 'stale', stage: 'arrival' })
        .success,
    ).toBe(false);
    expect(
      workerMessageSchema.safeParse({ v: 1, type: 'navigate', url: 'https://x.test' }).success,
    ).toBe(false);
    expect(
      resultSchema.safeParse({
        outcome: 'completed',
        decodeMs: NaN,
        compileMs: 0,
        firstFrameMs: Infinity,
      }).success,
    ).toBe(false);
  });
  it('defaults safely on corrupt or unsupported settings', () => {
    expect(preferencesSchema.safeParse({ ...defaults, schemaVersion: 99 }).success).toBe(false);
    expect(preferencesSchema.safeParse({ ...defaults, pixels: 'private' }).success).toBe(false);
    expect(preferencesSchema.parse(defaults)).toEqual(defaults);
  });
});
