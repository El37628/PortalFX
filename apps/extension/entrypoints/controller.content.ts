import { defineContentScript } from 'wxt/utils/define-content-script';
import { contentMessageSchema } from '../browser/protocol';
import { routeKey } from '../browser/policy';
import { pageEligible, viewport, viewportUnchanged } from '../browser/page-guard';
import {
  controllerKey,
  rendererKey,
  type ControllerWorld,
  type PageController,
} from '../browser/controller';

// No renderer here: protect the document during capture and async injection.
export default defineContentScript({
  registration: 'runtime',
  main(ctx) {
    if (window !== window.top) return;
    const world = globalThis as ControllerWorld;
    if (world[controllerKey]) return;
    const seen = new Set<string>();
    let suspended = false;
    let current:
      | {
          id: string;
          abort: AbortController;
          timer: number;
          listeners: AbortController;
          observer: MutationObserver;
          expected: ReturnType<typeof viewport>;
          target?: string;
          route?: string;
          queryTraversal?: true;
          respectReducedMotion: boolean;
          expiresAt: number;
          played: boolean;
          renderAbort?: AbortController;
          renderStopped: boolean;
        }
      | undefined;
    const remember = (id: string) => {
      seen.add(id);
      if (seen.size > 64) seen.delete(seen.values().next().value!);
    };
    const stop = (notify: boolean) => {
      const owner = current;
      if (!owner) return;
      current = undefined;
      owner.abort.abort();
      owner.renderAbort?.abort();
      owner.listeners.abort();
      owner.observer.disconnect();
      clearTimeout(owner.timer);
      if (notify)
        void chrome.runtime
          .sendMessage({
            v: 1,
            type: 'session-cancelled',
            sessionId: owner.id,
          })
          .catch(() => undefined);
    };
    const previousRender = world[rendererKey];
    const controller: PageController = {
      ...(previousRender ? { render: previousRender } : {}),
      dispose: () => stop(false),
    };
    world[controllerKey] = controller;
    let arrivalPlayed = false;
    const listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0] = (
      raw: unknown,
      sender,
      respond,
    ) => {
      if (sender.id !== chrome.runtime.id || sender.tab) return;
      const parsed = contentMessageSchema.safeParse(raw);
      if (!parsed.success) return;
      const message = parsed.data;
      if (message.type === 'finish-render') {
        if (current?.id === message.sessionId) {
          current.renderStopped = true;
          current.renderAbort?.abort();
        }
        respond({ ok: true });
      } else if (message.type === 'cancel') {
        remember(message.sessionId);
        if (current?.id === message.sessionId) stop(false);
        respond({ ok: true });
      } else if (message.type === 'probe') {
        if (
          suspended &&
          document.visibilityState === 'visible' &&
          !('prerendering' in document && document.prerendering === true)
        )
          suspended = false;
        const respectReducedMotion =
          message.respectReducedMotion ?? current?.respectReducedMotion ?? true;
        respond(
          !suspended &&
            pageEligible(message.target ?? current?.target, respectReducedMotion) &&
            (message.sessionId
              ? current !== undefined &&
                message.sessionId === current.id &&
                !current.abort.signal.aborted &&
                (!current.route ||
                  routeKey(location.href, current.queryTraversal) === current.route) &&
                current.expiresAt > Date.now()
              : !current)
            ? {
                ok: true,
                href: location.href,
                viewport: viewport(),
                renderer: Boolean(controller.render ?? world[rendererKey]),
              }
            : { ok: false },
        );
      } else if (message.type === 'begin') {
        const respectReducedMotion = message.respectReducedMotion ?? true;
        const currentVp = viewport();
        const route = routeKey(message.routeHref, message.queryTraversal);
        const geometryOk = route
          ? currentVp.width === message.viewport.width &&
            currentVp.height === message.viewport.height &&
            currentVp.dpr === message.viewport.dpr &&
            currentVp.scale === message.viewport.scale
          : viewportUnchanged(message.viewport);
        if (
          suspended ||
          current ||
          seen.has(message.sessionId) ||
          message.expiresAt <= Date.now() ||
          message.expiresAt > Date.now() + 1500 ||
          !pageEligible(message.target, respectReducedMotion) ||
          (message.routeHref !== undefined &&
            (!route || routeKey(location.href, message.queryTraversal) !== route)) ||
          !geometryOk
        ) {
          respond({ ok: false });
          return;
        }
        remember(message.sessionId);
        const abort = new AbortController(),
          listeners = new AbortController();
        const cancel = () => stop(true);
        const observer = new MutationObserver(() => {
          if (!pageEligible(message.target, respectReducedMotion)) cancel();
        });
        current = {
          id: message.sessionId,
          abort,
          listeners,
          observer,
          expected: message.viewport,
          ...(message.target ? { target: message.target } : {}),
          ...(route ? { route } : {}),
          ...(message.queryTraversal ? { queryTraversal: true as const } : {}),
          respectReducedMotion,
          expiresAt: message.expiresAt,
          played: false,
          renderStopped: false,
          timer: window.setTimeout(cancel, message.expiresAt - Date.now()),
        };
        const options = { signal: listeners.signal, capture: true };
        const scrollEvents = route
          ? (['resize', 'blur', 'pagehide', 'compositionstart'] as const)
          : (['resize', 'scroll', 'blur', 'pagehide', 'compositionstart'] as const);
        for (const event of scrollEvents) window.addEventListener(event, cancel, options);
        for (const event of ['visibilitychange', 'fullscreenchange'])
          document.addEventListener(event, cancel, options);
        visualViewport?.addEventListener('resize', cancel, options);
        if (!route) visualViewport?.addEventListener('scroll', cancel, options);
        if (respectReducedMotion)
          matchMedia('(prefers-reduced-motion: reduce)').addEventListener(
            'change',
            cancel,
            options,
          );
        document.addEventListener(
          'keydown',
          (event) => {
            if (event.key === 'Escape' || event.isComposing) cancel();
          },
          options,
        );
        document.addEventListener(
          'focusin',
          () => {
            if (!pageEligible(message.target, respectReducedMotion)) cancel();
          },
          options,
        );
        document.addEventListener(
          'toggle',
          () => {
            if (!pageEligible(message.target, respectReducedMotion)) cancel();
          },
          options,
        );
        observer.observe(document, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['type', 'autocomplete', 'open', 'popover'],
        });
        respond({ ok: true });
      } else if (message.type === 'play') {
        const owner = current;
        const render = controller.render ?? world[rendererKey];
        if (render && !controller.render) controller.render = render;
        if (
          !owner ||
          owner.id !== message.sessionId ||
          owner.played ||
          suspended ||
          owner.expiresAt !== message.expiresAt ||
          owner.expiresAt <= Date.now() ||
          !pageEligible(owner.target, message.respectReducedMotion ?? owner.respectReducedMotion) ||
          (owner.route
            ? routeKey(location.href, owner.queryTraversal) !== owner.route
            : !viewportUnchanged(owner.expected)) ||
          (message.stage === 'arrival' &&
            ((!message.routeChange && arrivalPlayed) || message.pixels)) ||
          !render
        ) {
          delete message.pixels;
          respond({ outcome: 'cancelled', decodeMs: 0, compileMs: 0, firstFrameMs: 0 });
          return;
        }
        owner.played = true;
        owner.renderAbort = new AbortController();
        if (message.stage === 'arrival' && !message.routeChange) arrivalPlayed = true;
        void render(message, owner.renderAbort.signal)
          .then((result) => {
            if (result.outcome === 'cancelled' && !owner.renderStopped && current === owner)
              stop(true);
            respond(result);
          })
          .catch(() => respond({ outcome: 'failed', decodeMs: 0, compileMs: 0, firstFrameMs: 0 }))
          .finally(() => {
            delete message.pixels;
          });
        return true;
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    ctx.addEventListener(window, 'pagehide', () => {
      suspended = true;
      stop(true);
    });
    ctx.addEventListener(window, 'pageshow', () => {
      stop(false);
      suspended = false;
    });
    ctx.addEventListener(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible') suspended = false;
    });
    ctx.onInvalidated(() => {
      suspended = true;
      stop(false);
      chrome.runtime.onMessage.removeListener(listener);
      if (world[controllerKey] === controller) delete world[controllerKey];
    });
  },
});
