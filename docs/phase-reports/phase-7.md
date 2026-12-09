# Phase 7 — Local beta and release preparation

Date: 10 December 2026. Status: **local beta candidate prepared and verified**. **Full Phase 7 release exit gate remains pending.**

## Scope and decisions

The user explicitly requested Phase 7 and will handle GitHub pushes. Remaining physical reference-hardware and retail public-site Phase 6 checks are not waived. This task prepares a reviewable local beta candidate and release materials; no beta audience, hosted policy, store item or release approval is fabricated. No Git repository existed when work began.

PortalFX remains provisional at the user's request. Preliminary name searches found existing software uses and could not establish store availability. The user selected MIT. Numeric manifest version `0.1.0` plus `version_name: 0.1.0-beta.1` identifies the candidate without inventing a public prior release or store identity.

Keep WXT/strict TypeScript/Three.js/WebGL2 and existing engine/browser boundaries. No CG/render architecture, browser permissions, capture/navigation budgets, runtime service or dependency is added. The only in-product changes are icons, version metadata, an offline policy link and clearer capture/shortcut text. Release packaging uses a bounded ZIP32 helper with fixed timestamps/modes and sorted filenames; the audit compares its complete contents to this build, avoiding stale version-selected archives. SHA-256 and clean frozen-build byte equality cover the actual ZIP.

The preserved Phase 6 `0.0.1` ZIP is used for an actual persistent-profile upgrade: save legacy preferences, close Chrome, replace the extension at the same path, reopen the same profile and verify the ID/version/migration. Legacy profile fields are deliberately seeded test data. Chrome management UI tests require no extension `management` or `debugger` permission. Store screenshots come from the built Studio on synthetic content; the demo is the native synthetic handoff recording without speed edits. SVG-derived promotional artwork is labeled separately from product screenshots.

## Checklist and files

See the [release checklist](../release/RELEASE_CHECKLIST.md). Changes include manifest/package metadata and original icons; MIT license and notices; `scripts/lib/{zip,release}.mjs`, packaging/archive/media/policy tools; build/ZIP/reproducibility audits; ZIP unit and real-package browser coverage; UI privacy wording; canonical policy/static pages; manual Pages workflow and voluntary issue template; installation, known issues, changelog, store copy/disclosures and GitHub handoff. No public publication step is included.

## Phase-end validation

Implementation and coverage were completed before running phase-end checks. Commands actually run:

```bash
PORTALFX_EVIDENCE_PHASE=phase-7 pnpm format --log-level warn
PORTALFX_EVIDENCE_PHASE=phase-7 PLAYWRIGHT_JSON_OUTPUT_NAME=docs/phase-reports/artifacts/phase-7/headless-browser-results.json pnpm validate:phase
PORTALFX_EVIDENCE_PHASE=phase-7 pnpm benchmark:hardening
# Native command and environment are recorded below.
PORTALFX_EVIDENCE_PHASE=phase-7 pnpm assets:store
PORTALFX_EVIDENCE_PHASE=phase-7 pnpm release:verify
```

`validate:phase` now includes `package:extension` in the consolidated pass so real-package browser tests cannot accidentally use a stale ZIP. `pnpm assets:icons` was the original SVG rasterization step before build, not a per-task test run. Final assets were captured after the final native run. All commands below returned exit status 0 unless explicitly listed as an earlier failure.

### Results and fixes

- Lint and strict TypeScript: passed. The first typecheck found two test reads of unknown storage payloads; explicit typed optional reads fixed them. No runtime schema was loosened.
- Unit tests: **116/116 passed in 11 files**, including ZIP round-trip/order invariance, CRC corruption, truncation and unsafe paths.
- Production build and ZIP audit: passed, **2,034,402 bytes unpacked / 551,626 bytes zipped / 19 ZIP entries**, 16 runtime dependency licenses checked. The archive contains original icons, MIT `LICENSE.txt`, dependency notices and offline `privacy.html`.
- Fresh offline frozen install: both production trees and the canonical ZIP reproduced. ZIP SHA-256: `20baccd2f431bd3a8914fd40bb5fae0d141911fe14c4cef1beb1d21f4050c22e`. Independent `unzip -t` passed (`unzip-integrity.log`).
- Static/runtime/48-case effect benchmarks: completed with owned cleanup. These remain container/SwiftShader measurements, not physical FPS evidence.
- Initial headless browser run: one new upgrade harness timeout, other 27 active checks passed. The hot-reload harness was replaced with the real persistent-profile restart procedure described above. After test-only fixes, `pnpm lint`, `pnpm typecheck` and the complete `pnpm test:e2e` passed: **28 passed / 51 native checks skipped / zero flaky outcomes**. `headless-browser-results.json` records this final headless run.
- Native launch attempt: five tests failed before browser startup, 74 did not run. The cached Xvfb binary expected a deleted `/tmp/pfx/xkbcomp`; restoring its symlink to the cached compiler and checking display readiness allowed native Chrome to start. `native-environment-failure.{log,json}` preserve the failed environment attempt.
- Native capture test review found default 100 ms polling could miss the burst test's real 50 ms delayed-delivery lease. `capturing()` now polls at 10/20/25/50 ms while still requiring a live real lease. No native action, navigation, browser deadline or application guard is retried or relaxed. This is a test-observation fix; it does not establish the trigger of every historical Xvfb failure.
- First runnable full native batch: **78 passed / 1 failed**. Disable/re-enable and preference retention succeeded, but the new removal test pressed Tab before Enter and did not uninstall. An isolated synthetic management-UI screenshot confirmed Remove initially had focus; the corrected test presses Enter once. All three release-specific native cases then passed **3/3** (`native-release-diagnostic.{log,json}`). This was a test input correction; no removal API or extension privilege was added.
- The standard complete `pnpm validate:phase` command passed with exit status 0 after those test corrections: **116 unit tests, 28 headless browser tests, 51 explicitly skipped native cases**, formatting/lint/types, production/package audits, clean-build/ZIP byte reproducibility and the full benchmark matrix.
- Actual media inspection then exposed a second stale shortcut label and an overbroad any-link/sensitive-page caption in the existing settings panel. These text-only statements were corrected to the configured Play shortcut, supported focused links, and the limits of safety heuristics. The ZIP was rebuilt; lint/types/116 unit tests/package audit/clean-build ZIP reproducibility/28 headless checks and the full 79-case native run were repeated against that final build. Media was recaptured. No CG, permission, navigation or budget logic changed. The final archive/hash above supersede the first preparation build.
- Final full native Chrome run: **79/79 passed, zero skips, zero flaky outcomes, exit status 0 (4.2 minutes)**. `native-browser-results.json` records it. This includes real-package install/upgrade and actual Chrome management disable/re-enable/uninstall, activeTab capture/menus/permission prompts, navigation races/failure paths, BFCache, arrival, source alignment, Studio and repeated cleanup. The earlier failed attempts remain recorded separately. All browser content is original local synthetic test data; retail/public-site/hardware sign-off remains pending.

Native command used a restored cached compiler (`/tmp/pfx/xkbcomp` symlink to `/home/findteam/.cache/portalfx/xvfb/root/usr/bin/xkbcomp`) and a private Xvfb display. After starting `Xvfb-portalfx :98 -screen 0 1920x1080x24 -nolisten tcp -ac -pn` with its cached library directory in `LD_LIBRARY_PATH`, the shell waited for `DISPLAY=:98 xdpyinfo` to succeed, then ran:

```bash
DISPLAY=:98 PORTALFX_VIRTUAL_DISPLAY=1 PORTALFX_NATIVE_UI=1 \
  PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-7 \
  PORTALFX_CHROME_PATH=/home/findteam/.cache/portalfx/chrome-for-testing-159.0.8154.59/chrome-linux64/chrome \
  PLAYWRIGHT_JSON_OUTPUT_NAME=docs/phase-reports/artifacts/phase-7/native-browser-results.json \
  pnpm test:e2e --max-failures=5 --reporter=list,json
```

The private display was stopped before the headless hardening/media passes. On a machine with system Xvfb installed, use the repository's documented `xvfb-run` recipe instead of the cache-specific paths. Management-dialog image capture is opt-in, synthetic, and guarded by the private-display flags; general browsing image collection remains off.

Final text-correction check group (the production code was frozen after this):

```bash
PORTALFX_EVIDENCE_PHASE=phase-7 pnpm format --log-level warn &&
pnpm lint && pnpm typecheck && pnpm test &&
PORTALFX_EVIDENCE_PHASE=phase-7 pnpm package:extension &&
PORTALFX_EVIDENCE_PHASE=phase-7 pnpm verify:reproducible &&
PORTALFX_EVIDENCE_PHASE=phase-7 PLAYWRIGHT_JSON_OUTPUT_NAME=docs/phase-reports/artifacts/phase-7/headless-browser-results.json pnpm test:e2e
```

The native command above, `pnpm assets:store`, `pnpm release:verify`, `unzip -t` on the archive, and `ffprobe`/frame inspection of the demo followed. `release-candidate.json` ties the final 551,626-byte archive to clean-build reproducibility, 79 native passes, 28 headless passes and the eight media-file hashes. `publicReleaseApproved` is explicitly false.

## Performance and artwork evidence

`benchmark:hardening` passed its 100 multi-effect cycles: **45,510,056 peak tracked bytes**, below **67,108,864**, zero remaining canvases and no owned leaks. Full-size 1920×1080@2x high requests fit to medium under that ceiling. It ran on the unchanged standalone engine; the later text-only Studio corrections do not change its workload. These are owned estimates, not driver-memory readback.

Chromium 159.0.8154.6 / SwiftShader: one first-use and three warm runs per effect/scenario. Warm medians of per-run frame p95 were Black Hole **166.6 ms low / 266.7 ms fitted-medium**, Rift **233.3 / 400.0 ms**, and Shatter **33.3 / 150.0 ms**. These scheduling/software-rendering observations do **not** meet the general 16.7/33.3 ms targets and do not certify physical hardware. Raw first/readiness/compile/cleanup values remain in `hardening-benchmark.json`, `effects-benchmark.json` and `runtime-benchmark.json`.

`assets/release/0.1.0-beta.1/` contains five direct, full-bleed 1280×800 RGB Studio PNGs, original 440×280 and 1400×560 vector-derived promotional PNGs, and a **3.84-second / 1280×720 / VP9** native explicit-link/approved-arrival WebM. The demo is byte-copied from the native fixture test without speed edits. All images and representative video frames were inspected; the actual Rift rendering is visible in `demo-inspection-effect.png`. Preview shots are paused at 55%; zero interval metrics in a paused preview are not a performance claim. No screenshot or footage comes from private browsing content. `provenance.json` records each asset's purpose and SHA-256.

The evidence output default is now Phase 7. The historical optimization script's source archive is pinned to its Phase 6A location so changing output directories cannot lose that baseline. It is not rerun as a Phase 7 image-equivalence gate because Phase 6B intentionally changed the artwork. Current release QA uses the effects/hardening/browser checks instead.

The dependency set, lightweight loaders, lazy Studio renderer and memory ceilings are preserved. Existing >500 kB build chunk advisories remain; no bundle-size or FPS improvement claim is made. Manual Pages publishing and GitHub CI were prepared but not executed on a remote account.

## Remaining gate

**Local candidate gate passed. Full Phase 7 is not complete.** The beta artifact, local upgrade/removal behavior, licensing/provenance, truthful listing/disclosure drafts and media are reviewable and verified. Remaining gates are physical GPU/display benchmarking and timing calibration, retail Chrome public-site smoke tests, final name and publisher/support identity, verified public policy hosting/live disclosures, beta audience/feedback/sign-off and store submission/review. There is no public beta, hosted-policy claim or store approval.

Recommended next step: the owner completes physical/manual evidence and publisher decisions, optionally pushes the prepared source and manually publishes the static policy using [GITHUB_HANDOFF.md](../release/GITHUB_HANDOFF.md), then signs the exact artifact hash in [RELEASE_CHECKLIST.md](../release/RELEASE_CHECKLIST.md) before any distribution. No push is required for local unpacked testing. Neither this task nor the prepared workflow creates a remote repository, sends invitations or submits a store item automatically.
