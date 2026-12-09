# Phase 1 — Workspace foundation

Date: 9 December 2026. **Status: complete for the workspace foundation gate.** Consolidated checks, clean-install build reproducibility and native Chrome regression validation passed. Phase 2 has not started.

Phase 0's functional browser gate passed on stable Chrome for Testing 159.0.8154.59: 20 browser tests, all six synthetic zoom/DPR comparisons, a handoff recording, capture fault/exhaustion fallbacks and context-loss cleanup. Proceeding with the planned foundation now is supported by that evidence. Retail Chrome installation, broad lifecycle and hardware-performance review remain release gates in Phases 4/6/7; this does not authorize automatic link interception or seamless cross-origin compositing.

## Implemented

- Seven pnpm workspaces: extension, playground, contracts, core, fixtures and UI plus root tooling. Exact versions, a frozen lockfile and Node 22.20.0/pnpm 10.28.2 are pinned.
- Contracts for IDs, safe parameter/preset data, quality/stages, requests, message envelopes, status responses and versioned preferences. Schema 2 preserves schema 1 enabled state and approved origins; corrupt/future data recovers disabled. The worker serializes settings writes and applies capture opt-out and exclusion policy.
- Browser-free core lifecycle/renderer/audio/physics interfaces, bounded seeded RNG and error types. Lint rejects browser/React/Three imports or browser globals in core/contracts; shared code cannot import apps/tests.
- Basic React 19/Tailwind v4/shadcn-style local UI primitives, popup and full-page Studio. Static synthetic source previews, persistent effect selection, capture toggle, permission controls and diagnostics work without a server. The three flagship effects are explicitly marked unimplemented. The toolbar popup has an explicit play button; a separate shortcut preserves direct `activeTab` invocation.
- Independent Vite playground with actual Three.js WebGL 2 texture upload, sRGB output, source controls and visibility/disposal behavior. UI state is Zustand, outside rendering. No animation loop, capture or Chrome dependency is introduced in this app.
- Original synthetic page art and SVG reference board, attribution ledger and deterministic bundled license-notice generation from installed runtime dependencies.
- Formatter, import-boundary linting, root commands, production audits, task/PR/phase/benchmark templates, architecture guide and manual-only phase-completion CI workflow.

No flagship effect or reusable animation runtime is implemented in this phase. The static probe helper belongs to the standalone app until Phase 2 introduces reusable renderer/resource ownership. No unnecessary primitive packages, backend, WASM, audio assets, automatic link interception or broad installation permissions are added.

## Architecture and scope decisions

The existing content controller and snapshot transport stay browser-owned. Shared contract modules have no browser APIs; pixel payloads remain transient and never enter preference/status data. Studio's 2D source and playground's WebGL source use the same original fixture. React owns UI controls and mounting, with deterministic math and draw code in separate modules. The workbench replaces its canvas when source settings change so disposed/lost contexts are not reused.

CI uses `workflow_dispatch` rather than per-push/per-task triggers to respect the user's phase-end validation requirement. The configured GitHub workflow has not been run remotely. Retail Chrome install/toolbar verification and production hardware compatibility remain the later release matrix. Phase 0's stable Chrome for Testing evidence remains linked in its report.

## Consolidated phase validation

Implementation was completed before this phase's validation pass. Failures found during the pass were corrected and the consolidated commands rerun. Exact final commands and outcomes:

| Command                                     | Actual result                                                                                                                                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`            | Passed; all seven workspaces resolve from the lockfile                                                                                                                                                              |
| `pnpm format --log-level warn`              | Applied consistent source formatting                                                                                                                                                                                |
| `pnpm validate:phase`                       | Passed, exit 0: format check, lint, strict types, 69 unit tests, both production builds/audits, clean reproducibility verification, static benchmark, headless integration                                          |
| `pnpm verify:reproducible` (included above) | Passed in a separate temporary source copy with no installed dependencies or build output; `pnpm install --frozen-lockfile --offline`, typecheck and both builds succeeded; every production output SHA-256 matched |
| `pnpm test:e2e` (included above)            | Five headless browser tests passed; 18 native/visual checks explicitly skipped                                                                                                                                      |
| Native stable Chrome command below          | All **23** tests passed with no skips in **58.1 s**                                                                                                                                                                 |

```bash
DISPLAY=:99 \
PORTALFX_VIRTUAL_DISPLAY=1 \
PORTALFX_NATIVE_UI=1 \
PORTALFX_PHASE0_GATE=1 \
PORTALFX_CHROME_PATH=/home/findteam/.cache/portalfx/chrome-for-testing-159.0.8154.59/chrome-linux64/chrome \
pnpm test:e2e --max-failures=1
```

The native run used the isolated Xvfb display described in the Phase 0 report, Linux x86_64, Node 22.20.0 and stable Chrome for Testing 159.0.8154.59. On a machine with normal Xvfb installed, use `xvfb-run -a -s '-screen 0 1920x1080x24' env PORTALFX_VIRTUAL_DISPLAY=1 PORTALFX_NATIVE_UI=1 PORTALFX_PHASE0_GATE=1 PORTALFX_CHROME_PATH=/path/to/chrome-for-testing/chrome pnpm test:e2e` instead of the machine-specific display setup.

Native coverage preserves snapshot playback, explicit context-menu navigation exactly once, Escape cancellation, arrival approval/removal, stale-tab capture discard, slow/failing/redirected destinations and worker termination. It also reruns all six zoom/DPR alignment cases, the synthetic handoff recording and capture fault/exhaustion/context-loss cleanup against the Phase 1 build. Foundation flows verify settings migration, disabled state, persistent selection and capture opt-out, popup state and synthetic texture/theme changes with no unexpected remote requests. Native mouse toolbar invocation and a complete popup Play interaction remain part of the retail installation matrix; the popup page itself is tested, while direct invocation is proven through the separate shortcut/context menu.

Corrections made during this pass:

- Added the Node `AbortSignal` lint global for the bounded benchmark fetches.
- Merged optional settings patches field by field so `undefined` cannot erase required values, while explicit `false` remains respected; added a boundary test for this behavior.
- Used WXT's Options entrypoint metadata for `open_in_tab`, because entrypoint generation overrides the root manifest value. The production audit caught and now enforces the result.
- Updated controlled UI settings optimistically during writes and restored the previous value on failure; this fixed the popup checkbox reverting before its asynchronous worker response.

The phase report does not count the earlier failing runs as passes. Remote GitHub CI was configured but not executed. This workspace has no `.git` repository, so no commit was created; the exact lockfile is present and its reproducibility is verified.

## Visual and performance evidence

Synthetic UI artifacts were saved and visually inspected: [Studio](artifacts/phase-1/studio-foundation.png), [narrow Studio](artifacts/phase-1/studio-mobile.png), [popup](artifacts/phase-1/popup-foundation.png), [standalone playground](artifacts/phase-1/playground-foundation.png). These show the actual local UI and fixture textures, not production-effect previews. Original assets and the reference board are listed in `assets/ATTRIBUTION.md`.

The final [static texture observation](artifacts/phase-1/static-texture-benchmark.json) recorded **36.3 ms** for first mount, **15.5 ms** subsequent p50 and **20.2 ms** subsequent p95 across 20 mounts (one first-use sample and 19 subsequent mounts). Environment: headless Chromium 159.0.8154.6, Linux x86_64, 1280 × 900 viewport, DPR 1. These values measure CPU wall time for synthetic drawing, a fresh renderer and first render submission. They are not GPU completion, cinematic animation frame rate, or hardware-tier certification. New contexts are created on each source replacement; subsequent mounts can benefit from browser/driver caches.

The unpacked extension is **1,148,578 bytes**, including runtime notices. The playground JavaScript is about **881 kB** minified (about **239 kB** gzip). Vite reports its standard >500 kB chunk warning; it is recorded here rather than treated as a release performance result. The workbench is an explicit local tool and is never injected into visited pages. Runtime splitting and quality/resource budgets belong to Phase 2/6.

The [reproducibility artifact](artifacts/phase-1/reproducible-build.json) records matching output hashes from the original workspace and a clean offline/frozen install. Both production audits found only bundled runtime code and the expected permissions/CSP. License notices include the installed production dependency texts and original-art provenance.

## Gate

**Passed.** Clean/frozen installation, formatting/lint/types, 69 unit tests, reproducible production extension and playground builds/audits, sample-texture rendering and all 23 native Chrome regressions passed. Proceed to Phase 2: reusable renderer/resource ownership, deterministic effect lifecycle/clock, capability/quality policy and the playground inspector. The current quad/static texture probe is not the production runtime. Cinematic effects remain Phase 3; retail installation, physical GPU and broad lifecycle QA remain explicit later release gates.
