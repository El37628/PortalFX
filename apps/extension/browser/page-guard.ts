import { allowedUrl, sameViewport, type Viewport } from './policy';

export function viewport(): Viewport {
  return {
    width: innerWidth,
    height: innerHeight,
    dpr: devicePixelRatio,
    scrollX,
    scrollY,
    scale: visualViewport?.scale ?? 1,
    offsetX: visualViewport?.offsetLeft ?? 0,
    offsetY: visualViewport?.offsetTop ?? 0,
  };
}

export function pageEligible(target?: string, respectReducedMotion = true): boolean {
  if (
    !allowedUrl(location.href) ||
    !['text/html', 'application/xhtml+xml'].includes(document.contentType) ||
    ('prerendering' in document && document.prerendering === true) ||
    document.visibilityState !== 'visible' ||
    document.fullscreenElement ||
    document.querySelector(':modal, dialog[open], [popover]:popover-open') ||
    document.querySelector(
      'input[type="password"], input[type="file"], input[autocomplete^="cc-"], input[autocomplete="one-time-code"], embed[type="application/pdf"], object[type="application/pdf"]',
    ) ||
    (respectReducedMotion && matchMedia('(prefers-reduced-motion: reduce)').matches)
  )
    return false;
  const active = document.activeElement;
  if (
    active instanceof HTMLElement &&
    (active.isContentEditable || active.matches('input, textarea, select, iframe'))
  )
    return false;
  if (target) {
    if (!allowedUrl(target)) return false;
    // Chrome supplies a URL, not the clicked node. Require a focused ordinary
    // anchor in this document; shadow/frame targets cannot borrow a duplicate
    // light-DOM URL to pass policy. Unidentifiable targets are skipped.
    if (
      !(active instanceof HTMLAnchorElement) ||
      active.getRootNode() !== document ||
      active.href !== target
    )
      return false;
    const anchors = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].filter(
      (a) => a.href === target,
    );
    if (
      !anchors.length ||
      anchors.some(
        (a) =>
          a.hasAttribute('download') ||
          a.isContentEditable ||
          a.closest('[contenteditable="true"]') ||
          (a.target && a.target !== '_self') ||
          a.hasAttribute('ping') ||
          a.hasAttribute('attributionsrc') ||
          a.hasAttribute('referrerpolicy'),
      )
    )
      return false;
  }
  return true;
}

export function viewportUnchanged(expected: Viewport): boolean {
  return sameViewport(expected, viewport());
}
