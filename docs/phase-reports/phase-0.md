# Phase 0 — Browser feasibility spike

Date: 9 December 2026. Status: **functional feasibility gate complete** on stable Chrome for Testing 159.0.8154.59. Phase 1 may proceed. Broader production compatibility and retail installation checks remain release QA in Phases 4/6/7.

## Stable Chrome continuation and sign-off

The continuation run passed lint, strict typecheck, all 43 unit tests, the production audit and **20/20** browser tests in **54.3 seconds**, using stable Chrome for Testing 159.0.8154.59 on an isolated 1920 × 1080 Xvfb display. The retail Chrome folder chooser did not complete in the automated desktop environment, so this is explicitly Chrome for Testing evidence, not a claim of retail installation validation. Chrome for Testing is Google's release-channel testing build; it uses real extension APIs and real native invocations.

The added gate covers all six 100/125/200% zoom × DPR 1/2 combinations, plus an actual cross-origin recording, injected capture denial/exhaustion and actual WebGL context loss. DPR is emulated; physical high-DPI hardware and percentile performance remain Phase 6. Fault injection is labelled in the tests and is not described as an actual Chrome denial.

| DPR | Zoom | Mean RGB channel error (0–255) | Pixels changed by more than 30 |
| --- | ---- | ------------------------------ | ------------------------------ |
| 1   | 100% | 0                              | 0%                             |
| 1   | 125% | 0                              | 0%                             |
| 1   | 200% | 0                              | 0%                             |
| 2   | 100% | 2.085                          | 2.274%                         |
| 2   | 125% | 1.772                          | 1.958%                         |
| 2   | 200% | 0                              | 0%                             |

The small high-DPR differences are consistent with the capped render resolution/resampling. The comparisons exclude native scrollbars and normalize viewport coordinates. Synthetic first-draw frames were saved and visually inspected: [DPR 1 / 100%](artifacts/phase-0/dpr-1-zoom-100-first-frame.png), [DPR 2 / 125%](artifacts/phase-0/dpr-2-zoom-125-first-frame.png). They show upright text, correct card colors and aligned page regions. This is texture correctness evidence, not finished cinematic artwork.

The [3.32-second synthetic handoff recording](artifacts/phase-0/synthetic-handoff.webm) shows source `localhost:4173` → normal browser navigation → approved destination `localhost:4174`. Source and destination are separately rendered documents; a seamless cross-origin canvas is still unsupported. Only synthetic content was recorded; the extension still never persists private captures.

Native menus had different shadows and focus behavior under the host compositor. The final harness isolates its display, identifies its own Chrome window, locates the actual native menu row from the synthetic menu's separator rules, clicks it once and verifies the real Chrome menu event. No arbitrary script/event dispatch or mocked `activeTab` grant is used. The harness fails on unsupported native UI themes instead of clicking an uncertain item.

The initial Phase 0 checklist added broad production review beyond the feasibility exit gate. That review is retained below and explicitly assigned to the roadmap's production integration/hardening/release phases. The functional gate itself is satisfied: explicit snapshot playback and link navigation work on stable Chrome for Testing, cleanup/cancellation are demonstrated, arrival is independently permission-gated, ambiguous captures are discarded, and the two-stage support model is retained. This is the evidence supporting Phase 1 foundation work; it does not authorize automatic outgoing interception or a public release.

## Implemented

- Minimal pnpm/WXT MV3 workspace, strict TypeScript, pinned compatible dependencies and lockfile.
- Toolbar/shortcut action, explicit link context menu, transient screenshot capture and a Three.js WebGL 2 textured quad. This is a mechanics prototype, not a finished cinematic effect.
- Extension-wide persisted capture lease, active tab/window/document/viewport checks, one session per tab, validated messages, timeout/fallback and a single-attempt navigation marker.
- Non-blocking closed-shadow overlay with explicit Escape, pagehide, visibility, input/IME, viewport, fullscreen, context-loss and disposal paths. No layout/style/history mutation or native-link interception.
- Versioned enabled/arrival preferences; separate optional scheme/host permission with an additional exact-origin check; lightweight arrival registration and removal.
- Two local synthetic origins with anchors, redirects, slow/failing pages, downloads, new tabs, POST form, SPA, editable content, shadow links, iframe and synthetic sensitive-form cases.
- Unit tests, actual unpacked-extension browser tests, manifest/chunk/CSP build audit, navigation ADR, permission matrix and setup instructions.

The full [implementation-plan checklist](../IMPLEMENTATION_PLAN.md#phase-0--browser-feasibility-spike-36-developer-days) distinguishes completed implementation from outstanding phase checks. Tests are now run as one consolidated phase-end validation pass, not after individual tasks, per the user's 9 December instruction.

## Decisions and scope

Only the minimum workspace necessary for this spike is present. React/Tailwind/shadcn Studio, Vite playground, reusable engine packages, flagship effects, audio and physics/WASM belong to later phases. The Options page is intentionally a native diagnostic form. The basic quad uses Three.js directly and has a first unmodified source frame, then a bounded fade/warp; it is not sold as cinematic CG. See [ADR 0001](../adr/0001-navigation-strategy.md).

No install-time host access, `tabs`, `webNavigation`, debugger/history, offscreen document, remote executable code or WASM CSP allowance is added. A native shortcut conflict observed with Alt+Shift+P was resolved by choosing Ctrl+Shift+Y (Command on macOS); Chrome users can remap it. Arrival grants use explicit ports, as supported by Chrome's current documented match-pattern syntax, plus a saved exact-origin check. The final native suite passed the explicit-port grant, matching registration, arrival playback and revocation case.

## Evidence gathered during initial implementation

Environment: Linux x86_64, Node 22.20.0, pnpm 10.28.2, WXT 0.21.5, Playwright 1.65.2, Chromium 159.0.8154.6, viewport 1280 × 720 at DPR 1. Headed native tests use X11/xdotool in fresh profiles. This is not a stable Chrome/hardware performance certification.

Actual native UI observations include shortcut-granted `activeTab`, correct source capture and disposal, context-menu navigation to the second origin, Escape cancellation before commit, arrival permission grant and revocation, sensitive/focused/reduced-motion skips, image discard during an artificially delayed real capture followed by a tab switch, slow-page navigation and worker termination during playback without replay. The delay test calls the real capture API and delays only delivery. Mocked unit ports are not counted as browser proof.

The final native run recorded capture **22.9 ms**, decode **7.9 ms**, synchronous `renderer.compile` **1.7 ms**, first frame **30.7 ms** including decode/setup/compile, and total coordinator elapsed **405.3 ms** for an in-place effect. A separate observed context-menu run before the compile metric was added recorded **411.6 ms** total to navigation request. These are single development-machine samples, not p50/p95 or GPU shader-completion timings. Decode/setup and source injection are measured separately from capture; elapsed includes worker coordination. No raw pixels were logged, persisted or exported.

During native suite development, pointer-opened context menus produced intermittent item-selection failures; earlier runs failed despite individual successful observations. A phase-end attempt also found two TypeScript errors in test instrumentation, which were fixed before proceeding. The final harness waits for asynchronous menu registration, focuses the actual link, opens Chrome's context menu with native Shift+F10, sends separated navigation keys, and checks Chrome's real `contextMenus.onClicked` event before asserting extension behavior. No extension event or permission grant is mocked. The final consolidated pass below succeeded; earlier failed runs are not counted as passing evidence.

## Initial consolidated phase validation (historical)

Final phase-end run on 9 December 2026, after implementation and documentation were ready:

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
PORTALFX_NATIVE_UI=1 pnpm test:e2e
```

| Command                              | Actual result                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`     | Passed; lockfile current, no resolution changes                                  |
| `pnpm lint`                          | Passed, no findings                                                              |
| `pnpm typecheck`                     | Passed, strict TypeScript                                                        |
| `pnpm test`                          | Passed, 43 tests in 3 files                                                      |
| `pnpm build`                         | Passed, production bundle and manifest/chunk audit; 823,003 total unpacked bytes |
| `pnpm test:e2e`                      | Passed, 2 headless tests; 10 native checks explicitly skipped                    |
| `PORTALFX_NATIVE_UI=1 pnpm test:e2e` | Passed, all 12 tests, no skips, 25.2 s                                           |

The latest full validation batch exited 0. Lint/typecheck/unit/build/headless checks were repeated together as part of correcting the phase-end failures; there are no per-task validation runs under the updated workflow.

The build audit checks no broad installed hosts, no static injection, incognito off, no externally connectable bridge, restrictive CSP, exact built script paths, no web-accessible resources and no development HMR or remote executable imports. No WASM is used, so testing a WASM physics adapter is deferred.

## Production QA carried to Phases 4/6/7

Use only synthetic fixture pages and an isolated stable Chrome profile. Do not save real browsing pixels.

- [ ] Load `apps/extension/.output/chrome-mv3` via `chrome://extensions` and use the mouse toolbar action, shortcut and explicit link menu.
- [x] Inspect synthetic first frames at 100/125/200% zoom and emulated DPR 1/2; repeat physical hardware/narrow/ultrawide review in Phase 6.
- [x] Record synthetic outgoing → cross-origin navigation → independently approved arrival; retain the two-stage limitation.
- [ ] Exercise download/new-tab/frame/shadow links, password/payment-like fixtures, contenteditable, IME, fullscreen, resize, scroll, BFCache, restricted pages and failed injection.
- [ ] Terminate/restart the worker before capture, during capture, just before commit and immediately after a commit attempt; verify no retries/duplicate navigation.
- [ ] Exercise capture denial, rapid actions/capture-limit exhaustion, simultaneous windows, focus changes, permission denial/removal and disabling the extension during playback.
- [ ] Trigger WebGL context loss and repeat playback/cancellation; inspect no stuck overlay, no idle RAF/canvas, and disposal/bitmap cleanup.
- [ ] Inspect local/session storage and extension requests: no screenshot/history persistence and no external runtime network requests.

## Gate and next step

The functional Phase 0 gate is passed on stable Chrome for Testing. Proceed with Phase 1 workspace/playground and shared contracts. Retail installation, broader lifecycle, physical GPU/DPR and release QA remain explicitly pending in the applicable later phases. Do not start flagship effects before their engine/runtime gates, and do not weaken capture identity checks or claim seamless cross-origin continuity.
