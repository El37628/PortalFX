import { allowedUrl } from './policy';
import { pageEligible } from './page-guard';

export const leftClickBudgetMs = 700;

export function clickRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // getRandomValues also works on ordinary HTTP pages, where randomUUID may
  // be unavailable. Keep the same UUID v4 format required by the protocol.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// This deliberately supports a narrow subset of anchor semantics. Site-handled
// events win: listen during bubbling and never stop propagation or replay click.
export function eligibleAnchor(
  anchor: HTMLAnchorElement,
  respectReducedMotion: boolean,
  allSites = false,
): boolean {
  const target = allowedUrl(anchor.href);
  const source = allowedUrl(location.href);
  const effectiveTarget =
    anchor.getAttribute('target') ??
    document.querySelector('base[target]')?.getAttribute('target') ??
    '';
  const strictDenied = allSites
    ? anchor.matches('[download], [ping], [attributionsrc]') ||
      Boolean(anchor.closest('[contenteditable], [data-portalfx-skip]'))
    : anchor.matches('[download], [ping], [attributionsrc], [referrerpolicy], [onclick]') ||
      anchor.relList.contains('noreferrer') ||
      Boolean(
        anchor.closest(
          '[contenteditable], [onclick], [role="button"], [role="tab"], [data-portalfx-skip]',
        ),
      );
  return Boolean(
    source &&
    target &&
    !(source.origin === target.origin && source.pathname === target.pathname) &&
    anchor.isConnected &&
    anchor.getRootNode() === document &&
    (!effectiveTarget || effectiveTarget.toLowerCase() === '_self') &&
    !strictDenied &&
    pageEligible(undefined, respectReducedMotion),
  );
}

export function clickedAnchor(
  event: MouseEvent,
  respectReducedMotion: boolean,
  allSites = false,
): HTMLAnchorElement | undefined {
  if (
    !event.isTrusted ||
    !event.cancelable ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.detail === 0 ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  )
    return;
  const first = event.composedPath()[0];
  if (
    !(first instanceof Element) ||
    first.getRootNode() !== document ||
    first.closest('button, input, textarea, select')
  )
    return;
  const anchor = first.closest('a[href]');
  if (
    !(anchor instanceof HTMLAnchorElement) ||
    !eligibleAnchor(anchor, respectReducedMotion, allSites)
  )
    return;
  return anchor;
}
