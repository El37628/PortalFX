# PortalFX progress

Updated: 10 December 2026.

Phases 0–5 are complete according to the implementation plan and their phase reports. This file was absent when Phase 6A began; it is now the current progress record.

## Phase 6A — Engineering optimization

Status: **complete for the engineering optimization subphase**. Implementation, consolidated validation and the scoped exit gate passed on 9 December 2026. Full Phase 6 remains incomplete.

Scope: remove redundant renderer work, move shader preparation out of playback, reduce Shatter update allocations, enforce/account for existing resource budgets, and measure the same synthetic workload before/after at actual render-buffer resolutions. Preserve Three.js/WebGL 2, browser-free engine/effects, deterministic time, source alignment, visual artwork, UI workflows, capture/navigation deadlines, permissions and cleanup.

- [x] Review the completed implementation and Sections 7/9 acceptance criteria.
- [x] Preserve the pre-change engine source for a comparable baseline.
- [x] Implement the bounded engineering optimizations and regression coverage.
- [x] Run consolidated types/lint/unit/build/headless browser checks after implementation.
- [x] Record actual before/after measurements, visual comparisons and remaining limits.
- [x] Pass the complete native Chrome regression gate and close the engineering subphase.

Acceptance: demonstrable removal of redundant allocations/preparation in steady playback; deterministic source restoration and visual regression checks; no lifecycle, Studio or browser-integration regressions; zero owned resources after repeated playback/cancellation; accurate buffer dimensions and resource accounting. Timing observations may remain above initial targets on software rendering and must be reported honestly.

Actual results: lint/strict types passed; **109 unit tests passed**; **23 headless browser tests passed** (50 native checks explicitly skipped); production build/audits and clean frozen/offline reproducible hashes passed. The complete built-extension native suite then passed **73/73 in Chrome for Testing 159.0.8154.59 on isolated Xvfb**, with no skips or retries in that final run (4.0 minutes). The three initially failing native cases also passed 15/15 across five diagnostic repetitions. Initial failures and the earlier intermittent navigation cancellation remain recorded in the phase report.

The extension output is 2,008,295 bytes. The 48-case full-surface effects matrix completed with zero owned resources after cleanup. The controlled comparison passed: **18 byte-identical representative frames**, bloom shader links after readiness reduced from 3 to 0, and **100 repeated Shatter cancellation cycles** with no owned leaks or unchanged-resize acquisitions. The native suite additionally passed its 100-cycle probe canvas/resource/RAF cleanup check. Cancellation during shader readiness is covered with controlled delayed completion delivery.

Results are mixed on speed: 220-shard CPU throughput did not improve, and full-buffer frame times exceed the initial 16.7/33.3 ms targets in this headless/software environment. Shader preparation is now paid before playback, increasing readiness latency. No physical-device or overall FPS improvement claim. See the [Phase 6A report](phase-reports/phase-6a.md) for commands, raw artifacts and measured before/after ranges. Native validation exposed an earlier popup focus regression; the bounded repair closes it after Play acknowledgement while retaining all source-focus guards.

The largest comparison uses a 128 MiB developer scope; it does not certify headroom under the live overlay's 64 MiB ceiling. Corrected attachment accounting preserves that stricter ceiling and can reject oversized preparation safely. Maximum-resolution live-overlay tuning remains pending.

Remaining Phase 6 work: physical reference-device certification, broad privacy/accessibility review and policy, schema fuzzing/security QA, ZIP/release audit and representative public-site compatibility. Completing 6A does not complete all of Phase 6 or authorize release.

## Phase 6B — Visual refinement

Status: **complete for the visual refinement subphase**. Implementation, visual snapshot inspection, consolidated validation and native Chrome regression gate passed on 9 December 2026. Full Phase 6 remains incomplete.

Scope: inspect rendered Phase 6A flagship snapshots (`0%..100%`, `outgoing`, `arrival`) and refine visual polish across Black Hole, Dimensional Rift, and Reality Shatter without altering Three.js/WebGL2 architecture, browser-free engine boundaries, deterministic time/seeking, resource ceilings, shader-preparation-before-playback, permissions, or UI workflows.

- [x] Review existing implementation, Section 7 visual criteria and Phase 6A visual/engineering constraints.
- [x] Inspect rendered PNG snapshots and fix identified visual defects across all three flagship effects.
- [x] Extend evidence phase selectors (`scripts/evidence.mjs`, `tests/e2e/support/evidence.ts`) to support `phase-6b`.
- [x] Run consolidated checks, inspect refined snapshots and verify the native Chrome regression suite.
- [x] Record actual visual/performance results and update `docs/PROGRESS.md`.

Actual results: format, lint, strict types, **109 unit tests** (9 files), production builds/audits (`2,012,025` bytes unpacked extension; Studio `49.17 kB`, Popup `4.93 kB`, lazy WebGL preview `595.76 kB`), clean frozen/offline reproducible SHA-256 verification, static/runtime/full-surface **48-case effect benchmarks** (`liveAfter: 0`), and **23 headless browser tests passed** (`50` native X11 checks skipped).

In isolated `Xvfb-portalfx :99` (Chrome for Testing `159.0.8154.59`), the first full native run passed **72/73**, hitting one timeout in `arrival skips a redirect that mismatches its handoff ticket` (`4173/` did not navigate within 5s). Three diagnostic repetitions of that exact test passed **3/3**, and a clean full native run passed **73/73** with zero skips or retries (`4.0 minutes`).

Visual inspection of [phase-6b artifacts](phase-reports/artifacts/phase-6b/) confirms:

- **Black Hole:** eliminated bright cream highlight blowout on light pages via gravitational disk extinction + soft highlight compression; kept spiral plasma filaments, dust lanes, Doppler asymmetry and crisp photon rim legible across stages.
- **Dimensional Rift:** replaced discontinuous `atan()` tunnel coordinates with seamless rotated polar vectors, removing the horizontal branch-cut seam visible in `outgoing-060.png`; added ionization corona and tighter boundary spark alignment (including expanding `arrival` rim tracking).
- **Reality Shatter:** tightened `in-place` / `outgoing` displacement pacing so shards remain cleanly visible through mid-animation crack separation and tumble before clearing; darkened extruded bevels into smoked emerald crystal with sharper Fresnel specular catchlights over a deeper atmospheric spatial backdrop.

Remaining Phase 6 work: physical reference-device GPU certification and max-overlay tuning, privacy/accessibility policy review, schema fuzzing/security QA, ZIP/release audit and representative public-site smoke checks. Completing 6B does not complete all of Phase 6 or authorize release.

## Phase 6 — Automated hardening, QA, privacy & built-ZIP audit (partial exit pending physical hardware & public-site smoke)

Status: **automated container & Xvfb hardening complete on 9 December 2026; physical reference-hardware GPU certification and external public-site Chrome smoke tests remain pending outside this offline CPU-only container**.

Scope: max-overlay (`64 MiB`) transparent tier step-down & bloom headroom guard (`fitQualityToBudget` in `packages/core/src/quality.ts`, `packages/renderer/src/stage.ts`), schema/URL fuzzing (`tests/unit/fuzz-schemas.test.ts`), zero-network/zero-idle-RAF/zero-pixel-persistence/stale-worker/rapid-tab/a11y QA (`tests/e2e/qa-hardening.spec.ts`), built-ZIP + OSI dependency license audit (`scripts/audit-zip.mjs`, `pnpm package:extension`), 100-cycle max-overlay & first-use vs warm hardening benchmark (`scripts/benchmark-hardening.mjs`), publishable privacy policy ([PRIVACY_POLICY.md](PRIVACY_POLICY.md)), and security/privacy/a11y review ([phase-6-qa-privacy-a11y.md](phase-reports/phase-6-qa-privacy-a11y.md)).

- [x] Implement transparent `64 MiB` overlay tier/bloom budget fitting (`fitQualityToBudget` + `stage.ts` compile headroom check) and support caller budget limits in `apps/playground/src/benchmark.ts`.
- [x] Fuzz all message, preset (`> 64 KiB`, prototype keys, out-of-bounds), preference (`readPreferences`), and origin policy validators (`114` total unit + fuzz tests across `10` files).
- [x] Verify built Chrome `.zip` (`portalfxextension-0.0.1-chrome.zip`, `535,483` B, `13` entries, `16` OSI runtime deps), zero remote/eval code, zero `.map` files, and bundled `THIRD_PARTY_NOTICES.txt`.
- [x] Verify zero external network requests, zero broad install permissions, zero idle RAFs, zero stored pixels, expired worker-ticket cleanup, rapid tab switching, ARIA/landmark labeling, reduced-motion preview, and `64 MiB` `1920x1080@2x` compliance in `qa-hardening.spec.ts`.
- [x] Run 100-cycle `64 MiB` max-overlay & first-use vs warm matrix in Chromium (`maxPeakBytes: 45,510,056 <= 67,108,864`, `remainingCanvases: 0`, `liveAfter: 0`).
- [ ] Complete named physical GPU reference-hardware benchmark matrix & capture/prepare timing calibration (`i7-12700F` container lacks physical GPU / `/dev/dri`).
- [ ] Run manual desktop Chrome smoke tests across representative public websites on a clean profile.

Actual results:

- `pnpm validate:phase` (`PORTALFX_EVIDENCE_PHASE=phase-6`): passed (`114` unit + fuzz tests across `10` files, reproducible offline SHA-256 build match, benchmarks, and `26` headless E2E + QA hardening tests / `50` native checks skipped).
- `pnpm package:extension` (`zipAudit`): passed on `apps/extension/.output/portalfxextension-0.0.1-chrome.zip` (`535,483` bytes, `13` entries).
- `pnpm benchmark:hardening`: passed (`100` multi-effect cycles under `64 MiB`, `maxPeakBytes = 45,510,056`, `remainingCanvases = 0`, all `1920x1080@2x` high requests transparently fitted to `medium` under `64 MiB`).
- Full `Xvfb-portalfx :99` native Chrome run (`76` checks): passed **75/76** (`qa-hardening.spec.ts` `3/3`, `studio.spec.ts` `3/3`, `effects.spec.ts` `6/6`, `phase-zero-gate.spec.ts` `8/8`, `browser.spec.ts` `12/12`, `integration.spec.ts` `40/41` — `burst invocation captures once` hit an X11 `xdotool ctrl+shift+y` focus timing miss once in batch and passed `2/3` in diagnostic repeats; intermittent `xdotool` shortcut activation in WM-less `Xvfb` remains noted honestly in [Phase 6 report](phase-reports/phase-6.md)).

## Phase 7 — Local release preparation

Status: **local beta candidate prepared and verified** on 10 December 2026. **Full Phase 7 release exit gate remains unsigned.** The user requested local Phase 7 work without waiving remaining physical/manual Phase 6 gates, will perform GitHub pushes personally, selected MIT and kept PortalFX provisional.

Prepared: versioned candidate metadata, original icons, deterministic ZIP packaging/audit and upgrade coverage, local/hostable privacy page, truthful listing/disclosure drafts, installation/update/known-issue/changelog/license materials, five actual Studio screenshots, two promotional images, an unretimed native synthetic demo, and an owner-operated manual Pages/feedback handoff. See the [Phase 7 report](phase-reports/phase-7.md) for commands, failures/fixes, measured constraints and file groups.

Actual validation: complete `pnpm validate:phase` passed, followed by the same lint/types/unit/package/reproducibility/headless checks after the last text-only corrections. **116 unit tests / 28 headless browser tests passed** (51 native checks explicitly skipped in headless mode). The final rebuilt package's separate Chrome for Testing native run passed **79/79**, with no skips or flaky outcomes, including actual ZIP installation, persistent-profile upgrade, and Chrome management disable/re-enable/uninstall. Independent unzip integrity and `pnpm release:verify` passed. Earlier type/harness/environment failures remain recorded.

Final candidate: `apps/extension/.output/portalfx-0.1.0-beta.1-chrome.zip` — **551,626 bytes / 19 entries**, SHA-256 `20baccd2f431bd3a8914fd40bb5fae0d141911fe14c4cef1beb1d21f4050c22e`. A clean frozen/offline build produced the identical ZIP. [Candidate audit](phase-reports/artifacts/phase-7/release-candidate.json), [media provenance](../assets/release/0.1.0-beta.1/provenance.json).

The separate 100-cycle multi-effect stress review passed with peak tracked bytes **45,510,056 / 67,108,864**, zero remaining canvases and zero owned resources after cleanup. The 3.84-second VP9 demo is 1280×720 and unretimed; five PNG screenshots are 1280×800. Actual native/Studio imagery and original vector promotional art were visually inspected. Software frame intervals still miss hardware targets; no physical FPS or public-site sign-off is inferred.

Physical GPU calibration, retail public-site smoke tests, final name/publisher/support identity, a verified public policy URL, beta distribution and store review remain external release gates in the [release checklist](release/RELEASE_CHECKLIST.md). No GitHub push, hosting action, beta invitation or store submission has been performed.

## Phase 8A — Experimental left-click transitions

Status: **local experimental implementation and automated validation passed** (10 December 2026); **production retail-site gate remains open**. The user requested a left-click enable/disable switch. Local version `0.1.1-beta.1` adds default-off preferences, independent source-origin approvals, popup/Studio controls, screenshot-free procedural outgoing effects through the existing guarded coordinator, and a source-owned 700 ms fallback with single navigation ownership. Explicit capture and approved arrivals retain their existing paths. The Phase 7 candidate/media remain historical evidence for `0.1.0-beta.1`; full release and manual public-site gates remain unsigned. See [Phase 8A report](phase-reports/phase-8a.md).

Phase-end results: formatting/lint/types, **119 units / 12 files**, audited build/ZIP, clean frozen/offline reproducibility, **28 headless tests** (84 native-only skips), and a final full **112/112 native Chrome tests** (33 left-click cases) passed. Initial upgrade-worker caching, timing-assertion and tab-switch failures and their fixes are recorded in the report; actual Chrome Reload preserves disabled/capture/site preferences. Software benchmarks released all tracked resources; 48 effect observations peaked at **45,237,160 bytes**, below 64 MiB. New local ZIP: **557,475 bytes / 20 entries**, SHA-256 `b6e7cf45d3bded904e204a5698bb9676186b1524e229b3691a3260c6897a5b3e`. [Validation summary](phase-reports/artifacts/phase-8a/validation-summary.json).

Use: reload the unpacked extension in `chrome://extensions`, open the popup or Studio, switch on **Left-click effects (experimental)**, and approve each source site. Switch it off to restore native clicks. This mode uses no screenshots; ordinary modifiers/new-tab links/downloads/page-handled events retain native behavior. Manual public-site compatibility, physical reference-hardware tests and the existing release gates remain pending. GitHub pushes and publication remain owner-operated.

## Phase 8B — Route reliability follow-up

11 December 2026. Fixed an early cancellation in the local 1.1.0 build when a Chrome URL update followed the document's route notification. Back and Forward on a different pathname now share one procedural destination reveal with subsequent query updates. The existing opt-in, permissions and navigation behavior apply.

The previous build reached the Back URL without starting the effect in the new regression. Phase-end validation passed 121 unit tests and 28 headless tests. The first full native run passed 105 tests and caught one duplicate shortcut diagnostics regression, which was corrected. All six targeted native checks on the final build passed, including two runs of the Back regression. The final ZIP audit and clean offline reproducibility check passed. Retail-site and physical GPU gates remain open. [Phase 8B report](phase-reports/phase-8b.md).

## Phase 8C — Back navigation follow-up

11 December 2026. The previous build reproduced a missing reveal on in-app Back between views that shared a pathname and differed in query parameters. The existing opt-in now distinguishes a committed history traversal from an ordinary query edit. It waits for the destination document and deduplicates the browser and document signals. Filter edits, hash-only navigation and entries with the same path and query do not start effects.

Local maintenance checks passed: 121 unit tests, 28 headless browser cases (81 native-only skips) and 12 focused native Chrome cases. The native fixtures used Chrome's actual Back and Forward shortcuts, an in-app Back button, and both real document reload and BFCache restore. The clean offline build matched the audited local ZIP. Retail public-site and physical GPU gates remain open. [Phase 8C report](phase-reports/phase-8c.md).
