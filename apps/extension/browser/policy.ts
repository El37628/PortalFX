import type { Viewport } from '@portalfx/contracts/protocol';
export type { Viewport } from '@portalfx/contracts/protocol';

const sensitivePath =
  /(?:^|[/_.-])(login|log-in|signin|sign-in|signup|sign-up|auth|oauth|sso|password|payment|payments|checkout|banking|wallet|account|billing|upload|uploads|submit|verify|verification)(?:$|[/_.-])/i;
const downloads = /\.(?:pdf|zip|exe|dmg|crx|msi|csv|docx?|xlsx?|mp[34])$/i;

export function allowedUrl(raw: string | undefined): URL | undefined {
  if (!raw || raw.length > 8192) return;
  try {
    const url = new URL(raw);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.hostname.includes('*')
    )
      return;
    if (
      url.hostname === 'chromewebstore.google.com' ||
      (url.hostname === 'chrome.google.com' && url.pathname.startsWith('/webstore')) ||
      (url.hostname === 'microsoftedge.microsoft.com' && url.pathname.startsWith('/addons')) ||
      /(?:^|\.)(?:paypal|stripe|wise)\.com$/i.test(url.hostname) ||
      /bank/i.test(url.hostname)
    )
      return;
    if (sensitivePath.test(decodeURIComponent(url.pathname)) || downloads.test(url.pathname))
      return;
    if (
      [...url.searchParams.keys()].some((key) =>
        /token|secret|password|auth|session|code/i.test(key),
      )
    )
      return;
    return url;
  } catch {
    return;
  }
}

// Include search only when comparing a committed history traversal.
export function routeKey(raw: string | undefined, includeSearch = false): string | undefined {
  const url = allowedUrl(raw);
  return url
    ? `${url.origin}${url.pathname.replace(/\/+$/, '')}${includeSearch ? url.search : ''}`
    : undefined;
}

export function exactOriginPattern(raw: string): string | undefined {
  const url = allowedUrl(raw);
  if (!url || url.pathname !== '/' || url.search || url.hash) return;
  // Explicit ports avoid the all-port match that an omitted port would grant.
  return `${url.protocol}//${url.hostname}:${url.port || (url.protocol === 'https:' ? '443' : '80')}/*`;
}

export function sameViewport(a: Viewport, b: Viewport): boolean {
  return (Object.keys(a) as (keyof Viewport)[]).every((key) => a[key] === b[key]);
}
