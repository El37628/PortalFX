# Changelog

## 1.3.0 — 12 December 2026 — local release candidate

Release `1.3.0` redesigns PortalFX Studio and the toolbar popup into an approachable, consumer-friendly interface without sacrificing developer controls:

- **Interactive 3-step Quick Tour:** Added a tabbed guided tour (`01 Pick & preview`, `02 How it plays`, `03 Make it yours`) with a direct **Try live preview** trigger and a **Quick tour** button in the top bar to reopen anytime.
- **Instant live preview feedback & Quick Styles:** Adjusting any effect slider, toggle, or palette in Studio now automatically reveals the updated transition at peak impact, paired with 1-click **Quick styles** pills, `0%–100%` slider badges (`Subtle` ↔ `Strong`), and a **Play animation** button.
- **Plain-English copy & collapsed developer panels:** Rewrote technical parameter labels (`Horizon radius` → `Center size`, `Chroma shift` → `Color split`, `Caustics` → `Water shimmer`, `Duration` → `Animation speed` in seconds, etc.), organized presets cleanly per effect with a filter toggle, moved JSON import/export, preview phase/sharpness/VRAM stats, per-origin left-click forms, arrival grants, and runtime diagnostics into collapsible advanced drawers, and simplified Popup terminology (`Graphics: Auto / Fast / Balanced / Ultra`, `Sound effects`).
- **Timeline-synchronized progressive page reveals:** Fixed `SelectiveBloom` premultiplied alpha compositing and upgraded `arrival` shaders & fracture physics across all six effects so page content stays 100% concealed ahead of the CG frontier, opens smoothly along the animation timeline without dark shadowed bleed-through, and keeps Studio's `Arrival reveal` preview over the sample page underlay.
- **Microsoft Edge MV3 target & assets:** Added WXT `edge-mv3` build (`pnpm build:edge`, `pnpm package:edge`, `pnpm package:all`), `microsoftedge.microsoft.com/addons` & `edge://` policy guards, browser-neutral Studio copy, `300×300` Edge Add-ons store logo (`store-logo-300.png`), Edge ZIP install E2E verification, and reproducible `portalfx-1.3.0-edge.zip` verification.
- **Packaging & media:** Built deterministic `portalfx-1.3.0-chrome.zip` and `portalfx-1.3.0-edge.zip`, synchronized `site/privacy.html` & `apps/extension/public/privacy.html`, and updated store media under `assets/release/1.3.0/`.

## 1.2.0 — 11 December 2026 — local release candidate

Release `1.2.0` delivers Phase 8 expansions (#1–#4) alongside an upgraded 6-effect Studio gallery and local release package:

- **Three new WebGL2 flagship effects & audio profiles:** Added **Cyber Glitch** (`cyber-glitch`), **Ember Burn** (`ember-burn`), and **Liquid Mercury** (`liquid-mercury`) alongside Black Hole, Dimensional Rift, and Reality Shatter, each with deterministic `t = 0` identity preservation, bounded parameter schemas, two starter presets (12 total), Studio SVG artwork, and synchronized local Web Audio cues.
- **Click-origin focal targeting (`originUv`) & directional history cues:** Left-click navigation now passes normalized viewport coordinates (`originUv`) of the clicked link directly into shaders instead of always centering at `[0.5, 0.5]`. All six effects also respond to history traversal `direction` (`-1` for Back / Undo vs `1` for Forward / Redo) via the Navigation API index tracking.
- **Shuffle mode & per-site favorite effects:** Added **Shuffle effects** (Popup & Studio Settings) and **Per-site favorite effect** pinning in `siteRules` (`resolveEffectForOrigin`), allowing pinned domains to override Shuffle and the global default effect.
- **Cinematic renderer & hero shader upgrades:** Upgraded `SelectiveBloom` to a half/quarter-res Dual-Kawase pyramid (`bloomMemoryBytes` budget-accounted within 64 MiB), horizontal anamorphic peak streaks, filmic highlight rolloff preserving `[0..1]` UI colors, focal origin vignette, and dark-void anti-banding dither; added analytical studio softbox reflections (`liquid-mercury`), studio-strip shard glints and sharper perimeter fracture cracks (`reality-shatter`), hotter ISCO Doppler ring and focal push (`black-hole`), 3-layer parallax cosmic interior (`dimensional-rift`), singe shadows, domain-warped charcoal veins, and foreground bokeh sparks (`ember-burn`), macro block tears + phosphor micro-grille (`cyber-glitch`), and deeper sub-bass impact audio cues.
- **Packaging & media:** Generated deterministic `portalfx-1.2.0-chrome.zip`, synchronized `site/privacy.html` & `apps/extension/public/privacy.html`, and store media under `assets/release/1.2.0/`.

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
