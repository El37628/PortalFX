# Phase 5 Report — Studio and customization

## 1. Implemented features and files changed

- **Contracts (`v3` preferences, starter presets, preset import/export, active-tab status):**
  - Updated [effects.ts](file:///home/findteam/portalfx/packages/contracts/src/effects.ts) with `Preset`, `MAX_PRESET_BYTES` (`65536`), `starterPresets` (2 presets per flagship effect), `exportPresetJson`, and `parseImportedPreset` (strict schema validation and 64 KiB cap).
  - Updated [settings.ts](file:///home/findteam/portalfx/packages/contracts/src/settings.ts) to `schemaVersion: 3` adding `savedPresets` (up to 32) and `onboardingDismissed`, extending `settingsPatchSchema` / `applyPreferencesPatch`, and migrating both `schemaVersion: 1` and `schemaVersion: 2` payloads to `v3` without re-enabling disabled state.
  - Updated [protocol.ts](file:///home/findteam/portalfx/packages/contracts/src/protocol.ts) with `activeTabStatusSchema`, `set-current-site-excluded` worker message, optional `durationMs` (`100..3000`) on `play`, and optional `respectReducedMotion` on `probe` / `begin` / `play`.
- **UI primitives and static SVG artwork:**
  - Updated [index.tsx](file:///home/findteam/portalfx/packages/ui/src/index.tsx) with `EffectThumbnail` static vector artwork (`black-hole`, `dimensional-rift`, `reality-shatter`) and `variant` support on `Badge`.
- **Extension controller, worker, and lazy WebGL Studio preview:**
  - Updated [package.json](file:///home/findteam/portalfx/apps/extension/package.json) and `pnpm-lock.yaml` to link `@portalfx/audio` into the extension workspace.
  - Updated [page-guard.ts](file:///home/findteam/portalfx/apps/extension/browser/page-guard.ts), [overlay.ts](file:///home/findteam/portalfx/apps/extension/browser/overlay.ts), [controller.content.ts](file:///home/findteam/portalfx/apps/extension/entrypoints/controller.content.ts), and [background.ts](file:///home/findteam/portalfx/apps/extension/entrypoints/background.ts) to compute `activeTab` status for the toolbar popup, toggle per-site exclusions from popup, and apply configured `durationMs` and `respectReducedMotion`.
  - Updated [ui-state.ts](file:///home/findteam/portalfx/apps/extension/browser/ui-state.ts) with `activeTab`, `setCurrentSiteExcluded`, and `resetEffectParameters`.
  - Added [studio-preview.ts](file:///home/findteam/portalfx/apps/extension/browser/studio-preview.ts) for lazy-loaded WebGL + `LocalAudio` Studio preview (`16:9` / `4:3` / `21:9`, `720p` / `1080p`, stage switch, scrubber scrub, pause/resume/replay, reduced-motion preview, and synchronous disposal when `document.visibilityState !== 'visible'`), isolated from React and Chrome APIs.
- **Full-page Studio and toolbar popup:**
  - Created modular Studio components: [StudioOnboarding.tsx](file:///home/findteam/portalfx/apps/extension/components/StudioOnboarding.tsx), [StudioEffectGallery.tsx](file:///home/findteam/portalfx/apps/extension/components/StudioEffectGallery.tsx), [StudioPreviewPanel.tsx](file:///home/findteam/portalfx/apps/extension/components/StudioPreviewPanel.tsx), [StudioParameterInspector.tsx](file:///home/findteam/portalfx/apps/extension/components/StudioParameterInspector.tsx), [StudioPresetLibrary.tsx](file:///home/findteam/portalfx/apps/extension/components/StudioPresetLibrary.tsx), and [StudioSettingsPanel.tsx](file:///home/findteam/portalfx/apps/extension/components/StudioSettingsPanel.tsx).
  - Updated [main.tsx](file:///home/findteam/portalfx/apps/extension/entrypoints/options/main.tsx) and [main.tsx](file:///home/findteam/portalfx/apps/extension/entrypoints/popup/main.tsx) with full-page keyboard-accessible Studio layout (skip link, landmark header/nav/main, diagnostics compatibility) and lightweight popup with static SVG preview, active-tab status badge, quick quality/sound/effect selectors, and per-site skip toggle.
- **Tests and plan records:**
  - Updated [contracts.test.ts](file:///home/findteam/portalfx/tests/unit/contracts.test.ts), [foundation.spec.ts](file:///home/findteam/portalfx/tests/e2e/foundation.spec.ts), and [browser.spec.ts](file:///home/findteam/portalfx/tests/e2e/browser.spec.ts) for `schemaVersion: 3`, `v1/v2 -> v3` migrations, and preset bounds.
  - Added [studio.spec.ts](file:///home/findteam/portalfx/tests/e2e/studio.spec.ts) testing onboarding, lazy WebGL loading & hidden-tab disposal, schema parameter editing/reset, preset export & bounded import preview, popup controls, permission validation, skip link keyboard focus, and mobile viewport fit.

## 2. Architecture decisions and deviations from the plan

- **Static SVG gallery + dynamic `import('../browser/studio-preview')`:** Studio loads `chunks/options-*.js` (49.16 kB) and `chunks/popup-*.js` (4.91 kB) with static vector thumbnails (`EffectThumbnail`) and 2D synthetic sample artwork first. The Three.js preview runtime is code-split into `chunks/studio-preview-*.js` (592.59 kB) and imported strictly when visible Studio activates live preview.
- **Staged preset import before persistence:** Imported JSON files or pasted payloads are parsed through `parseImportedPreset` (enforcing the 64 KiB cap and strict `presetSchema`), displayed in a staged preview panel, and can be live-previewed in WebGL or discarded before modifying saved settings.
- **Preserved Phase 4 DOM/diagnostics hooks:** Kept `#diagnostics` emitting the top-level `lastResult` JSON, `#status` reflecting permission/global status, `#origins` and `Excluded origins` empty lists when unset, and initial auto-focus on `Play on this page` in the popup so automated browser regression harnesses keep working unmodified.
- **Duration clamping for browser overlay safety:** While Studio previews play across the full configured `400..800 ms`, live browser `in-place` playback clamps effect duration to `120..600 ms` inside the coordinator's `1200 ms` total session budget so capture, prepare, and cleanup never overrun.

## 3. Test commands and actual results

Consolidated Phase 5 validation run (after all Phase 5 code and documentation changes):

- Command: `PORTALFX_EVIDENCE_PHASE=phase-5 pnpm format --log-level warn && PORTALFX_EVIDENCE_PHASE=phase-5 pnpm validate:phase`
- `pnpm format:check`: passed (`prettier --check .`)
- `pnpm lint`: passed (`eslint .`)
- `pnpm typecheck`: passed (`wxt prepare && tsc --noEmit`)
- `pnpm test`: passed (`8` test files, `105` unit tests including `v1 -> v3` and `v2 -> v3` migration + preset export/import bounds)
- `pnpm build`: passed (`chrome-mv3` extension total `2,005,620` bytes + `@portalfx/playground`, manifest audit passed)
- `pnpm verify:reproducible`: passed (fresh offline frozen install matched SHA-256 build outputs)
- `pnpm benchmark`, `pnpm benchmark:runtime`, `pnpm benchmark:effects`: passed (headless Chromium `159.0.8154.6`, `liveAfter: 0` across all 48 matrix checks and all tier probes)
- `pnpm test:e2e` (headless suite): `20` passed, `50` native-gated specs skipped (`PORTALFX_NATIVE_UI` unset), covering `browser.spec.ts`, `foundation.spec.ts`, `effects.spec.ts` (snapshot/scrub/leak tests), headless `integration.spec.ts` checks, and `studio.spec.ts`.

Additional non-headless Chromium UI verification:

- Command: `PORTALFX_NATIVE_UI=1 pnpm exec playwright test tests/e2e/studio.spec.ts tests/e2e/foundation.spec.ts`
- Result: `6 passed` (`7.1s`) on `DISPLAY=:0` in real visible Chrome (verifying Studio onboarding, lazy WebGL load, hidden-tab disposal, parameter persistence/reset, preset export/import, popup auto-focus, skip link focus, and responsive viewport).
- Known environment limit for full native WM matrix: `PORTALFX_NATIVE_UI=1 pnpm exec playwright test tests/e2e/effects.spec.ts` passed `5/6` (`t=0..100%` snapshots, impulse scrub, 60-cycle leak test) and failed on the single `xdotool` shortcut activation test (`XGetWindowProperty[_NET_ACTIVE_WINDOW] failed (code=1)` under this X11 session without an EWMH window manager or `xvfb-run`). The 50-test native X11 hotkey/context-menu/os-permission-dialog matrix remains pending execution under a full desktop or `Xvfb` + WM session in Phase 6 / manual QA.

Manual verification steps on Chrome Desktop:

1. Load `apps/extension/.output/chrome-mv3` unpacked in `chrome://extensions`.
2. Open PortalFX Studio (`options.html`): verify onboarding card dismisses persistently, select each effect card and parameter, launch live WebGL preview across stages/ratios, switch tabs to verify preview stops on hidden visibility, export a preset JSON and re-import via file/paste (previewing before applying, rejecting >64 KiB or out-of-range JSON).
3. Open a normal `http(s)` tab and test toolbar popup `Play on this page`, `Alt+Shift+P` / context-menu `PortalFX: open link in this tab`, `Skip this site`, sound opt-in, and exact-origin Chrome arrival permission prompt grant/decline/removal.

## 4. Performance evidence and measured constraints

- **Code split sizes (`apps/extension/.output/chrome-mv3`):**
  - `chunks/popup-*.js`: `4,905` bytes (`4.91 kB`, no Three.js/WebGL)
  - `chunks/options-*.js`: `49,157` bytes (`49.16 kB`, static SVG thumbnails + 2D sample canvas initially)
  - `chunks/studio-preview-*.js`: `592,592` bytes (`592.59 kB`, dynamic `import()` loaded only on visible Studio live preview)
  - `chunks/ui-state-*.js`: `367,526` bytes (`367.53 kB`)
  - `content-scripts/controller.js`: `109,948` bytes, `content-scripts/arrival.js`: `3,977` bytes, `background.js`: `119,524` bytes, `content-scripts/overlay.js`: `699,414` bytes.
- **Headless benchmark constraints:** Benchmarks reflect software/headless Chromium (`159.0.8154.6`) CPU wall timings only; dedicated reference-hardware GPU certification (`auto` tier threshold tuning and real display frame timing) is Phase 6 scope.

## 5. Outstanding risks, phase exit-gate status, and recommended next step

- **Exit gate status:** Passed for Phase 5 functionality, lazy preview architecture, preset bounds, storage migration/recovery, accessibility, and Studio/popup self-service workflows. Full EWMH window-manager native X11 shortcut/context-menu regression re-run is documented above and queued alongside Phase 6 hardening.
- **Risks carried to Phase 6:**
  - Verify `studio-preview` memory ceiling (`96 MiB` `ResourceScope`) and `1080p` / `21:9` peak VRAM headroom across physical integrated/discrete GPUs.
  - Execute the full native `PORTALFX_NATIVE_UI=1` `integration.spec.ts` + `effects.spec.ts` matrix inside an X11 session with an active WM (`Xvfb` + WM or desktop session).
- **Recommended next step:** Proceed to **Phase 6 — Performance, privacy and QA hardening**.
