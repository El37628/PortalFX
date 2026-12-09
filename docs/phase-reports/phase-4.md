# Phase 4 — Production browser integration

Date: 9 December 2026. **Status: complete for the production browser integration gate.** Consolidated automated validation and all 67 native Chrome checks passed. Phase 5 has not started.

## Implemented

- Production manifest copy, keyboard-opened popup action, existing explicit shortcut and idempotent link-menu repair on install/startup.
- A lightweight isolated page controller before capture, with document/session reservation, strict expiry, cancellation tombstones and no renderer. The heavy overlay is separately injected only after source checks, and registration alone cannot start playback.
- Conservative extension-wide persisted capture gate, trusted-only session bootstrap, corrupt-lease refusal, bounded capture/prepare/play/navigation waits, per-tab generations and final document/viewport/policy checks.
- Ordered session transitions, synchronous commit-attempt guard, persisted marker before Chrome navigation, ambiguous-result refusal and no restart replay. Renderer timeout can fail open for a still-valid explicit link; Escape and source invalidation prevent commit.
- Exact-origin optional arrival grants/registration, per-document receipts, a ten-second ready/ticket TTL, redirect matching, revocation checks and cleanup. Arrival is procedural and takes no screenshot.
- Active capture/render cancellation for Escape, resize, scroll/visual viewport, hidden page, focus, IME, reduced motion, fullscreen, sensitive DOM changes and extension invalidation. History traversal/BFCache restoration does not restart an old effect.
- Exact-origin exclusion controls in Studio, applied before capture/injection and arrival registration. Sensitive file/card/OTP/password/PDF/dialog contexts skip. Native links, SPA routing, POST forms and browser controls remain unchanged.
- Unit and actual-browser fixture coverage for the new lifecycle/permission/failure paths. Scripts and synthetic evidence honor `PORTALFX_EVIDENCE_PHASE` so later runs preserve earlier phase artifacts. Production audits enforce lightweight entrypoint size and absence of renderer code.

## Architecture and scope

See [ADR 0004](../adr/0004-production-browser-sessions.md). The main changes are in `apps/extension/entrypoints/{background,controller.content,overlay.content,arrival.content}.ts`, `browser/{coordinator,safety,arrival-policy,controller,page-guard}.ts`, message/settings contracts, Studio/popup controls and `tests/e2e/integration.spec.ts`.

No new required permission, remote service, capture persistence, automatic link interception or destination prefetch is introduced. Site exclusions are a bounded addition to the existing Studio shell; the full Phase 5 live-preview/preset UX remains untouched. Physical GPU certification, broader public-site compatibility and retail store/install QA remain later gates.

## Consolidated phase validation

Implementation and coverage were completed before starting checks. Failures found during the phase-end pass were corrected inside that pass; no per-task testing workflow was introduced. The final consolidated rerun uses:

```bash
PORTALFX_EVIDENCE_PHASE=phase-4 pnpm format --log-level warn
PORTALFX_EVIDENCE_PHASE=phase-4 pnpm validate:phase
```

The full native command is:

```bash
DISPLAY=:99 \
PORTALFX_VIRTUAL_DISPLAY=1 \
PORTALFX_NATIVE_UI=1 \
PORTALFX_PHASE0_GATE=1 \
PORTALFX_EVIDENCE_PHASE=phase-4 \
PORTALFX_CHROME_PATH=/home/findteam/.cache/portalfx/chrome-for-testing-159.0.8154.59/chrome-linux64/chrome \
PLAYWRIGHT_JSON_OUTPUT_NAME=docs/phase-reports/artifacts/phase-4/native-browser-results.json \
pnpm test:e2e --max-failures=5 --reporter=list,json
```

The official Chrome for Testing executable and cached isolated Xvfb setup are the same as Phase 2. On a standard Xvfb installation, prefix the environment command with `xvfb-run -a -s '-screen 0 1920x1080x24'` instead of specifying `DISPLAY=:99`. Remote CI is manual only and has not been run.

| Check                                        | Actual outcome                                                                                                                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm validate:phase`                        | Passed, exit 0: formatting, lint, strict types, **104 unit tests across eight files**, both builds/audits, reproducibility, three benchmark scripts and headless browser tests                     |
| Frozen/offline reproduction (included above) | Passed in a clean temporary source copy: all ten workspace projects installed with `--frozen-lockfile --offline`, typechecked and built; all output SHA-256 hashes matched                         |
| Headless browser suite (included above)      | **17 passed**, 50 native-only checks explicitly skipped, **56.2 s**                                                                                                                                |
| Native Chrome suite                          | **67 passed**, no skips, failures or flaky results; **224.0 s** on Chrome for Testing **159.0.8154.59** / isolated Xvfb. [Machine-readable results](artifacts/phase-4/native-browser-results.json) |

API delay/storage/navigation fault injections and the injected IME event remain distinct from actual Chrome permission grants, capture, navigation and history behavior. Earlier failing runs are documented below and are not counted as passes. The final native run also closes Phase 3's pending isolated-display focus/menu regression check.

Corrections and observations from this pass:

- Fixed strict TypeScript declarations for the optional prerendering property, the Chrome context-menu configuration union and a native popover test; imported Node's `Buffer` explicitly for the production audit.
- Updated the foundation assertion for Studio's accurate source-preview copy. Preference reads now wait for queued writes, preventing activation from racing a disable/exclusion update.
- Capture and renderer preparation now share a hard 250 ms deadline. The delayed-capture concurrency check uses a 50 ms delivery delay within that budget; cancellation tests deliberately exceed it. Timing is not widened merely to make a renderer appear.
- Chrome left proposed action-popup default shortcuts unassigned in the isolated profile. The default binding was removed. The test assigns an action shortcut through Chrome's settings UI, sends a real native keypress, opens the actual popup, and activates its focused Play button. The direct Ctrl+Shift+Y shortcut remains separate. A programmatic popup opening was not counted as an invocation-grant pass.
- A focused shadow link with the same URL as an ordinary page anchor could pass URL-only classification. The controller now requires the actual focused anchor to belong to the top document. Native mouse and keyboard context menus pass; shadow/frame/download/new-tab targets are skipped.
- History restoration now waits for the actual navigation commit rather than a new `load` event, which BFCache need not fire. A native rerun observed a persisted same-document restoration, one prior arrival mount and no new mount or capture on return; the final full run records its own [history artifact](artifacts/phase-4/history-restore.json).

The extended native matrix covers real permission denial, capture without a grant, capture-period Escape/resize/scroll/focus/reduced-motion/fullscreen, source navigation/closure, modal/popover changes, concurrent invocations, unrelated background navigation, stale/late messages, corrupt leases, exclusions, menu target classification, storage failure, a real navigation with a lost acknowledgement, worker termination before/after its marker, arrival revocation, real ten-second loading/ready expiry, redirects and history restoration. Fault injection is explicitly labeled in the tests; all pixel captures and successful navigations still use actual Chrome APIs.

## Measured constraints and retained evidence

The production extension is **1,347,326 bytes** unpacked, including notices. Its guard entrypoint is about **108 kB** and arrival loader about **4 kB**; the heavy overlay is loaded separately. The audit enforces no renderer code in either lightweight entrypoint. Playground JavaScript is **972.19 kB** minified / **265.97 kB** gzip; Vite's >500 kB warning remains recorded. No dependency or required permission was added. The [clean-build artifact](artifacts/phase-4/reproducible-build.json) records the exact matching output hashes. This workspace has no Git repository, so no commit was created.

Benchmarks ran on Linux x86_64, Node 22.20.0, pnpm 10.28.2 and headless Chromium 159.0.8154.6 with software WebGL. The [20-mount observation](artifacts/phase-4/static-texture-benchmark.json) measured **13.3 ms** first mount, **15.1 ms** subsequent p50 and **16.8 ms** subsequent p95. The [runtime probe](artifacts/phase-4/runtime-benchmark.json) recorded nine animations, three per tier, with p95 intervals **16.7–16.8 ms**, all requested tiers retained, and zero live resources afterward.

The [48-run flagship benchmark](artifacts/phase-4/effects-benchmark.json) preserves slow observations. Low-tier Black Hole p95 ranged **33.4–50.0 ms**; low Dimensional Rift **33.4–233.3 ms**; low Reality Shatter (analytic/impulse) **16.7–33.3 ms**. Medium/high bloom also exceeds the preferred frame target under software rendering. Every run ended with zero tracked resources, and the largest tracked peak across all tiers was **9,323,752 bytes**. These are viewport-constrained synthetic buffers, not full-resolution hardware measurements. Auto remains low. Phase 6 must measure and adjust physical-device quality tiers; this integration phase does not claim those performance targets passed.

Frame intervals include browser scheduling; first-render timings are CPU submission, not GPU completion. Owned-byte counters are estimates rather than driver-memory readback. Capture/prepare has a shared 250 ms hard budget, explicit navigation a 700 ms watchdog and arrival a 500 ms watchdog; these are enforced deadlines, not claims of measured percentile performance.

All frames, effect snapshots, synthetic handoff video and test artifacts remain under this phase's artifact directory. Captures contain only original fixtures. The browser suite also rechecks deterministic seeking, actual WebGL context loss, real opt-in Web Audio lifecycle, 30 mixed flagship cycles and 100 probe cancellation cycles. No real browsing imagery is saved.

All six initial-source alignment comparisons passed at requested DPR 1/2 and zoom 100%/125%/200%. Mean channel error was **0–3.04 / 255** (limit 5), and changed-sample fraction **0–3.84%** (limit 5%). See the [largest observed difference](artifacts/phase-4/dpr-2-zoom-125-alignment.json) and [synthetic handoff video](artifacts/phase-4/synthetic-handoff.webm). This is fixture resampling/alignment evidence, not physical-display certification.

The final [history artifact](artifacts/phase-4/history-restore.json) confirms actual BFCache use and the same restored document, one existing arrival mount, no replay and no capture. The [100-cycle cleanup artifact](artifacts/phase-4/100-cycle-cleanup.json) confirms zero final live resources, bytes and disposal errors; tests separately assert zero engine canvases and pending RAFs.

## Exit gate

**Passed.** The final complete native suite verifies no duplicate explicit navigation, no stuck overlay, no stored pixels and unchanged native links/SPA/POST behavior in the fixture matrix. Source-identity uncertainty prevents screenshot delivery. Capture failures and renderer/watchdog failures settle; cancellation prevents pre-commit navigation; ambiguous commits and worker restarts never retry. Exact grants, revocation, expiry, redirects, duplicate arrival and BFCache behavior are verified against the production extension.

The plan marks Phase 4 complete. Proceed to **Phase 5 — Studio and customization**. Physical GPU/tier certification, representative public-site compatibility, retail installation/mouse-toolbar QA and store review remain Phases 6/7. The recorded software frame-time failures remain unresolved performance targets for Phase 6; no broad release-readiness claim follows from this integration gate.
