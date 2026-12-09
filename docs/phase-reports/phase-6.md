# Phase 6 Report — Performance, privacy and QA hardening

Date: 9 December 2026. Status: **automated hardening, privacy, fuzzing, ZIP/rights audit, and 64 MiB overlay-ceiling gates passed; physical reference-hardware benchmarks and external retail public-site smoke checks remain pending physical execution.**

This report covers the remaining Phase 6 hardening work building on [Phase 6A](phase-6a.md) and [Phase 6B](phase-6b.md).

## 1. Implemented features and files changed

- **64 MiB live-overlay budget fitting (`packages/core/src/quality.ts`, `packages/renderer/src/stage.ts`, `apps/playground/src/benchmark.ts`):**
  - Added `fitQualityToBudget` in [quality.ts](file:///home/findteam/portalfx/packages/core/src/quality.ts) to conservatively estimate buffer + bloom + source texture + mesh bytes (`high -> medium -> low`) and step down cleanly before GPU allocation so `1080p @ DPR 2` requests inside a `64 MiB` overlay `ResourceScope` adapt to `medium` instead of aborting preparation with `Resource budget exceeded`.
  - Updated [stage.ts](file:///home/findteam/portalfx/packages/renderer/src/stage.ts) to initialize `AdaptiveQuality` via `fitQualityToBudget` and verify bloom headroom before `ensureBloom()` in `compile()` (clearing `postRequested` cleanly if headroom is tight).
  - Updated [benchmark.ts](file:///home/findteam/portalfx/apps/playground/src/benchmark.ts) to accept `limitBytes` and match `Playback` request tier to `stage.tier`.
- **Schema & URL adversarial fuzzing (`tests/unit/fuzz-schemas.test.ts`):**
  - Added 250+ seeded deterministic fuzz mutations + boundary vectors across `workerMessageSchema`, `contentMessageSchema`, `presetSchema`, `parseImportedPreset` (strict 64 KiB cap), `preferencesSchema`, `settingsPatchSchema`, `readPreferences` (corrupt recovery `enabled: false`), `originSchema`, `allowedUrl`, `exactOriginPattern`, `effectRequestSchema`, and `fitQualityToBudget`.
- **Built-ZIP & dependency/license audit (`scripts/audit-zip.mjs`, `package.json`):**
  - Created a standalone pure-Node ZIP central-directory/deflate extractor & auditor validating `manifest.json`, `THIRD_PARTY_NOTICES.txt`, chunk isolation (`popup` < 15 kB, `options` < 100 kB, zero renderer in popup/controller/arrival), absence of source maps / eval / remote URLs, [ATTRIBUTION.md](file:///home/findteam/portalfx/assets/ATTRIBUTION.md), and OSI production licenses across all 16 runtime dependencies (`pnpm package:extension` & `pnpm audit:zip`).
- **100-cycle max-overlay hardening benchmark & E2E privacy/QA suite (`scripts/benchmark-hardening.mjs`, `tests/e2e/qa-hardening.spec.ts`):**
  - Added `pnpm benchmark:hardening` measuring first-use vs warm readiness/compile/frame timings and 100 consecutive cycles across all 3 effects under `64 MiB` (`limitBytes: 67,108,864`).
  - Added [qa-hardening.spec.ts](file:///home/findteam/portalfx/tests/e2e/qa-hardening.spec.ts) verifying zero outbound network requests, zero idle `requestAnimationFrame` loops, zero stored pixels in Chrome storage, cleanup of expired session coordination markers on worker startup, rapid tab switching, ARIA/landmark accessibility, reduced-motion preview, and `64 MiB` max-overlay completion.
- **Privacy, accessibility, and attribution documentation:**
  - Created [PRIVACY_POLICY.md](file:///home/findteam/portalfx/docs/PRIVACY_POLICY.md) and [phase-6-qa-privacy-a11y.md](file:///home/findteam/portalfx/docs/phase-reports/phase-6-qa-privacy-a11y.md), and updated [ATTRIBUTION.md](file:///home/findteam/portalfx/assets/ATTRIBUTION.md), [PROGRESS.md](file:///home/findteam/portalfx/docs/PROGRESS.md), [IMPLEMENTATION_PLAN.md](file:///home/findteam/portalfx/docs/IMPLEMENTATION_PLAN.md), and [AGENTS.md](file:///home/findteam/portalfx/AGENTS.md).

## 2. Architecture decisions & scope honesty

- **No raised live-overlay memory ceiling:** Rather than relaxing `overlay.ts`'s `64 MiB` host-tab memory limit, `fitQualityToBudget` transparently scales `1080p @ DPR 2` `high` requests into `medium` (`peakBytes <= ~45.5 MiB`) so max-resolution displays succeed smoothly within safety limits.
- **Explicit separation of unexecutable physical/external checks:** Host inspection confirms `12th Gen Intel(R) Core(TM) i7-12700F` (`F`-SKU, no iGPU, no `/dev/dri` device node) in an offline container. Physical GPU reference-device benchmarks and retail public-site Chrome smoke tests remain **unchecked** in [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md#L580-L590) and documented below with exact manual steps.

## 3. Test commands & actual results

- **Consolidated automated validation & packaging (`PORTALFX_EVIDENCE_PHASE=phase-6 pnpm format --log-level warn && PORTALFX_EVIDENCE_PHASE=phase-6 pnpm validate:phase && PORTALFX_EVIDENCE_PHASE=phase-6 pnpm package:extension && PORTALFX_EVIDENCE_PHASE=phase-6 pnpm benchmark:hardening`):**
  - `format:check`, `lint`, `typecheck`: passed (`0` errors).
  - `pnpm test`: **10 test files, 114 unit & fuzz tests passed** (`434 ms`).
  - `pnpm build` & `pnpm verify:reproducible`: passed (fresh offline frozen install matched SHA-256 build hashes).
  - `pnpm package:extension`: passed (`apps/extension/.output/portalfxextension-0.0.1-chrome.zip`, `535,483` bytes, `13` entries, `16` OSI production dependencies, zero leaked maps/eval/remote refs).
  - `pnpm benchmark`, `benchmark:runtime`, `benchmark:effects`: passed (`liveAfter: 0`, Chromium `159.0.8154.6` SwiftShader).
  - `pnpm test:e2e` (headless): **26 passed**, `50` native X11 checks skipped (includes `qa-hardening.spec.ts` `3/3`).
- **Native Chrome Xvfb run (`Xvfb-portalfx :99`, Chrome for Testing `159.0.8154.59`, `PORTALFX_EVIDENCE_PHASE=phase-6`):**
  - Full batch result: **75 passed, 1 failed** (`4.2m`). `qa-hardening.spec.ts` (`3/3`), `studio.spec.ts` (`3/3`), `effects.spec.ts` (`6/6`), `phase-zero-gate.spec.ts` (`8/8`), `optimization.spec.ts` (`3/3`), `browser.spec.ts` (`12/12`), `runtime.spec.ts` (`5/5`), and `foundation.spec.ts` (`3/3`) all passed cleanly.
  - Failed case: `integration.spec.ts` (`burst invocation captures once and an unrelated background navigation does not cancel it`) timed out waiting for `captureLease` in `capturing(worker)`. Diagnostic repeats (`--grep "burst invocation captures once" --repeat-each=3`) passed `2/3` (`1` hit the same `xdotool ctrl+shift+y` focus timing miss in WM-less `Xvfb`).

### Manual verification still required (physical hardware & public sites)

1. Run `pnpm validate:phase && pnpm benchmark:hardening` on physical reference machines (integrated GPU, dedicated desktop GPU, high-DPI display), and log GPU renderer strings and first-use vs warm p95 frame intervals to confirm `auto` / `low` / `medium` / `high` timing targets.
2. Install `apps/extension/.output/portalfxextension-0.0.1-chrome.zip` in a clean retail desktop Chrome profile and smoke-test popup Play, `Ctrl/Cmd+Shift+Y`, `PortalFX: open link in this tab`, exact-origin arrival opt-in/removal, and site exclusions across static sites, media/fullscreen pages, SPAs, login/payment routes (verifying skip/cancellation), and high-DPI displays.

## 4. Performance evidence (`benchmark:hardening`)

Measured in Chromium `159.0.8154.6` (SwiftShader software container) under strict `64 MiB` (`67,108,864` bytes) ceiling ([hardening-benchmark.json](artifacts/phase-6/hardening-benchmark.json)):

| Effect             | Scenario                    | Req / Actual Tier | First Ready / FirstFrame / p95 (ms) | Warm Ready / FirstFrame / p95 (ms) |   Peak Bytes | Live After |
| ------------------ | --------------------------- | ----------------- | ----------------------------------: | ---------------------------------: | -----------: | ---------: |
| `black-hole`       | `720p-low`                  | `low` / `low`     |                   37.7 / 24.4 / 100 |                24.0 / 17.1 / 133.4 | `11,065,040` |          0 |
| `black-hole`       | `1080p-dpr2-high-under-64m` | `high` / `medium` |                 59.0 / 51.5 / 233.3 |                53.7 / 46.0 / 250.0 | `45,192,360` |          0 |
| `dimensional-rift` | `720p-low`                  | `low` / `low`     |                 25.3 / 17.4 / 150.1 |                23.9 / 16.4 / 183.4 | `11,064,480` |          0 |
| `dimensional-rift` | `1080p-dpr2-high-under-64m` | `high` / `medium` |                 54.9 / 47.2 / 350.0 |                54.8 / 46.6 / 350.0 | `45,183,960` |          0 |
| `reality-shatter`  | `720p-low`                  | `low` / `low`     |                  31.1 / 22.4 / 33.3 |                 26.5 / 18.9 / 16.8 | `11,201,576` |          0 |
| `reality-shatter`  | `1080p-dpr2-high-under-64m` | `high` / `medium` |                 56.2 / 47.9 / 133.4 |                59.0 / 48.8 / 150.1 | `45,370,448` |          0 |

- **100-cycle max-overlay stress (`34 + 33 + 33 = 100` cycles, `1080p @ DPR 2`, `density 220`, `impulse`, `bloom: true`, `64 MiB` ceiling):** `totalCycles: 100`, `maxPeakBytes: 45,510,056` (~`43.4 MiB`), `remainingCanvases: 0`, zero resource leaks.

## 5. Gate status & recommended next step

- **Gate status:** **Partial Phase 6 completion (all container-automatable security, fuzzing, privacy, accessibility, ZIP, and `64 MiB` headroom gates passed).** Full Phase 6 exit gate remains contingent on physical GPU reference-hardware benchmarks and retail public-site smoke checks.
- **Recommended next step:** Complete physical reference-hardware benchmarking and manual desktop Chrome smoke testing using the steps above before opening **Phase 7 — Public beta and release**.
