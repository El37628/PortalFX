import { defineContentScript } from 'wxt/utils/define-content-script';

// Lightweight approved-site entrypoint. Three is injected only after worker checks.
export default defineContentScript({
  registration: 'runtime',
  runAt: 'document_start',
  main(ctx) {
    if (window !== window.top) return;
    const key = Symbol.for('portalfx.arrival-loader.v1');
    const world = globalThis as typeof globalThis & { [key]?: boolean };
    if (world[key]) return;
    world[key] = true;
    const createdAt = Date.now();
    let sent = false;
    const ready = () => {
      if (sent) return;
      sent = true;
      const navigation = performance.getEntriesByType('navigation')[0] as
        PerformanceNavigationTiming | undefined;
      if (navigation?.type === 'back_forward') return;
      if (
        Date.now() - createdAt < 10_000 &&
        !('prerendering' in document && document.prerendering === true) &&
        document.visibilityState === 'visible'
      )
        void chrome.runtime
          .sendMessage({ v: 1, type: 'arrival', createdAt })
          .catch(() => undefined);
    };
    if (document.readyState === 'loading')
      ctx.addEventListener(document, 'DOMContentLoaded', ready, { once: true });
    else ready();
    ctx.addEventListener(window, 'pageshow', (event) => {
      if (event.persisted) sent = true;
    });
  },
});
