# Changelog

## 1.1.0 — 11 December 2026 — local release candidate

Release `1.1.0` hardens rapid and history navigation reliability and upgrades WebGL2 bloom and shader visuals:

- **Navigation reliability:** Added active `routeChange` / invalidated-session preemption in `Coordinator`, `route-notify` events for `pageshow` (bfcache + `back_forward` fallback), `popstate` (Back / Forward / in-app `router.back()`), and `navigation.currententrychange`, bfcache wake-up in `controller.content.ts`, scroll-restoration tolerance for `routeChange` geometry checks, extended `450 ms` compile headroom on route changes, and `handledOutgoings` / `tabs.onUpdated` cleanup so rapid consecutive clicks and Undo/Redo transitions do not skip or stall.
- **Shader & optical bloom polish:** Upgraded `SelectiveBloom` to a 9-tap dual-radius cross + diagonal kernel (zero extra VRAM) with a `gain <= 0.0005` identity bypass, added Doppler-beamed photon rings and ease-out arrival curves to Black Hole and Dimensional Rift with SDF/rim early-out optimization, and added prismatic crystal Fresnel glints to Reality Shatter.
- **Packaging & media:** Regenerated deterministic `portalfx-1.1.0-chrome.zip`, `site/privacy.html`, `apps/extension/public/privacy.html`, and store media under `assets/release/1.1.0/`.

## 1.0.0 — 10 December 2026 — local release candidate

Version bumped from `0.1.3-beta.1` to `1.0.0` with no `-beta` `version_name` suffix, regenerating `portalfx-1.0.0-chrome.zip`, `site/privacy.html`, `apps/extension/public/privacy.html`, and store assets under `assets/release/1.0.0/`. Public Chrome Web Store submission and manual retail/GPU sign-off remain pending.

## 0.1.3-beta.1 — 10 December 2026 — local pre-release candidate

This pre-release candidate is prepared locally after UI refinement, transition hardening, and Store doc alignment. It has not been submitted to or approved by the Chrome Web Store.

- Redesigned Cinematic Dark Studio workbench and extension popup (`@portalfx/ui`, Studio components, Popup) with asymmetric effect rail + live preview stage layout, layered `@layer base` styling, custom optical SVG portal mark and upgraded effect artwork, aligned selects/toolbar, tabular telemetry readouts, and strict lightweight chunk budgets.
- Fixed popup **Play on this page** failing to trigger on desktop Chrome due to `windows.onFocusChanged` epoch invalidation during popup closure; background now awaits popup close and window focus return before reading the current tab epoch.
- Removed the redundant **"PortalFX: open link in this tab"** context-menu item and the `contextMenus` manifest permission (`permissions` trimmed to `activeTab`, `scripting`, `storage`).
- Fixed duplicate `THREE.WARNING: Multiple instances of Three.js being imported.` across repeated SPA/document transitions by probing active `controllerDocs` before injecting `controller.js` and caching `playOverlay` via `rendererKey` (`overlay.js` injected at most once per active document).
- Added opt-in `<all_urls>` support for **All websites & URL path changes** and **Allow left-click snapshots**, automatic `origin + pathname` SPA/DOM route and Back/Forward transitions (ignoring query-parameter-only and `#hash` updates), relaxed clickable wrapper/base-href anchor checks, tuned transition durations (`>= 510 ms`), and `110 ms` popup-close capture settle timing.
- Updated `docs/PRIVACY_POLICY.md` (bundled `privacy.html` & `site/privacy.html`), `docs/permissions.md`, `docs/INSTALLATION.md`, Store disclosures/listing drafts, release media under `assets/release/0.1.3-beta.1/`, and release checklist.

## 0.1.0-beta.1 — 10 December 2026 — local candidate

This candidate is prepared locally. It has not been publicly released or approved by the Chrome Web Store.

- Three local WebGL effects: Black Hole, Dimensional Rift and Reality Shatter.
- Explicit toolbar/shortcut playback, a guarded same-tab link action and separately approved screenshot-free arrival reveals.
- Studio synthetic previews, local presets, bounded JSON import/export, per-site exclusions and capture/audio controls.
- Deterministic seeking, tracked cleanup, shader preparation and transparent quality fitting within the live overlay's 64 MiB ceiling.
- Original PNG extension icons, offline privacy policy, MIT project license and bundled dependency notices.
- Canonical ZIP packaging, build/ZIP hashes and installation/upgrade/disable/uninstall coverage.

Physical GPU frame targets and representative public-site retail Chrome smoke tests remain unsigned. No universal transitions, seamless cross-origin canvas, hardware FPS guarantee or store approval is claimed.

## 0.0.1 — internal development

Implementation and local validation through the automated Phase 6 hardening gates. The preserved built ZIP is an upgrade fixture, not evidence of a prior public release.
