import { defineContentScript } from 'wxt/utils/define-content-script';
import {
  clickRequestId,
  clickedAnchor,
  eligibleAnchor,
  leftClickBudgetMs,
} from '../browser/left-click';
import { controllerKey, type ControllerWorld } from '../browser/controller';
import { routeKey } from '../browser/policy';

export default defineContentScript({
  registration: 'runtime',
  runAt: 'document_start',
  main(ctx) {
    if (window !== window.top) return;
    const key = Symbol.for('portalfx.left-click.v1');
    const world = globalThis as typeof globalThis & { [key]?: boolean };
    if (world[key]) return;
    world[key] = true;
    let enabled = false,
      respectReducedMotion = true,
      allSites = false,
      refreshId = 0,
      lastHref = location.href,
      backForwardNotified = false;
    let pending:
      | {
          id: string;
          href: string;
          target: string;
          anchor: HTMLAnchorElement;
          timer: ReturnType<typeof setTimeout>;
          expiresAt: number;
        }
      | undefined;
    const stop = () => {
      if (!pending) return;
      clearTimeout(pending.timer);
      pending = undefined;
      (globalThis as ControllerWorld)[controllerKey]?.dispose();
    };
    const valid = () =>
      Boolean(
        pending &&
        location.href === pending.href &&
        document.hasFocus() &&
        document.visibilityState === 'visible' &&
        pending.anchor.href === pending.target &&
        eligibleAnchor(pending.anchor, respectReducedMotion, allSites),
      );
    const navigate = () => {
      if (!valid() || !pending) {
        stop();
        return false;
      }
      const target = pending.target;
      stop(); // Settle before navigation; neither a timeout nor a late commit can repeat it.
      location.assign(target);
      return true;
    };
    type RouteReason = 'bfcache' | 'popstate' | 'back-forward' | 'navigation';
    let routeNotice:
      | {
          href: string;
          reason: RouteReason;
          queryTraversal: boolean;
          direction: 1 | -1;
          expiresAt: number;
        }
      | undefined;
    let routeTimer: number | undefined;
    const navigationApi = (
      globalThis as typeof globalThis & {
        navigation?: {
          currentEntry?: { index?: number };
          entries?: () => readonly unknown[];
          addEventListener(
            type: string,
            listener: (event: Event & { navigationType?: string }) => void,
            options?: AddEventListenerOptions,
          ): void;
        };
      }
    ).navigation;
    let lastNavIndex = navigationApi?.currentEntry?.index;
    const scheduleRouteNotice = () => {
      if (!routeNotice || routeTimer !== undefined) return;
      // History updates can precede the site's popstate handler and scroll
      // restoration. Report the destination after that browser task finishes.
      routeTimer = window.setTimeout(() => {
        routeTimer = undefined;
        const notice = routeNotice;
        if (!notice) return;
        if (Date.now() >= notice.expiresAt || routeKey(notice.href) !== routeKey(location.href)) {
          routeNotice = undefined;
          return;
        }
        if (
          !enabled ||
          !allSites ||
          document.readyState === 'loading' ||
          document.visibilityState !== 'visible'
        )
          return;
        routeNotice = undefined;
        void chrome.runtime
          .sendMessage({
            v: 1,
            type: 'route-notify',
            reason: notice.reason,
            href: location.href,
            direction: notice.direction,
            ...(notice.queryTraversal ? { queryTraversal: true } : {}),
          })
          .catch(() => undefined);
      }, 0);
    };
    const notifyRoute = (reason: RouteReason, force = false) => {
      const href = location.href;
      const next = routeKey(href);
      const previous = routeKey(lastHref);
      const queryTraversal =
        reason === 'popstate' &&
        next === previous &&
        routeKey(href, true) !== routeKey(lastHref, true);
      const currentIndex = navigationApi?.currentEntry?.index;
      let direction: 1 | -1 = 1;
      if (currentIndex !== undefined && lastNavIndex !== undefined && currentIndex !== lastNavIndex)
        direction = currentIndex < lastNavIndex ? -1 : 1;
      else if (reason === 'back-forward' || reason === 'bfcache') {
        const entryCount = navigationApi?.entries?.().length ?? 0;
        if (currentIndex !== undefined && entryCount > 1 && currentIndex < entryCount - 1)
          direction = -1;
      }
      if (currentIndex !== undefined) lastNavIndex = currentIndex;
      lastHref = href;
      if (!next || (!force && next === previous && !queryTraversal)) return;
      stop();
      routeNotice = { href, reason, queryTraversal, direction, expiresAt: Date.now() + 500 };
      scheduleRouteNotice();
    };
    const refresh = async () => {
      const id = ++refreshId;
      enabled = false;
      // Disabling or changing configuration restores the intercepted GET when
      // its source is still valid. Escape/blur/pagehide explicitly cancel it.
      if (pending) navigate();
      try {
        const config: unknown = await chrome.runtime.sendMessage({
          v: 1,
          type: 'left-click-config',
        });
        if (
          id !== refreshId ||
          !config ||
          typeof config !== 'object' ||
          !('enabled' in config) ||
          !('respectReducedMotion' in config)
        )
          return;
        enabled = config.enabled === true;
        respectReducedMotion = config.respectReducedMotion !== false;
        allSites = 'allSites' in config && config.allSites === true;
        if (enabled && allSites && !backForwardNotified) {
          const navEntry = performance.getEntriesByType('navigation')[0] as
            PerformanceNavigationTiming | undefined;
          if (navEntry?.type === 'back_forward') {
            backForwardNotified = true;
            if (!routeNotice) notifyRoute('back-forward', true);
          }
        }
        scheduleRouteNotice();
      } catch {
        enabled = false;
        allSites = false;
      }
    };
    const listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0] = (
      raw: unknown,
      sender,
      respond,
    ) => {
      if (
        sender.id !== chrome.runtime.id ||
        sender.tab ||
        !raw ||
        typeof raw !== 'object' ||
        !('v' in raw) ||
        raw.v !== 1 ||
        !('type' in raw)
      )
        return;
      if (raw.type === 'left-click-refresh') {
        void refresh().then(() => respond({ ok: true }));
        return true;
      }
      if (raw.type !== 'left-click-check' && raw.type !== 'left-click-commit') return;
      if (
        !pending ||
        !('requestId' in raw) ||
        raw.requestId !== pending.id ||
        !('target' in raw) ||
        raw.target !== pending.target ||
        Date.now() >= pending.expiresAt ||
        !valid()
      ) {
        respond({ ok: false });
        return;
      }
      respond({ ok: raw.type === 'left-click-check' ? true : navigate() });
    };
    chrome.runtime.onMessage.addListener(listener);
    ctx.addEventListener(window, 'click', (event) => {
      // A second click cancels the held intent and keeps its own native action.
      if (pending) {
        stop();
        return;
      }
      if (!enabled || !document.hasFocus()) return;
      const anchor = clickedAnchor(event, respectReducedMotion, allSites);
      if (!anchor) return;
      const id = clickRequestId(),
        createdAt = Date.now();
      const clampUv = (value: number) => Math.max(0.05, Math.min(0.95, value));
      const hasCoords = event.clientX !== 0 || event.clientY !== 0;
      const originUv: [number, number] = hasCoords
        ? [
            clampUv(event.clientX / Math.max(1, innerWidth)),
            clampUv(1 - event.clientY / Math.max(1, innerHeight)),
          ]
        : [0.5, 0.5];
      event.preventDefault();
      pending = {
        id,
        href: location.href,
        target: anchor.href,
        anchor,
        expiresAt: createdAt + leftClickBudgetMs,
        timer: setTimeout(navigate, leftClickBudgetMs),
      };
      void chrome.runtime
        .sendMessage({
          v: 1,
          type: 'left-click',
          requestId: id,
          target: anchor.href,
          createdAt,
          originUv,
        })
        .then((response: unknown) => {
          if (pending?.id !== id) return;
          if (
            response &&
            typeof response === 'object' &&
            'cancelled' in response &&
            response.cancelled === true
          )
            stop();
          else navigate();
        })
        .catch(() => {
          if (pending?.id === id) navigate();
        });
    });
    ctx.addEventListener(window, 'keydown', (event) => {
      if (event.key === 'Escape') {
        stop();
        routeNotice = undefined;
      }
    });
    for (const type of ['blur', 'hashchange', 'scroll', 'resize', 'compositionstart'] as const)
      ctx.addEventListener(window, type, stop);
    ctx.addEventListener(window, 'pagehide', () => {
      stop();
      routeNotice = undefined;
    });
    ctx.addEventListener(window, 'popstate', (event) => {
      if (!event.isTrusted) return;
      stop();
      notifyRoute('popstate');
    });
    const navListeners = new AbortController();
    navigationApi?.addEventListener(
      'currententrychange',
      (event) => {
        if (!event.isTrusted) return;
        notifyRoute(event.navigationType === 'traverse' ? 'popstate' : 'navigation');
      },
      { signal: navListeners.signal },
    );
    ctx.addEventListener(matchMedia('(prefers-reduced-motion: reduce)'), 'change', () => {
      if (respectReducedMotion) stop();
    });
    ctx.addEventListener(document, 'DOMContentLoaded', scheduleRouteNotice, { once: true });
    ctx.addEventListener(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible') scheduleRouteNotice();
      else stop();
    });
    ctx.addEventListener(window, 'pageshow', (event) => {
      stop();
      if (event.persisted) {
        backForwardNotified = true;
        notifyRoute('bfcache', true);
      }
      void refresh();
    });
    ctx.onInvalidated(() => {
      if (pending) navigate();
      enabled = false;
      ++refreshId;
      routeNotice = undefined;
      clearTimeout(routeTimer);
      navListeners.abort();
      chrome.runtime.onMessage.removeListener(listener);
      delete world[key];
    });
    void refresh();
  },
});
