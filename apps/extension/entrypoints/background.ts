import { defineBackground } from 'wxt/utils/define-background';
import { z } from 'zod';
import {
  readPreferences as decodePreferences,
  isExcluded,
  applyPreferencesPatch,
  resolveEffectForOrigin,
} from '@portalfx/contracts/settings';
import type { EffectId } from '@portalfx/contracts';
import { Coordinator, type Invocation, type Source } from '../browser/coordinator';
import { allowedUrl, exactOriginPattern, routeKey, sameViewport } from '../browser/policy';
import {
  preferencesSchema,
  probeSchema,
  resultSchema,
  workerMessageSchema,
  type ActiveTabStatus,
  type ContentMessage,
  type Preferences,
} from '../browser/protocol';
import { CaptureGate, deadline, type Session } from '../browser/safety';
import { arrivalTicketMatches, arrivalTtlMs, freshArrival } from '../browser/arrival-policy';

const leaseSchema = z.strictObject({ lastAt: z.number().finite(), until: z.number().finite() });
const ackSchema = z.strictObject({ ok: z.literal(true) });

export default defineBackground(() => {
  let generation = 0;
  const epochs = new Map<number, number>();
  const epochFor = (tabId: number) => {
    if (!epochs.has(tabId)) epochs.set(tabId, ++generation);
    return epochs.get(tabId)!;
  };
  let lastResult: unknown = { outcome: 'idle' };
  const arrivalRuns = new Map<number, { documentId: string; sessionId: string }>();
  const controllerDocs = new Map<number, string>();
  const lastPlayedEffect = new Map<number, EffectId>();
  const handledOutgoings = new Map<number, { route?: string; at: number }>();
  const tabRoutes = new Map<number, string>();
  const pendingReloadRoutes = new Map<number, string>();
  const routeTransitions = new Map<
    number,
    {
      route: string;
      epoch: number;
      documentId?: string;
      direction?: 1 | -1;
      inProgress: boolean;
      started: boolean;
      queryRoute?: string;
    }
  >();
  const currentRouteTransition = (tabId: number) => {
    const transition = routeTransitions.get(tabId);
    return transition?.epoch === epochs.get(tabId) ? transition : undefined;
  };
  const allSitesLeftClickActive = async (): Promise<boolean> => {
    const stored = await chrome.storage.local.get(['leftClickAllSites']);
    const enabled = stored['leftClickAllSites'] !== false;
    return enabled && (await chrome.permissions.contains({ origins: ['<all_urls>'] }));
  };
  let preferenceWrites: Promise<unknown> = Promise.resolve();
  const loadPreferences = async (): Promise<Preferences> => {
    const { preferences } = await chrome.storage.local.get('preferences');
    return decodePreferences(preferences).value;
  };
  const readPreferences = async (): Promise<Preferences> => {
    await preferenceWrites.catch(() => undefined);
    return loadPreferences();
  };
  const updatePreferences = (update: (current: Preferences) => Preferences): Promise<unknown> => {
    preferenceWrites = preferenceWrites
      .catch(() => undefined)
      .then(async () => {
        const next = preferencesSchema.parse(update(await loadPreferences()));
        await chrome.storage.local.set({ preferences: next });
        return next;
      });
    return preferenceWrites;
  };
  // A restarted worker never replays an ambiguous handoff. Receipt/commit
  // metadata is short-lived and contains no pixels, paths or browsing history.
  const ready = chrome.storage.session
    .setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
    .then(async () => {
      const items = await chrome.storage.session.get(null);
      const stale = Object.entries(items)
        .filter(([key, value]) => {
          if (key.startsWith('arrivalTicket:')) return true;
          if (!key.startsWith('commit:') && !key.startsWith('arrival:')) return false;
          return (
            !value ||
            typeof value !== 'object' ||
            !('expiresAt' in value) ||
            !Number.isFinite(value.expiresAt) ||
            Number(value.expiresAt) <= Date.now()
          );
        })
        .map(([key]) => key);
      if (stale.length) await chrome.storage.session.remove(stale);
    });
  void ready.catch(() => undefined);
  const send = (
    source: Pick<Source, 'tabId' | 'documentId'>,
    message: ContentMessage,
  ): Promise<unknown> =>
    chrome.tabs.sendMessage(source.tabId, message, { documentId: source.documentId, frameId: 0 });
  const focused = async (
    tabId: number,
    windowId: number,
    allowPendingRoute?: string,
    queryTraversal = false,
  ): Promise<boolean> => {
    const [tab, window] = await Promise.all([chrome.tabs.get(tabId), chrome.windows.get(windowId)]);
    const pendingOk =
      !tab.pendingUrl ||
      (allowPendingRoute !== undefined &&
        routeKey(tab.pendingUrl, queryTraversal) === allowPendingRoute);
    return (
      tab.active &&
      tab.windowId === windowId &&
      window.focused === true &&
      !tab.incognito &&
      !tab.discarded &&
      pendingOk
    );
  };
  const inject = async (
    tabId: number,
    file: 'controller' | 'overlay' | 'left-click',
    documentId?: string,
  ) => {
    const injected = await chrome.scripting.executeScript({
      target: documentId ? { tabId, documentIds: [documentId] } : { tabId, frameIds: [0] },
      world: 'ISOLATED',
      files: [`content-scripts/${file}.js`],
    });
    const top = injected.find((frame) => frame.frameId === 0);
    if (documentId && top?.documentId !== documentId) throw new Error('Stale document');
    return top?.documentId;
  };
  const ensureControllerProbe = async (
    tabId: number,
    explicitDocumentId: string | undefined,
    respectReducedMotion: boolean,
    target?: string,
    injectDeadlineMs?: number,
  ) => {
    const probeMsg = {
      v: 1 as const,
      type: 'probe' as const,
      respectReducedMotion,
      ...(target ? { target } : {}),
    };
    const knownDocId = explicitDocumentId ?? controllerDocs.get(tabId);
    if (knownDocId) {
      const existing = await send({ tabId, documentId: knownDocId }, probeMsg).catch(
        () => undefined,
      );
      if (existing !== undefined) {
        controllerDocs.set(tabId, knownDocId);
        return { documentId: knownDocId, rawProbe: existing };
      }
    }
    const injectPromise = inject(tabId, 'controller', explicitDocumentId);
    const documentId =
      injectDeadlineMs !== undefined
        ? await deadline(injectPromise, injectDeadlineMs)
        : await injectPromise;
    if (!documentId) return undefined;
    controllerDocs.set(tabId, documentId);
    const rawProbe = await send({ tabId, documentId }, probeMsg);
    return { documentId, rawProbe };
  };
  const gate = new CaptureGate({
    async read() {
      await ready;
      const { captureLease } = await chrome.storage.session.get('captureLease');
      if (captureLease === undefined) return;
      return leaseSchema.parse(captureLease); // Corrupt state skips capture, never opens the gate.
    },
    async write(lease) {
      await chrome.storage.session.set({ captureLease: lease });
    },
  });
  const cancel = async (source: Pick<Source, 'tabId' | 'documentId'>, sessionId: string) => {
    await send(source, { v: 1, type: 'cancel', sessionId }).catch(() => undefined);
  };
  const leftClickAllowed = async (href: string, preferences: Preferences) => {
    const url = allowedUrl(href);
    const pattern = url && exactOriginPattern(url.origin);
    if (
      !url ||
      !pattern ||
      !preferences.enabled ||
      !preferences.leftClickEnabled ||
      isExcluded(href, preferences)
    )
      return false;
    if (
      preferences.leftClickOrigins.includes(url.origin) &&
      (await chrome.permissions.contains({ origins: [pattern] }))
    )
      return true;
    return allSitesLeftClickActive();
  };
  const pendingClick = async (
    source: Pick<Source, 'tabId' | 'documentId'>,
    click: NonNullable<Invocation['leftClick']>,
    target: string,
  ) =>
    ackSchema.safeParse(
      await send(source, { v: 1, type: 'left-click-check', requestId: click.requestId, target }),
    ).success;
  const valid = async (source: Source, sessionId: string) => {
    const preferences = await readPreferences();
    const allowPendingRoute = source.routeChange
      ? routeKey(source.href, source.queryTraversal)
      : undefined;
    if (
      source.epoch !== epochFor(source.tabId) ||
      !preferences.enabled ||
      (source.routeChange && !preferences.leftClickEnabled) ||
      isExcluded(source.href, preferences) ||
      !allowedUrl(source.href) ||
      !(await focused(source.tabId, source.windowId, allowPendingRoute, source.queryTraversal))
    )
      return false;
    if (
      source.leftClick &&
      (!(await leftClickAllowed(source.href, preferences)) ||
        !source.target ||
        !(await pendingClick(source, source.leftClick, source.target)))
    )
      return false;
    const tab = await chrome.tabs.get(source.tabId);
    const hrefMatches = source.routeChange
      ? routeKey(tab.url, source.queryTraversal) === routeKey(source.href, source.queryTraversal)
      : tab.url === source.href;
    if (!hrefMatches || (!source.leftClick && !source.routeChange && tab.status === 'loading'))
      return false;
    const checked = probeSchema.safeParse(
      await send(source, {
        v: 1,
        type: 'probe',
        sessionId,
        respectReducedMotion: preferences.respectReducedMotion,
      }),
    );
    return (
      checked.success &&
      (source.routeChange
        ? routeKey(checked.data.href, source.queryTraversal) ===
          routeKey(source.href, source.queryTraversal)
        : checked.data.href === source.href) &&
      (source.routeChange
        ? source.viewport.width === checked.data.viewport.width &&
          source.viewport.height === checked.data.viewport.height &&
          source.viewport.dpr === checked.data.viewport.dpr &&
          source.viewport.scale === checked.data.viewport.scale
        : sameViewport(source.viewport, checked.data.viewport)) &&
      source.epoch === epochFor(source.tabId)
    );
  };
  const coordinator = new Coordinator({
    async prepare(invocation) {
      await ready;
      const preferences = await readPreferences();
      const allowPendingRoute = invocation.routeChange
        ? routeKey(invocation.href, invocation.queryTraversal)
        : undefined;
      if (
        !preferences.enabled ||
        isExcluded(invocation.href, preferences) ||
        !allowedUrl(invocation.href) ||
        invocation.epoch !== epochFor(invocation.tabId) ||
        !(await focused(
          invocation.tabId,
          invocation.windowId,
          allowPendingRoute,
          invocation.queryTraversal,
        ))
      )
        return;
      if (
        invocation.leftClick &&
        (!(await leftClickAllowed(invocation.href, preferences)) ||
          !invocation.target ||
          !(await pendingClick(
            { tabId: invocation.tabId, documentId: invocation.leftClick.documentId },
            invocation.leftClick,
            invocation.target,
          )))
      )
        return;
      const target = invocation.leftClick ? undefined : invocation.target;
      const probed = await ensureControllerProbe(
        invocation.tabId,
        invocation.leftClick?.documentId ?? invocation.routeDocumentId,
        preferences.respectReducedMotion,
        target,
      );
      if (!probed || invocation.epoch !== epochFor(invocation.tabId)) return;
      const parsed = probeSchema.safeParse(probed.rawProbe);
      if (
        !parsed.success ||
        (invocation.routeChange
          ? routeKey(parsed.data.href, invocation.queryTraversal) !==
            routeKey(invocation.href, invocation.queryTraversal)
          : parsed.data.href !== invocation.href) ||
        invocation.epoch !== epochFor(invocation.tabId)
      )
        return;
      const transition = invocation.routeChange && currentRouteTransition(invocation.tabId);
      if (transition && transition.epoch === invocation.epoch)
        transition.documentId = probed.documentId;
      return {
        ...invocation,
        documentId: probed.documentId,
        viewport: parsed.data.viewport,
        ...(parsed.data.renderer ? { hasRenderer: true } : {}),
      };
    },
    async begin(source, sessionId, expiresAt) {
      const target = source.leftClick ? undefined : source.target;
      const preferences = await readPreferences();
      return ackSchema.safeParse(
        await send(source, {
          v: 1,
          type: 'begin',
          sessionId,
          expiresAt,
          viewport: source.viewport,
          respectReducedMotion: preferences.respectReducedMotion,
          ...(source.routeChange ? { routeHref: source.href } : {}),
          ...(source.queryTraversal ? { queryTraversal: true } : {}),
          ...(target ? { target } : {}),
        }),
      ).success;
    },
    valid,
    async capture(source, sessionId) {
      if (!(await readPreferences()).captureEnabled) return;
      if (source.leftClick || source.routeChange) {
        const { leftClickSnapshots } = await chrome.storage.local.get('leftClickSnapshots');
        if (
          leftClickSnapshots !== true ||
          !(await chrome.permissions.contains({ origins: ['<all_urls>'] }))
        )
          return;
      }
      return gate.capture(async () => {
        if (
          !(await valid(source, sessionId)) ||
          !(await focused(source.tabId, source.windowId)) ||
          source.epoch !== epochFor(source.tabId)
        )
          throw new Error('Stale capture');
        return chrome.tabs.captureVisibleTab(source.windowId, { format: 'png' });
      });
    },
    async play(source, sessionId, pixels, outgoing, expiresAt, prepareExpiresAt) {
      try {
        if (!(await valid(source, sessionId)) || Date.now() >= expiresAt)
          throw new Error('Stale playback');
        if (Date.now() >= prepareExpiresAt) throw new Error('Capture/prepare deadline');
        if (!source.hasRenderer) {
          await deadline(
            inject(source.tabId, 'overlay', source.documentId),
            Math.max(0, Math.min(prepareExpiresAt, expiresAt) - Date.now()),
          );
          if (!(await valid(source, sessionId)) || Date.now() >= expiresAt)
            throw new Error('Stale playback');
          if (Date.now() >= prepareExpiresAt) throw new Error('Capture/prepare deadline');
        }
        const preferences = await readPreferences();
        const effectId = resolveEffectForOrigin(
          source.href,
          preferences,
          lastPlayedEffect.get(source.tabId),
        );
        lastPlayedEffect.set(source.tabId, effectId);
        const params = preferences.effectParameters[effectId];
        const stage = outgoing ? 'outgoing' : source.routeChange ? 'arrival' : 'in-place';
        const durationMs =
          stage === 'outgoing'
            ? source.leftClick
              ? Math.max(510, Math.min(540, preferences.durationMs))
              : Math.max(350, Math.min(450, preferences.durationMs))
            : stage === 'arrival' && !source.routeChange
              ? 200
              : Math.max(520, Math.min(800, preferences.durationMs));
        const operation = send(source, {
          v: 1,
          type: 'play',
          sessionId,
          expiresAt,
          prepareExpiresAt,
          stage,
          ...(source.routeChange ? { routeChange: true } : {}),
          effectId,
          ...(source.originUv ? { originUv: source.originUv } : {}),
          ...(source.direction ? { direction: source.direction } : {}),
          quality: preferences.quality === 'auto' ? 'low' : preferences.quality,
          durationMs,
          respectReducedMotion: preferences.respectReducedMotion,
          ...(params ? { params } : {}),
          viewport: source.viewport,
          ...(pixels ? { pixels } : {}),
        });
        pixels = undefined;
        return resultSchema.parse(await operation);
      } finally {
        // Release even a source rejected before the send operation was created.
        // eslint-disable-next-line no-useless-assignment
        pixels = undefined;
      }
    },
    cancel,
    async stopEffect(source, sessionId) {
      await send(source, { v: 1, type: 'finish-render', sessionId });
    },
    async persistCommit(session: Session, source, target) {
      const preferences = await readPreferences();
      const origin = allowedUrl(target)?.origin;
      if (!origin || !(await valid(source, session.id))) throw new Error('Stale commit');
      const now = Date.now();
      await chrome.storage.session.set({
        [`commit:${session.tabId}`]: {
          sessionId: session.id,
          documentId: session.documentId,
          expiresAt: now + arrivalTtlMs,
        },
        [`arrivalTicket:${session.tabId}`]: {
          sessionId: session.id,
          sourceDocumentId: session.documentId,
          origin,
          effectId: lastPlayedEffect.get(session.tabId) ?? preferences.defaultEffect,
          createdAt: now,
          expiresAt: now + arrivalTtlMs,
        },
      });
    },
    async navigate(source, target) {
      if (!allowedUrl(target)) throw new Error('Invalid target');
      const targetRoute = routeKey(target);
      const record = { ...(targetRoute ? { route: targetRoute } : {}), at: Date.now() };
      if (source.leftClick) {
        handledOutgoings.set(source.tabId, record);
        if (
          !ackSchema.safeParse(
            await send(source, {
              v: 1,
              type: 'left-click-commit',
              requestId: source.leftClick.requestId,
              target,
            }),
          ).success
        ) {
          handledOutgoings.delete(source.tabId);
          throw new Error('Stale click');
        }
        return;
      }
      // Resolving this API means requested, never proof that a destination loaded.
      handledOutgoings.set(source.tabId, record);
      await chrome.tabs.update(source.tabId, { url: target });
    },
  });
  const cancelArrival = (tabId: number) => {
    const run = arrivalRuns.get(tabId);
    if (run) {
      void cancel({ tabId, documentId: run.documentId }, run.sessionId);
      arrivalRuns.delete(tabId);
    }
  };
  const invalidateTab = (tabId: number) => {
    epochs.set(tabId, ++generation);
    coordinator.cancel(tabId);
    cancelArrival(tabId);
  };
  const invalidate = () => {
    for (const tabId of epochs.keys()) invalidateTab(tabId);
  };
  const invoke = async (
    tab: chrome.tabs.Tab,
    target?: string,
    expectedEpoch = tab.id === undefined ? -1 : epochFor(tab.id),
    routeChange = false,
    routeDocumentId?: string,
    queryTraversal = false,
    direction?: 1 | -1,
  ) => {
    if (
      tab.id === undefined ||
      tab.incognito ||
      !allowedUrl(tab.url) ||
      (target !== undefined && !allowedUrl(target))
    ) {
      lastResult = { outcome: 'unsupported' };
      return;
    }
    const invocation: Invocation = {
      tabId: tab.id,
      windowId: tab.windowId,
      href: tab.url!,
      epoch: expectedEpoch,
      ...(direction ? { direction } : {}),
      ...(routeChange ? { routeChange: true } : {}),
      ...(routeDocumentId ? { routeDocumentId } : {}),
      ...(queryTraversal ? { queryTraversal: true } : {}),
      ...(target ? { target } : {}),
    };
    lastResult = await coordinator.run(invocation);
  };
  const triggerRouteEffect = async (
    tab: chrome.tabs.Tab,
    href: string | undefined = tab.url,
    documentId?: string,
    queryTraversal = false,
    direction?: 1 | -1,
  ) => {
    const tabId = tab.id;
    const route = routeKey(href);
    if (
      tabId === undefined ||
      tab.incognito ||
      !tab.active ||
      !href ||
      !route ||
      arrivalRuns.has(tabId)
    )
      return;
    const queryRoute = queryTraversal ? routeKey(href, true) : undefined;
    const existing = currentRouteTransition(tabId);
    if (existing?.route === route && (!queryRoute || existing.queryRoute === queryRoute)) {
      if (direction !== undefined && !existing.started && existing.inProgress)
        existing.direction = direction;
      if (!documentId || existing.documentId === documentId) return;
      // A tab-only notification can precede the restored document. Use its
      // identity immediately, or replace an attempt that never verified it.
      if (!existing.documentId && !existing.started && existing.inProgress) {
        existing.documentId = documentId;
        return;
      }
    }
    // Reserve this path before any asynchronous browser or permission checks.
    // Both browser and document notifications can report the same history entry.
    invalidateTab(tabId);
    const transition = {
      route,
      epoch: epochFor(tabId),
      inProgress: true,
      started: false,
      ...(direction !== undefined ? { direction } : {}),
      ...(queryRoute ? { queryRoute } : {}),
      ...(documentId ? { documentId } : {}),
    };
    routeTransitions.set(tabId, transition);
    try {
      await ready;
      const preferences = await readPreferences();
      if (
        !preferences.enabled ||
        !preferences.leftClickEnabled ||
        isExcluded(href, preferences) ||
        !(await allSitesLeftClickActive())
      )
        return;

      // currententrychange/popstate can arrive before the Tabs API reflects the
      // destination. Give metadata a bounded chance to catch up before probing.
      const until = performance.now() + 120;
      while (currentRouteTransition(tabId) === transition) {
        const freshTab = await chrome.tabs.get(tabId);
        if (!freshTab.active || freshTab.incognito || freshTab.discarded) return;
        if (routeKey(freshTab.url, queryTraversal) === (queryRoute ?? route)) {
          if (!arrivalRuns.has(tabId) && currentRouteTransition(tabId) === transition) {
            transition.started = true;
            await invoke(
              { ...freshTab, url: href },
              undefined,
              transition.epoch,
              true,
              transition.documentId,
              queryTraversal,
              transition.direction,
            );
          }
          return;
        }
        if (performance.now() >= until) return;
        await new Promise<void>((resolve) => setTimeout(resolve, 16));
      }
    } catch {
      // A closed tab or unavailable permission has no route to reveal.
    } finally {
      transition.inProgress = false;
    }
  };
  const reconcile = async () => {
    await ready;
    const preferences = await readPreferences();
    const allSitesLeftClick =
      preferences.enabled && preferences.leftClickEnabled && (await allSitesLeftClickActive());
    const excludedPatterns = [
      ...new Set(
        preferences.siteRules
          .filter((rule) => rule.excluded)
          .map((rule) => exactOriginPattern(rule.origin))
          .filter((value): value is string => Boolean(value)),
      ),
    ].sort();
    for (const feature of ['arrival', 'left-click'] as const) {
      const isGlobalLeftClick = feature === 'left-click' && allSitesLeftClick;
      const origins =
        feature === 'arrival' ? preferences.arrivalOrigins : preferences.leftClickOrigins;
      const permitted: string[] = [];
      if (isGlobalLeftClick) {
        permitted.push('http://*/*', 'https://*/*');
      } else {
        for (const origin of origins) {
          const pattern = exactOriginPattern(origin);
          if (
            preferences.enabled &&
            (feature === 'arrival' || preferences.leftClickEnabled) &&
            !isExcluded(origin, preferences) &&
            pattern &&
            (await chrome.permissions.contains({ origins: [pattern] }))
          )
            permitted.push(pattern);
        }
      }
      const patterns = [...new Set(permitted)].sort();
      const excludes = isGlobalLeftClick ? excludedPatterns : [];
      const old = (await chrome.scripting.getRegisteredContentScripts()).filter((script) =>
        script.id.startsWith(`portalfx-${feature}-`),
      );
      const id = `portalfx-${feature}-v1`;
      if (!(
        old.length === 1 &&
        old[0]!.id === id &&
        JSON.stringify([...(old[0]!.matches ?? [])].sort()) === JSON.stringify(patterns) &&
        JSON.stringify([...(old[0]!.excludeMatches ?? [])].sort()) === JSON.stringify(excludes)
      )) {
        if (old.length)
          await chrome.scripting.unregisterContentScripts({ ids: old.map((script) => script.id) });
        if (patterns.length)
          await chrome.scripting.registerContentScripts([
            {
              id,
              js: [`content-scripts/${feature}.js`],
              matches: patterns,
              ...(excludes.length ? { excludeMatches: excludes } : {}),
              allFrames: false,
              runAt: 'document_start',
              persistAcrossSessions: true,
              world: 'ISOLATED',
            },
          ]);
      }
    }
    // Registrations affect future documents. Refresh existing loaders as well;
    // inject only on approved source origins so the switch works without reload.
    for (const tab of await chrome.tabs.query({})) {
      if (tab.id === undefined) continue;
      if (!tab.incognito) {
        const rk = routeKey(tab.url);
        if (rk && !tabRoutes.has(tab.id)) tabRoutes.set(tab.id, rk);
      }
      try {
        await chrome.tabs.sendMessage(tab.id, { v: 1, type: 'left-click-refresh' }, { frameId: 0 });
      } catch {
        /* No loader in this document yet. */
      }
      if (!tab.incognito && allowedUrl(tab.url) && (await leftClickAllowed(tab.url!, preferences)))
        await inject(tab.id, 'left-click').catch(() => undefined);
    }
  };
  let registrationWork: Promise<unknown> = Promise.resolve();
  const queueReconcile = () => {
    registrationWork = registrationWork.catch(() => undefined).then(reconcile);
    return registrationWork;
  };
  const arrival = async (sender: chrome.runtime.MessageSender, createdAt: number) => {
    const tab = sender.tab;
    if (
      !tab ||
      tab.id === undefined ||
      tab.incognito ||
      sender.frameId !== 0 ||
      !sender.documentId ||
      (sender.documentLifecycle && sender.documentLifecycle !== 'active') ||
      !allowedUrl(sender.url) ||
      !freshArrival(createdAt)
    )
      return { ok: false };
    await ready;
    const tabId = tab.id,
      documentId = sender.documentId,
      href = sender.url!;
    const identity = { tabId, documentId },
      origin = new URL(href).origin;
    const preferences = await readPreferences(),
      pattern = exactOriginPattern(origin);
    if (
      !preferences.enabled ||
      isExcluded(href, preferences) ||
      !preferences.arrivalOrigins.includes(origin) ||
      !pattern ||
      !(await chrome.permissions.contains({ origins: [pattern] })) ||
      !(await focused(tabId, tab.windowId)) ||
      arrivalRuns.has(tabId)
    )
      return { ok: false };
    const sessionId = crypto.randomUUID(),
      arrivalEpoch = epochFor(tabId);
    arrivalRuns.set(tabId, { documentId, sessionId }); // Lock before any further await.
    const expiresAt = Date.now() + 500;
    const prepareExpiresAt = Date.now() + 250;
    try {
      const receiptKey = `arrival:${tabId}`,
        ticketKey = `arrivalTicket:${tabId}`;
      const metadata = await chrome.storage.session.get([receiptKey, ticketKey]);
      const receipt = metadata[receiptKey] as { documentId?: unknown } | undefined;
      if (receipt?.documentId === documentId) return { ok: false };
      const ticket = metadata[ticketKey];
      await chrome.storage.session.set({
        [receiptKey]: { documentId, expiresAt: Date.now() + 600_000 },
      });
      if (ticket !== undefined) {
        await chrome.storage.session.remove(ticketKey);
        if (!arrivalTicketMatches(ticket, origin)) return { ok: false };
      }
      const stillValid = async () => {
        const current = await readPreferences(),
          observed = await chrome.tabs.get(tabId);
        return (
          arrivalEpoch === epochFor(tabId) &&
          Date.now() < expiresAt &&
          freshArrival(createdAt) &&
          current.enabled &&
          !isExcluded(href, current) &&
          current.arrivalOrigins.includes(origin) &&
          observed.url === href &&
          (await chrome.permissions.contains({ origins: [pattern] })) &&
          (await focused(tabId, tab.windowId))
        );
      };
      if (!(await stillValid())) return { ok: false };
      const probed = await ensureControllerProbe(
        tabId,
        documentId,
        preferences.respectReducedMotion,
        undefined,
        Math.max(0, prepareExpiresAt - Date.now()),
      );
      if (!probed) return { ok: false };
      const probe = probeSchema.safeParse(probed.rawProbe);
      if (!probe.success || probe.data.href !== href || !(await stillValid())) return { ok: false };
      if (
        !ackSchema.safeParse(
          await send(identity, {
            v: 1,
            type: 'begin',
            sessionId,
            expiresAt,
            viewport: probe.data.viewport,
            respectReducedMotion: preferences.respectReducedMotion,
          }),
        ).success
      )
        return { ok: false };
      if (Date.now() >= prepareExpiresAt) return { ok: false };
      if (!probe.data.renderer)
        await deadline(
          inject(tabId, 'overlay', documentId),
          Math.max(0, prepareExpiresAt - Date.now()),
        );
      if (!(await stillValid())) return { ok: false };
      const effectId = arrivalTicketMatches(ticket, origin)
        ? ticket.effectId
        : resolveEffectForOrigin(href, preferences, lastPlayedEffect.get(tabId));
      lastPlayedEffect.set(tabId, effectId);
      const params = preferences.effectParameters[effectId];
      const played = resultSchema.parse(
        await deadline(
          send(identity, {
            v: 1,
            type: 'play',
            stage: 'arrival',
            sessionId,
            expiresAt,
            prepareExpiresAt,
            effectId,
            quality: preferences.quality === 'auto' ? 'low' : preferences.quality,
            respectReducedMotion: preferences.respectReducedMotion,
            ...(params ? { params } : {}),
            viewport: probe.data.viewport,
          }),
          Math.max(0, expiresAt - Date.now()),
        ),
      );
      return { ok: played.outcome === 'completed' };
    } finally {
      await deadline(cancel(identity, sessionId), 50).catch(() => undefined);
      if (arrivalRuns.get(tabId)?.sessionId === sessionId) arrivalRuns.delete(tabId);
    }
  };
  const computeActiveTabStatus = async (preferences: Preferences): Promise<ActiveTabStatus> => {
    const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    if (!tab || tab.incognito || !allowedUrl(tab.url)) {
      return { status: 'unsupported', arrivalAllowed: false };
    }
    const origin = new URL(tab.url!).origin;
    const pattern = exactOriginPattern(origin);
    const hasPermission = pattern
      ? await chrome.permissions.contains({ origins: [pattern] })
      : false;
    const arrivalAllowed = hasPermission && preferences.arrivalOrigins.includes(origin);
    if (!preferences.enabled) return { status: 'disabled', origin, arrivalAllowed };
    if (isExcluded(tab.url!, preferences)) return { status: 'excluded', origin, arrivalAllowed };
    if (arrivalAllowed) return { status: 'arrival-enabled', origin, arrivalAllowed: true };
    return { status: 'allowed', origin, arrivalAllowed: false };
  };
  // Register every listener synchronously. Bootstrap is awaited inside operations.
  chrome.action.onClicked.addListener((tab) => {
    void invoke(tab).catch(() => {
      lastResult = { outcome: 'failed' };
    });
  });
  chrome.commands.onCommand.addListener((command) => {
    if (command === 'play-current-page')
      void chrome.tabs
        .query({ active: true, currentWindow: true })
        .then((tabs) => {
          if (tabs[0]) return invoke(tabs[0]);
        })
        .catch(() => {
          lastResult = { outcome: 'failed' };
        });
  });
  const start = () => {
    void queueReconcile().catch(() => undefined);
  };
  chrome.runtime.onInstalled.addListener(start);
  chrome.runtime.onStartup.addListener(start);
  chrome.tabs.onActivated.addListener((info) => {
    invalidate();
    if (!tabRoutes.has(info.tabId))
      void chrome.tabs
        .get(info.tabId)
        .then((tab) => {
          const rk = !tab.incognito ? routeKey(tab.url) : undefined;
          if (rk) tabRoutes.set(info.tabId, rk);
        })
        .catch(() => undefined);
  });
  chrome.windows.onFocusChanged.addListener(invalidate);
  chrome.tabs.onRemoved.addListener((tabId) => {
    invalidateTab(tabId);
    epochs.delete(tabId);
    controllerDocs.delete(tabId);
    lastPlayedEffect.delete(tabId);
    tabRoutes.delete(tabId);
    pendingReloadRoutes.delete(tabId);
    routeTransitions.delete(tabId);
    handledOutgoings.delete(tabId);
    void chrome.storage.session.remove([
      `commit:${tabId}`,
      `arrival:${tabId}`,
      `arrivalTicket:${tabId}`,
    ]);
  });
  chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (tab.incognito) {
      tabRoutes.delete(tabId);
      pendingReloadRoutes.delete(tabId);
      routeTransitions.delete(tabId);
      handledOutgoings.delete(tabId);
      return;
    }
    const transition = currentRouteTransition(tabId);
    const reportedRoute = routeKey(change.url ?? tab.url);
    if (change.status === 'loading' || change.discarded) invalidateTab(tabId);
    else if (change.url) {
      if (transition?.route === reportedRoute && transition) {
        // This update belongs to the reserved path, possibly with new query
        // parameters. Explicit sessions still require the exact URL.
        coordinator.cancelNonRoute(tabId);
        cancelArrival(tabId);
      } else invalidateTab(tabId);
    }
    const handled = handledOutgoings.get(tabId);
    const freshHandled = handled !== undefined && Date.now() - handled.at < 2500;
    const isHandledRoute = (route?: string) =>
      freshHandled && (handled.route === undefined || route === handled.route);
    if (change.url || change.status === 'loading') {
      const prevRoute = tabRoutes.get(tabId);
      const nextRoute = routeKey(change.url ?? tab.url);
      if (nextRoute) tabRoutes.set(tabId, nextRoute);
      else tabRoutes.delete(tabId);
      if (freshHandled && handled.route && nextRoute && nextRoute !== handled.route)
        handledOutgoings.delete(tabId);
      if (isHandledRoute(nextRoute)) {
        pendingReloadRoutes.delete(tabId);
      } else if (prevRoute && nextRoute && prevRoute !== nextRoute) {
        if (change.status === 'loading' || tab.status === 'loading')
          pendingReloadRoutes.set(tabId, nextRoute);
        else {
          pendingReloadRoutes.delete(tabId);
          void triggerRouteEffect(tab);
        }
      } else if (
        change.status === 'loading' &&
        nextRoute &&
        transition?.inProgress &&
        transition.route === nextRoute
      ) {
        pendingReloadRoutes.set(tabId, nextRoute);
      }
    }
    if (change.status === 'complete') {
      const prevRoute = tabRoutes.get(tabId);
      const pendingRoute = pendingReloadRoutes.get(tabId);
      pendingReloadRoutes.delete(tabId);
      const finalRoute = routeKey(tab.url);
      if (finalRoute) tabRoutes.set(tabId, finalRoute);
      if (
        !isHandledRoute(finalRoute) &&
        finalRoute &&
        ((pendingRoute && finalRoute === pendingRoute) || (prevRoute && prevRoute !== finalRoute))
      )
        void triggerRouteEffect(tab);
      if (freshHandled) handledOutgoings.delete(tabId);
    }
  });
  chrome.tabs.onReplaced.addListener((added, removed) => {
    invalidateTab(removed);
    epochs.delete(removed);
    controllerDocs.delete(removed);
    lastPlayedEffect.delete(removed);
    tabRoutes.delete(removed);
    pendingReloadRoutes.delete(removed);
    routeTransitions.delete(removed);
    handledOutgoings.delete(removed);
    invalidateTab(added);
    void chrome.storage.session.remove([
      `commit:${removed}`,
      `arrival:${removed}`,
      `arrivalTicket:${removed}`,
    ]);
  });
  chrome.permissions.onRemoved.addListener(() => {
    invalidate();
    void queueReconcile().catch(() => undefined);
  });
  chrome.permissions.onAdded.addListener((permissions) => {
    if (permissions.origins?.includes('<all_urls>')) {
      void (async () => {
        await ready;
        const stored = await chrome.storage.local.get(['leftClickSnapshots', 'leftClickAllSites']);
        const next: Record<string, boolean> = {};
        if (stored['leftClickSnapshots'] !== false) next['leftClickSnapshots'] = true;
        if (stored['leftClickAllSites'] !== false) next['leftClickAllSites'] = true;
        if (Object.keys(next).length) await chrome.storage.local.set(next);
        await updatePreferences((current) =>
          current.leftClickEnabled ? current : { ...current, leftClickEnabled: true },
        );
        await queueReconcile();
      })().catch(() => undefined);
      return;
    }
    void queueReconcile().catch(() => undefined);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (
      area === 'local' &&
      (changes['preferences'] || changes['leftClickAllSites'] || changes['leftClickSnapshots'])
    ) {
      invalidate();
      void queueReconcile().catch(() => undefined);
    }
  });
  chrome.runtime.onMessage.addListener((raw: unknown, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    const parsed = workerMessageSchema.safeParse(raw);
    if (!parsed.success) return;
    const message = parsed.data;
    if (message.type === 'left-click-config' || message.type === 'left-click') {
      void (async () => {
        await ready;
        const tab = sender.tab,
          senderUrl = sender.url,
          href =
            tab?.url && senderUrl && allowedUrl(tab.url)?.origin === allowedUrl(senderUrl)?.origin
              ? tab.url
              : senderUrl;
        if (
          !tab ||
          tab.id === undefined ||
          tab.incognito ||
          sender.frameId !== 0 ||
          !sender.documentId ||
          !senderUrl ||
          !allowedUrl(senderUrl) ||
          !href ||
          !allowedUrl(href)
        )
          return { enabled: false, cancelled: true };
        const preferences = await readPreferences();
        const enabled = await leftClickAllowed(href, preferences);
        if (message.type === 'left-click-config')
          return {
            enabled,
            respectReducedMotion: preferences.respectReducedMotion,
            allSites: await allSitesLeftClickActive(),
          };
        const age = Date.now() - message.createdAt;
        if (!enabled || age < 0 || age > 780 || !allowedUrl(message.target)) return { ok: false };
        lastResult = await coordinator.run({
          tabId: tab.id,
          windowId: tab.windowId,
          href,
          target: message.target,
          epoch: epochFor(tab.id),
          ...(message.originUv ? { originUv: message.originUv } : {}),
          leftClick: {
            requestId: message.requestId,
            documentId: sender.documentId,
            createdAt: message.createdAt,
          },
        });
        // Chrome activation can precede the source's visibility/blur event.
        // A definite browser identity loss cancels the held GET immediately.
        return { ok: true, cancelled: !(await focused(tab.id, tab.windowId)) };
      })()
        .then(respond)
        .catch(() => respond({ ok: false }));
      return true;
    }
    if (message.type === 'arrival') {
      void arrival(sender, message.createdAt)
        .then(respond)
        .catch(() => respond({ ok: false }));
      return true;
    }
    if (message.type === 'route-notify') {
      void (async () => {
        await ready;
        const tab = sender.tab;
        const nextRoute = routeKey(message.href);
        if (
          !tab ||
          tab.id === undefined ||
          tab.incognito ||
          !tab.active ||
          sender.frameId !== 0 ||
          !sender.documentId ||
          sender.documentLifecycle !== 'active' ||
          !nextRoute ||
          (message.queryTraversal && message.reason !== 'popstate') ||
          allowedUrl(sender.url)?.origin !== allowedUrl(message.href)?.origin
        )
          return { ok: false };
        const tabId = tab.id;
        if (message.reason !== 'navigation') handledOutgoings.delete(tabId);
        tabRoutes.set(tabId, nextRoute);
        pendingReloadRoutes.delete(tabId);
        void triggerRouteEffect(
          tab,
          message.href,
          sender.documentId,
          message.queryTraversal,
          message.direction,
        );
        return { ok: true };
      })()
        .then(respond)
        .catch(() => respond({ ok: false }));
      return true;
    }
    if (message.type === 'session-cancelled') {
      if (sender.tab?.id !== undefined && sender.frameId === 0 && sender.documentId)
        coordinator.cancelSession(sender.tab.id, sender.documentId, message.sessionId);
      respond({ ok: true });
      return;
    }
    const isOptions = sender.url === chrome.runtime.getURL('options.html'),
      isPopup = sender.url === chrome.runtime.getURL('popup.html');
    if ((!isOptions && !isPopup) || (sender.frameId !== undefined && sender.frameId !== 0)) return;
    if (
      !isOptions &&
      (message.type === 'arrival-rule' || (message.type === 'settings' && message.patch.siteRules))
    )
      return;
    void (async () => {
      await ready;
      if (message.type === 'configure' || message.type === 'settings') {
        invalidate();
        await updatePreferences((current) =>
          message.type === 'configure'
            ? { ...current, enabled: message.enabled }
            : applyPreferencesPatch(current, message.patch),
        );
        await queueReconcile();
      } else if (message.type === 'play-current') {
        if (!isPopup) return { ok: false };
        const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
        if (!tab || tab.id === undefined || tab.incognito || !allowedUrl(tab.url))
          return { ok: false };
        const expectedTabId = tab.id;
        const expectedWindowId = tab.windowId;
        const expectedUrl = tab.url!;
        void (async () => {
          const deadlineAt = Date.now() + 500;
          while (Date.now() < deadlineAt) {
            const [popups, win] = await Promise.all([
              chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.POPUP] }),
              chrome.windows.get(expectedWindowId),
            ]);
            if (popups.length === 0 && win.focused === true) break;
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          await new Promise((resolve) => setTimeout(resolve, 40));
          const freshTab = await chrome.tabs.get(expectedTabId);
          if (
            !freshTab ||
            freshTab.id === undefined ||
            !freshTab.active ||
            freshTab.windowId !== expectedWindowId ||
            freshTab.url !== expectedUrl
          )
            return;
          const freshEpoch = epochFor(freshTab.id);
          await invoke(freshTab, undefined, freshEpoch);
        })().catch(() => {
          lastResult = { outcome: 'failed' };
        });
      } else if (message.type === 'arrival-rule' || message.type === 'left-click-rule') {
        const pattern = exactOriginPattern(message.origin);
        if (
          !pattern ||
          new URL(message.origin).origin !== message.origin ||
          (message.enabled && !(await chrome.permissions.contains({ origins: [pattern] })))
        )
          return { ok: false };
        if (isPopup && message.type === 'left-click-rule') {
          const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
          if (!tab || tab.incognito || allowedUrl(tab.url)?.origin !== message.origin)
            return { ok: false };
        }
        invalidate();
        const field = message.type === 'arrival-rule' ? 'arrivalOrigins' : 'leftClickOrigins';
        await updatePreferences((current) => ({
          ...current,
          [field]: message.enabled
            ? [...new Set([...current[field], message.origin])]
            : current[field].filter((origin) => origin !== message.origin),
        }));
        await queueReconcile();
      } else if (message.type === 'set-current-site-excluded') {
        const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
        const parsedUrl = tab && !tab.incognito ? allowedUrl(tab.url) : undefined;
        if (!parsedUrl) return { ok: false };
        invalidate();
        const origin = parsedUrl.origin;
        await updatePreferences((current) => {
          const rest = current.siteRules.filter((rule) => rule.origin !== origin);
          return {
            ...current,
            siteRules: message.excluded ? [...rest, { origin, excluded: true }] : rest,
          };
        });
        await queueReconcile();
      } else if (message.type === 'reconcile') await queueReconcile();
      const preferences = await readPreferences();
      return {
        ok: true,
        preferences,
        lastResult,
        ...(isPopup ? { activeTab: await computeActiveTabStatus(preferences) } : {}),
      };
    })()
      .then(respond)
      .catch(() => respond({ ok: false }));
    return true;
  });
  start();
});
