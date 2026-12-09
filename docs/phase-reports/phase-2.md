# Phase 2 — Core VFX renderer

Date: 9 December 2026. **Status: complete for the reusable runtime gate.** Consolidated automated checks and all 28 native Chrome tests passed. Phase 3 has not started.

## Implemented

- Browser-free deterministic playback engine, injected scheduler, monotonic/clamped clock, pause/resume/seek, bundled registry, prepare deadline, single-loop ownership and idempotent completion/cancellation/error cleanup.
- Resource scope with bounded estimates, reverse-order cleanup, disposal-error isolation, duplicate-ownership guards and immediate disposal of late async acquisitions.
- Shared Three.js WebGL 2 stage: explicit sRGB source/output, source texture decoding/resizing, viewport/DPR/pixel caps, scene/quad/geometry ownership, compile timing and context-loss cleanup.
- Original bundled GLSL ES 3 helpers for seeded noise/fBm, SDF shapes, palettes and bounded distortion. The non-release `texture-probe` study has first-frame source alignment and stage variants, plus seeded instanced analytic particles.
- Quality/capability profiles, conservative auto tier and sustained-frame-time degradation. One selectively allocated post-processing target/output pass; low skips bloom. No Rapier, WASM, GSAP, remote shader evaluation or extra browser permission.
- Optional local Web Audio fixture (original short oscillator cue), mute default, explicit user-gesture unlock, bounded voices, silence on denial, stop/disconnect/close on cleanup.
- Playground inspector with Play/Pause/Replay/Cancel, timeline scrubbing, synthetic PNG export, source/seed/quality/duration/strength controls, optional particles/bloom/sound and throttled live timing/resource metrics. Hidden previews dispose; returning does not autoplay.
- The existing isolated browser overlay now delegates rendering/playback to the shared engine. Page eligibility, capture identity, Escape, navigation semantics and hard browser watchdogs remain browser-owned.

See [ADR 0002](../adr/0002-deterministic-runtime.md) for the custom bounded post-process and collapsed primitive modules. The study is not one of the flagship effects and is not a release preset. Static Studio source previews and the three upcoming cards remain as Phase 1 foundations; Phase 3 production effects are untouched.

## Phase-end validation

Implementation was completed before running the consolidated phase pass. Failures were corrected within that pass, and the affected checks were rerun. Actual commands and outcomes:

| Command / check                        | Actual result                                                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format --log-level warn`         | Applied consistent formatting                                                                                                                                                   |
| `pnpm validate:phase`                  | Passed, exit 0: format, lint, strict types, **87 unit tests**, both production builds/audits, reproducibility, both benchmarks and headless integration                         |
| Clean install/build, included above    | Separate temporary source copy: `pnpm install --frozen-lockfile --offline`, typecheck and both builds passed for all nine workspace projects; all output SHA-256 hashes matched |
| Headless browser suite, included above | **10 passed**, 18 native/visual checks explicitly skipped, 22.3 s; hidden-tab visibility is reserved for the native pass                                                        |
| Final test-harness correction          | `pnpm format:check && pnpm lint && pnpm typecheck` passed after adding a native visibility context without Playwright's forced-focus override                                   |
| Native stable Chrome command below     | **28 passed**, no skips, 1.3 min; includes actual hidden-tab cleanup, all six alignment cases, real context/audio lifecycle and 100 GPU cycles                                  |

The native command uses stable Chrome for Testing 159.0.8154.59, Node 22.20.0, pnpm 10.28.2 and an isolated Linux X11/Xvfb display:

```bash
DISPLAY=:99 \
PORTALFX_VIRTUAL_DISPLAY=1 \
PORTALFX_NATIVE_UI=1 \
PORTALFX_PHASE0_GATE=1 \
PORTALFX_EVIDENCE_PHASE=phase-2 \
PORTALFX_CHROME_PATH=/home/findteam/.cache/portalfx/chrome-for-testing-159.0.8154.59/chrome-linux64/chrome \
pnpm test:e2e --max-failures=1
```

This uses the isolated display setup documented in Phase 0/1. On a machine with Xvfb installed normally, use `xvfb-run -a -s '-screen 0 1920x1080x24' env PORTALFX_VIRTUAL_DISPLAY=1 PORTALFX_NATIVE_UI=1 PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-2 PORTALFX_CHROME_PATH=/path/to/chrome-for-testing/chrome pnpm test:e2e`.

Unit coverage uses a manual injected scheduler and explicitly mocked audio nodes to check time, lifecycle, invalid schemas, registry boundaries, resource budgets, late acquisition, deadlines, quality degradation and bounded analytic/fixed-step math. Browser tests separately exercise actual WebGL seek/export, actual context loss, a real Web Audio context unlock/close path, optional bloom and 100 real GPU prepare/cancel cycles. No mock is counted as Chrome permission or hardware proof.

The native pass also rechecks production extension capture/navigation, Escape, sensitive-page skips, arrival grant/revocation, delayed-capture identity, slow/failing/redirected destinations, worker termination and six t=0 zoom/DPR comparisons. Default trace/screenshot/video collection remains off; retained frames and handoff video contain only the original synthetic fixture. The manual phase-completion CI workflow now enables this full native gate explicitly; remote CI has not been executed.

All six requested DPR 1/2 and zoom 100%/125%/200% comparisons passed. Mean channel error ranged from 0 to 3.04 out of 255 (limit 5), and the fraction of samples over the per-pixel threshold ranged from 0 to 3.84% (limit 5%). Zoomed/downsampled sources have bounded resampling differences, rather than pixel equality. See the [largest observed difference](artifacts/phase-2/dpr-2-zoom-125-alignment.json), [unzoomed first frame](artifacts/phase-2/dpr-1-zoom-100-first-frame.png) and [synthetic navigation handoff](artifacts/phase-2/synthetic-handoff.webm).

Corrections during this phase's validation:

- Added a stable accessible label to the timeline slider; its changing time display no longer changes its control name.
- Protected scheduler ownership against synchronous observer cancellation, and made invalid requests release an already supplied audio adapter. Lifecycle unit coverage checks both cases.
- Disconnected the workbench's resize observer when startup throws, so an unavailable WebGL context cannot leave an observer attached to a failed preview.
- Configured the built-in browser fixture to honor native mode and the selected executable. Playwright enables focus emulation, which keeps background pages visible. The visibility check now launches a separate isolated Chrome instance, connects to its default context with the supported `noDefaults` option, and activates a second tab before checking Chrome's actual `visibilityState`. A separate session could not undo the launcher's existing override. Xvfb also requires an explicit ANGLE/SwiftShader backend for this separate browser; its initial unavailable-WebGL fallback was observed before enabling that test-only software backend. This test does not synthesize a hidden state or dispatch a fake visibility event; the native helper closes its browser and removes its temporary profile afterward. It provides lifecycle evidence, not hardware performance evidence.

## Architecture and affected modules

`packages/core/src/{runtime,resources,time,quality}.ts` own playback, resource accounting, deterministic timing and quality policy. `packages/renderer/src/` owns the Three stage, source upload, shader library, analytic instanced particles, bounded bloom and shared sample. `packages/audio/src/index.ts` contains the optional local adapter. Probe contracts are separate from release presets in `packages/contracts/src/effects.ts`.

`apps/extension/browser/overlay.ts` delegates to those packages while retaining browser lifecycle guards. `apps/playground/src/preview.ts` and `main.tsx` own the synthetic inspector and mounting. Tests live in `tests/unit/{runtime,audio}.test.ts` and `tests/e2e/runtime.spec.ts`, with the isolated visibility helper in `tests/e2e/support/native-browser.ts`; benchmark/reproducibility scripts store this phase's evidence separately. The architecture guide, asset ledger and ADR describe the same boundaries.

The internal timeline replaces a GSAP dependency for this sample; analytic particles avoid a Rapier/WASM requirement. Small shader/particle primitives remain in the renderer, with pure physics helpers in core. A custom single-target selective bloom pass avoids allocating an unnecessary pair of composer swap buffers. These scope choices are recorded in ADR 0002. No flagship effect implementation was substituted into this phase.

## Visual and performance evidence

The exported [synthetic engine frame](artifacts/phase-2/synthetic-engine-frame.png) was visually inspected: source text/cards remain correctly oriented, with the bounded wave, ring and seeded particles visible at 750 ms. The browser test scrubs away and back and requires identical rendered viewport bytes. That proves deterministic rendering for this fixture and environment, without claiming cross-driver bitwise equality.

The [runtime observations](artifacts/phase-2/runtime-benchmark.json) contain nine 1500 ms animations, three per explicit tier, with analytic particles and bloom off. Environment: headless Chromium 159.0.8154.6, Linux x86_64, viewport 1440 × 1000, DPR 1, actual engine buffer 806 × 453. All final observations retained the requested tier:

| Tier   | Particle cap | Frame interval p50 | Frame interval p95 | Peak tracked bytes |
| ------ | ------------ | ------------------ | ------------------ | ------------------ |
| Low    | 64           | 16.7 ms            | 16.7–16.8 ms       | 6,609,376          |
| Medium | 256          | 16.7 ms            | 16.7–16.8 ms       | 6,614,752          |
| High   | 768          | 16.7 ms            | 16.7–16.8 ms       | 6,629,088          |

Measured preparation was 0.3–1.4 ms and initial render submission 12.9–14.4 ms in those observations. The separate [20-mount paused observation](artifacts/phase-2/static-texture-benchmark.json) recorded a 20.1 ms first mount, 14.1 ms subsequent p50 and 17.4 ms subsequent p95. Browser/driver caches can affect later mounts. Frame intervals include browser scheduling, and preparation/submission timings are CPU wall time, not GPU completion.

The [100-cycle artifact](artifacts/phase-2/100-cycle-cleanup.json) records a 6,609,376-byte peak and zero final tracked resources/bytes/errors. Every acquisition was disposed, and the browser also checked zero engine canvases and pending RAFs. This checks application ownership and real context cleanup; it is not driver heap or GPU memory readback.

These results support keeping Auto at low, with bounded optional higher tiers and sustained-frame degradation. They do not certify higher-resolution or physical low-power hardware. Low caps DPR at 1, the draw buffer at 1280 × 720, particles at 64 and post-processing at zero. Medium/high permit larger buffers and one optional post pass, within explicit texture and memory budgets. Hardware certification remains a later gate.

The unpacked extension is **1,168,375 bytes**, including bundled notices. Playground JavaScript is **910.25 kB** minified / **248.46 kB** gzip. Vite's >500 kB chunk warning remains recorded; later production profiling may justify splitting. Both production audits passed with bundled runtime code, the expected CSP/permissions and no browser integration dependency in the standalone app. The [reproducibility artifact](artifacts/phase-2/reproducible-build.json) contains matching hashes. This workspace has no `.git` repository, so no commit was created.

## Gate and limitations

**Passed.** The same sample runs in the playground and production extension, all six initial-texture alignment cases pass, seeking is deterministic, cancellation/context loss/hidden tabs release ownership, and 100 GPU cycles end with zero tracked resources, bytes, disposal errors, canvases or RAFs. The 87 unit tests, reproducible production builds/audits and all 28 native Chrome checks passed; measured development frame intervals support the conservative Auto-low baseline. Implementation tasks and this gate are marked complete in the plan.

Physical low-power GPU, desktop/high-DPI certification, retail installation/toolbar QA and production-effect polish remain the later release matrix. No broad release/performance claim is made from headless or software-rendered observations. Proceed next to Phase 3: Black Hole, Dimensional Rift and Reality Shatter.
