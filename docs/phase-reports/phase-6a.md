# Phase 6A — Engineering optimization

Date: 9 December 2026. Status: **engineering subphase complete; scoped exit gate passed**. Full Phase 6 is incomplete.

The repository had no `docs/PROGRESS.md` and no separate 6A checklist. Both now record the user's engineering-only scope and leave hardware/privacy/release work pending.

## Implementation and review

- Reviewed the Phase 5 implementation/report, Sections 7/9 visual/performance acceptance and previous software-rendering limitations.
- Preserved the pre-edit core/renderer/effect source in the baseline archive before changing engine files.
- Avoid unchanged capped-buffer resize/target reallocations; keep logical aspect updates and real-resize cleanup.
- Move direct/offscreen/bloom shader readiness into cancellable effect preparation; retain the existing passes, source/color/alpha math and browser deadlines.
- Tighten resource scopes to the existing tier/caller minimum, with bloom depth included in estimates.
- Reuse Shatter neighbor scratch, remove quaternion-array/stepper churn, skip unchanged transforms/uploads, and reuse Rift's smooth spine value.
- Use bounded cached frame samples for p50/p95.
- Correct benchmark render surfaces and add a direct synthetic before/after harness, shader-link/resize observations, deterministic visual comparison, CPU geometry/solver sampling and 100 cancellation cycles.

See [ADR 0005](../adr/0005-engineering-optimization.md) for decisions and metric definitions. No new dependencies, permissions, product flows or global caches. Studio presets/settings, exact-origin rules, capture identity and navigation remain preserved.

Files changed by area:

- Engine: `packages/core/src/{frame-samples,index,resources,runtime}.ts`, `packages/renderer/src/{stage,bloom,probe}.ts`, each flagship effect's `index.ts`, `packages/effects/src/reality-shatter/{fracture,physics}.ts`, and `packages/effects/src/dimensional-rift/shaders.ts`.
- Developer fixtures: `apps/playground/{benchmark.html,vite.config.ts}`, `apps/playground/src/{benchmark,preview}.ts`, `scripts/{benchmark-effects,compare-optimization,evidence}.mjs`, root `package.json`, CI evidence-phase selection.
- Coverage: `tests/unit/optimization.test.ts`, `tests/e2e/optimization.spec.ts`, native browser/integration diagnostics and current Studio permission selectors, `tests/e2e/support/evidence.ts`.
- Browser regression repair: `apps/extension/entrypoints/popup/main.tsx` closes the native popup after Play acknowledgement so its queued source-focus check can succeed.
- Records: implementation plan, progress, this report and ADR 0005; original synthetic images, raw JSON, baseline source archive and failed-run log under `artifacts/phase-6a/`.

The popup repair is a bounded deviation discovered in final regression validation: the Phase 5 UI acknowledged Play but retained native popup focus. Real Chrome skipped before injection/capture. Closing after the acknowledgement restores the established Play workflow without weakening focus checks or changing permissions. The native test waits for the real popup's ready/focused button and still presses native Enter; an options view observes same-extension popup readiness without activating a different tab. It also verifies real capture, completion and popup disposal. No mocked activeTab grant.

## Phase-end validation

Run after all implementation/coverage is complete, then fix failures within this consolidated phase pass:

```bash
PORTALFX_EVIDENCE_PHASE=phase-6a pnpm format --log-level warn
PORTALFX_EVIDENCE_PHASE=phase-6a pnpm validate:phase
PORTALFX_EVIDENCE_PHASE=phase-6a pnpm benchmark:optimization
```

Consolidated automated pass: formatting, ESLint, strict TypeScript, **109 unit tests in nine files**, both production builds/audits, frozen offline reproducible build hashes, static/runtime/full-surface **48-case effect benchmarks**, and **23 headless browser tests passed / 50 native checks explicitly skipped** (1.1 minutes). Exit status 0. The comparison command passed separately against the preserved engine. After the final native-test assertion change, `pnpm lint` and `pnpm typecheck` passed again; product output is unchanged from the reproducibility pass.

The production extension is **2,008,295 bytes** unpacked. Studio's WebGL chunk remains lazy at 593,895 bytes; the build retains its >500 kB chunk advisory. There is no bundle-size reduction claim. The benchmark's additional standalone entry shares the engine chunk and is not exposed by the extension manifest.

Native recipe (real built extension, Chrome for Testing `159.0.8154.59`, isolated X11 without a window manager):

```bash
LD_LIBRARY_PATH=/home/findteam/.cache/portalfx/xvfb/root/usr/lib/x86_64-linux-gnu \
  /home/findteam/.cache/portalfx/xvfb/root/usr/bin/Xvfb-portalfx :99 \
  -screen 0 1920x1080x24 -nolisten tcp -ac -pn > /tmp/portalfx-xvfb.log 2>&1 &
portalfx_display_pid=$!
trap 'kill "$portalfx_display_pid" 2>/dev/null || true' EXIT
DISPLAY=:99 PORTALFX_VIRTUAL_DISPLAY=1 PORTALFX_NATIVE_UI=1 \
  PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-6a \
  PORTALFX_CHROME_PATH=/home/findteam/.cache/portalfx/chrome-for-testing-159.0.8154.59/chrome-linux64/chrome \
  PLAYWRIGHT_JSON_OUTPUT_NAME=docs/phase-reports/artifacts/phase-6a/native-browser-results.json \
  pnpm test:e2e --max-failures=5 --reporter=list,json
```

Failures found and addressed during the phase-end pass:

- The first lint attempt rejected `window` in the Node comparison script; browser-evaluated code now uses `globalThis`.
- Async preparation exposed a workbench observation gap: eight existing tests read null metrics before ready. The workbench now publishes its actual preparing metrics immediately; runtime observer semantics are unchanged.
- The first full native run passed 69/72. It exposed the popup focus regression above, stale Phase 4 permission test label/status casing, and an intermittent explicit fail-destination cancellation. `native-first-run.log` preserves that failure, rather than replacing it with a pass claim. Diagnostic runs retained native input and did not retry uncertain navigation or relax deadlines. Native outcome investigation/final results follow below.
- Diagnostic test development first tried observing the native popup through `context.pages()`; Chrome does not expose that popup there. The final same-extension view observer waits for readiness successfully. Actual popup diagnostics then confirmed Play was acknowledged but skipped before injection/capture; the popup-close repair resolved it. Permission decline now uses the current `Arrival origin` label and case-insensitive declined-status assertion.
- With repairs, the exact three previously failing cases passed **15/15 across five repetitions**, via the native recipe above with `--grep 'explicit fail destination|a Chrome-assigned action shortcut|declining Chrome arrival permission' --repeat-each=5 --max-failures=5 --reporter=list,json`. Results are in `native-diagnostic-results.json`. The earlier isolated navigation cancellation had snapshot capture and no first-frame metrics; its underlying trigger was not established. No watchdog, cancellation guard or navigation retry rule was weakened to obtain the later passes.

**Final native result: 73/73 passed, zero skipped, zero retries/flaky outcomes in that run, exit status 0 (4.0 minutes).** [Native JSON](artifacts/phase-6a/native-browser-results.json) and `native-final-run.log` record the complete run. It covers actual activeTab/captured pixels, native action popup/menu and permission grant/decline/revocation, capture races, cancellation/stale-worker/navigation failure paths, BFCache, approved arrival, all effects, DPR/zoom alignment, synthetic handoff recording, context loss, Studio/presets and 100-cycle probe resource/canvas/RAF cleanup. The previous cancellation remains a recorded intermittent observation; the final run is not proof that its unidentified trigger is impossible on every desktop.

Command output is retained in `consolidated-validation.log`, `optimization-comparison.log`, `native-diagnostic.log`, `native-first-run.log` and `native-final-run.log`. The comparison preceded the final popup/coverage repairs; engine source/render math stayed unchanged after that comparison. The final consolidated build includes the popup repair and cancellation coverage.

## Evidence and limits

The archive is source code, not browsing imagery. All benchmark images use original synthetic fixtures. Baseline/candidate runs use the same frozen dependencies, harness, browser, requested dimensions and parameters. CPU submission, readiness latency, frame scheduling, source preparation and tracked estimates are separate observations; they are not GPU completion or driver-memory readback. Software/headless measurements do not certify reference hardware or all initial frame targets.

Raw results: [optimization comparison](artifacts/phase-6a/optimization-comparison.json), [full-surface effects matrix](artifacts/phase-6a/effects-benchmark.json), [runtime benchmark](artifacts/phase-6a/runtime-benchmark.json) and [reproducible builds](artifacts/phase-6a/reproducible-build.json). The baseline archive SHA-256 is `c9d97a57e9d04548e4bd02e5a02ec7ec91602f5c1f11dc8f1535541301622700`.

- All 18 before/after frames were byte-identical: mean/max channel error 0, changed fraction 0. Each flagship effect covers in-place 0/25/55/100%, outgoing 60% and arrival 40%, at 640 × 360 medium with bloom. Existing browser artwork/source-alignment tests additionally exercise actual captured textures. These representative comparisons do not exhaust every parameter combination.
- Shader links after readiness: bloom scenarios 3 baseline → 0 candidate; no-bloom low scenarios 0 → 0. The preparation wait is now visible in readiness latency. This removes links from playback rather than eliminating their cost.
- 100 Shatter medium/bloom prepare-seek-cancel cycles, five unchanged resizes per cycle: no additional owned acquisitions on unchanged resize; zero owned live resources/bytes/errors after every cycle, created = disposed; zero remaining canvases. Peak tracked bytes 8,646,056. Counters do not prove a driver heap is empty.
- Cancellation while awaiting actual shader readiness is covered with delayed completion delivery: real compilation occurs, then cancellation must release ownership and prevent late bloom preparation/mounting. This is controlled fault injection, separate from the native Chrome invocation/permission proof.

Headless Chromium `159.0.8154.6`, Node `22.20.0`, Linux; one synthetic 1280 × 720 source, seed 159, 600 ms timeline, two sequential fresh-context repetitions per variant, alternating order. Driver shader caches may be shared; these are not cold-machine measurements. Ranges below are the two per-playback p95 observations, not a pooled statistical confidence interval. Dense Shatter uses impulse mode (120 medium / 220 high shards).

| Effect / tier / actual buffer   | Baseline frame p95 ms | Candidate frame p95 ms | Baseline ready ms | Candidate ready ms |
| ------------------------------- | --------------------: | ---------------------: | ----------------: | -----------------: |
| Black Hole low / 1280 × 720     |           149.9–166.6 |            133.3–133.4 |         15.5–17.4 |          23.7–26.0 |
| Black Hole medium / 1920 × 1080 |           249.9–250.0 |            249.9–266.6 |         17.6–18.1 |          54.8–57.5 |
| Rift low / 1280 × 720           |           233.4–250.0 |            199.9–200.0 |         16.4–20.3 |          24.8–29.9 |
| Rift medium / 1920 × 1080       |           366.7–400.0 |            333.4–383.3 |         17.1–17.4 |          54.7–57.3 |
| Shatter medium / 1920 × 1080    |           133.3–133.4 |            133.4–149.9 |         20.4–22.7 |          59.4–64.9 |
| Shatter high / 2560 × 1440      |           233.4–250.0 |            216.6–233.3 |         27.8–29.1 |          81.9–91.5 |

High requests CSS 1920 × 1080 at supplied DPR 2 and is capped to 2560 × 1440. The browser page itself has DPR 1; this tests the renderer input/cap, not a physical high-DPI display. Full-buffer 16.7/33.3 ms initial targets are **not met** here. No overall FPS improvement is claimed; some cases worsen. Quality/visual architecture is retained, with physical-device tuning left in full Phase 6.

Shatter CPU microbenchmarks (30 repetitions, first excluded from warm summaries; solver column measures 90 evaluations, not one frame):

| Shards / operation | Baseline warm p50 / p95 ms | Candidate warm p50 / p95 ms |
| ------------------ | -------------------------: | --------------------------: |
| 48 / geometry      |                  0.5 / 1.4 |                   0.4 / 1.3 |
| 48 / solver batch  |                  1.1 / 2.6 |                   1.0 / 1.7 |
| 220 / geometry     |                  6.1 / 7.8 |                   6.1 / 9.5 |
| 220 / solver batch |                  5.1 / 5.5 |                   5.4 / 6.7 |

The 220-shard CPU result shows no throughput improvement. Retained structural changes remove temporary records/arrays/stepper objects and duplicate evaluations, but no measured GC or universal CPU speedup is claimed. Checksums match exactly (48: `2407.235947432928`; 220: `10901.481736662827`).

Tracked peaks increase where the previously omitted depth attachment is counted: Black Hole medium 36,897,960 → 45,192,360 bytes; high Shatter 63,315,800 → 78,061,400. This is corrected accounting for the existing target, not extra attachments. Preallocation moves attachment creation into preparation. All measured candidates remain within the existing caller/tier budgets.

The high-buffer benchmark uses its default 128 MiB resource scope. Its 78,061,400-byte result is **not** evidence of headroom inside the live overlay's stricter 64 MiB ceiling. A comparable full-buffer high/bloom request can fail preparation under that ceiling; the existing bounded cleanup/visual-skip behavior applies. No caller ceiling was raised. Reference-device quality/fallback tuning, maximum-resolution overlay certification and driver-memory measurements remain full Phase 6 work.

## Gate

**Passed for Phase 6A engineering optimization only.** Redundant playback shader linking and unchanged-size attachment churn are removed; representative imagery is unchanged, deterministic seeking/source restoration and ownership cleanup pass, and the completed browser/Studio workflows pass the built-extension native regression matrix. `docs/PROGRESS.md` records the actual results and constraints before this completion entry.

Outstanding risks: the recorded earlier navigation cancellation has no established trigger; high-density CPU speed and full-buffer frame targets remain unresolved; tracked memory excludes driver allocations and the largest developer run does not fit the live overlay's smaller ceiling. Native tests run in isolated Linux Xvfb, not every physical desktop/compositor or retail Chrome installation. No store approval or release-readiness claim.

Recommended next step: remaining Phase 6 reference-device performance/maximum-overlay tuning, broad privacy/accessibility review and policy, message/preset fuzzing, representative public-site/retail smoke tests, and ZIP/security/rights audit. These remain unchecked in the plan. For manual regression on a physical desktop, build with `pnpm build`, load `apps/extension/.output/chrome-mv3` unpacked in an isolated retail Chrome profile, run `pnpm fixtures`, and exercise popup Play, the assigned shortcut, all three effects, context-menu navigation/cancellation, exact-origin arrival grant/decline/removal and Studio preset/hidden-tab controls on the two localhost fixture origins. Record the named GPU/browser/DPR/tier and actual measurements; this report does not label those pending checks as passed.
