# Phase 8A — Experimental left-click transitions

10 December 2026. User-requested local expansion, not public release approval.

## Implementation and decisions

- Default-off `leftClickEnabled` and separate `leftClickOrigins` (schema v4, strict v1/v2/v3 migration). Exact-origin optional permission requests from popup/Studio; independent approvals share a Chrome host grant safely with arrivals. Master pause/exclusions/revocation reconcile registrations and refresh existing documents without reload.
- GPU-free runtime loader, top document only, trusted unmodified ordinary same-tab anchors only. Existing page handlers run before the window bubbling listener; already prevented events, special targets/referrers, downloads, fragments, forms, editors, shadow links and sensitive contexts bypass interception. `data-portalfx-skip` is an explicit site opt-out.
- Existing coordinator/controller/overlay and effect implementation reused. The coordinator never calls the capture port for automatic clicks, even with an existing activeTab grant. No new permissions or dependencies; `0.1.1-beta.1` distinguishes this local build from Phase 7's earlier candidate.
- The isolated source document owns a 700 ms fallback timer and the only navigation call, `location.assign`. Request UUID, exact source document, current href/anchor, focus, eligibility and deadline fence worker checks/commits. Settle before navigation; never replay a click or retry from the worker. Worker absence/late commit and effect failure cannot duplicate the GET. Escape, focus/visibility loss, scrolling/resizing and changed source cancel; disabling/revoking an otherwise valid pending click restores its GET.
- Narrow automatic support is a deliberate deviation from the MVP's explicit-only outgoing behavior, authorized by the user's request. No screenshot broad-access experiment. Arbitrary JavaScript routing equivalence is not guaranteed; retain experimental designation and retail-site review gate.

## Files

Contracts/settings/protocol; background/coordinator; new left-click policy and content loader; shared popup/Studio controls; built/ZIP lightweight audits; schema, coordinator and browser regression coverage; README, installation, permissions and privacy documentation. Rendering packages are unchanged.

## Phase-end validation

Implementation was completed before the phase-end checks. Failures were corrected within this validation pass.

- Initial `PORTALFX_EVIDENCE_PHASE=phase-8a pnpm validate:phase`: caught a test mock tuple type, then passed formatting/lint/types, 118 units, packaging, reproducibility and all three benchmark commands. The first headless run had 27 passed / 1 failed / 84 skipped: the persistent-profile test reused Chrome's cached schema-v3 worker with a new schema-v4 UI after unpacked files were replaced.
- The upgrade test now uses the real `chrome://extensions` Developer mode Reload control, followed by reopening Studio. A targeted upgrade rerun passed and preserved disabled state, capture opt-out and site rules. `chrome.runtime.reload()` alone did not produce the required replacement worker in that fixture; the actual management UI does. The installation guide documents the Reload requirement.
- Final corrected command: `PORTALFX_EVIDENCE_PHASE=phase-8a PLAYWRIGHT_JSON_OUTPUT_NAME=docs/phase-reports/artifacts/phase-8a/headless-browser-results.json bash -c 'pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm package:extension && pnpm verify:reproducible && pnpm test:e2e'` — **passed**, including **119 unit tests / 12 files** and **28 headless browser tests / 84 explicitly skipped native cases**. Build/ZIP audits and a clean frozen/offline build with identical output/ZIP passed.
- First full native run: **110 passed / 2 failed** in 6.4 minutes. The Rift test observed a GPU-ready overlay but incorrectly required positive final coordinator timing even when the playback watchdog ended the timing collection. The corrected assertion uses the real overlay, which is appended only after the initial GPU render, plus zero capture calls and one destination GET; watchdog timing remains bounded. The tab-switch case found a race between Chrome activation and document visibility events. The worker now explicitly reports lost browser focus/identity so the source discards the held intent; the test performs an actual focused tab switch.
- Added an HTTP-safe random request-ID fallback and a unit check using `getRandomValues` without `randomUUID`.
- Final full native rerun: **112 passed / 0 failed / 0 skipped in 6.3 minutes**, including all **33 left-click cases**. Raw first-run failures are retained in [initial native results](artifacts/phase-8a/native-browser-initial-results.json); final [native results](artifacts/phase-8a/native-browser-results.json) and [validation summary](artifacts/phase-8a/validation-summary.json) record the successful rerun. Native tests use the actual built extension, real host-permission prompts and trusted browser clicks; fault delays/worker termination are injected and clearly labeled, not permission/capture mocks.

Native recipe (cached tools prepared as in the Phase 7 report; start Xvfb and the test in the same shell, trap its PID on exit):

```bash
LD_LIBRARY_PATH=/home/findteam/.cache/portalfx/xvfb/root/usr/lib/x86_64-linux-gnu \
  /home/findteam/.cache/portalfx/xvfb/root/usr/bin/Xvfb-portalfx :98 \
  -screen 0 1920x1080x24 -nolisten tcp -ac -pn &
PORTALFX_XVFB_PID=$!
trap 'kill "$PORTALFX_XVFB_PID" 2>/dev/null || true' EXIT
# Wait for DISPLAY=:98 xdpyinfo to succeed before starting Chrome.
DISPLAY=:98 PORTALFX_VIRTUAL_DISPLAY=1 PORTALFX_NATIVE_UI=1 \
PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-8a \
PORTALFX_CHROME_PATH=/home/findteam/.cache/portalfx/chrome-for-testing-159.0.8154.59/chrome-linux64/chrome \
PLAYWRIGHT_JSON_OUTPUT_NAME=docs/phase-reports/artifacts/phase-8a/native-browser-results.json \
  pnpm test:e2e --max-failures=3
```

## Build and measured constraints

- Audited local archive: `apps/extension/.output/portalfx-0.1.1-beta.1-chrome.zip`, **557,475 bytes / 20 entries**, SHA-256 `b6e7cf45d3bded904e204a5698bb9676186b1524e229b3691a3260c6897a5b3e`. [ZIP audit](artifacts/phase-8a/zip-audit.json), [clean-build comparison](artifacts/phase-8a/reproducible-build.json).
- Automatic click loader: **8,700 bytes**, below its 20,000-byte lightweight audit limit; no renderer. GPU code is injected on demand after eligibility checks.
- Native automatic runs: coordinator elapsed 504.6 ms (Black Hole), 588.4 ms (Dimensional Rift), 372.1 ms (Reality Shatter), each with a real GPU-ready overlay, procedural capture mode, zero screenshot calls and one destination GET. Rift reached the bounded playback watchdog, so its final first-frame/compile fields are zero (unavailable), not a measured zero-cost frame. [Raw outgoing metrics](artifacts/phase-8a/automatic-outgoing-metrics.json).
- Configured hold is **700 ms from the original click**, subject to browser event-loop scheduling. Fault tests assert one destination request within 1,200 ms including Playwright input/browser overhead and no late duplicate. Escape/focus/source changes cancel instead. This is not a hard real-time scheduling guarantee.
- `pnpm benchmark`, `pnpm benchmark:runtime`, `pnpm benchmark:effects` passed in the initial consolidated pass; renderer/effect code was unchanged by subsequent click-safety fixes. Static texture: first mount 22.1 ms, subsequent p50 25.8 ms / p95 34.4 ms. Nine runtime cases: peak 6,487,440 tracked bytes, zero resources/bytes/errors after disposal. Forty-eight effect cases: peak **45,237,160 tracked bytes**, every `liveAfter` zero, below 64 MiB. These are local Chromium software-rendering observations, not physical GPU FPS or driver memory certification. [Static](artifacts/phase-8a/static-texture-benchmark.json), [runtime](artifacts/phase-8a/runtime-benchmark.json), [effects](artifacts/phase-8a/effects-benchmark.json) evidence.

## Performance and exit gate

Rendering ownership and budgets remain those of the existing engine. Container/SwiftShader evidence cannot certify physical GPU FPS. Local implementation and automated validation gates **passed**; the automatic-mode production gate remains **open** for representative retail-site compatibility. Full Phase 8 and public release are not marked complete; retail public-site compatibility and existing manual Phase 6/7 release gates remain open.

Manual reproduction: build/package, load the unpacked extension in retail Chrome, open popup/Studio, enable left-click effects and approve one ordinary site. Click an eligible same-tab link, verify one procedural outgoing effect and one destination request, then disable and verify native clicks. Check Ctrl/Cmd/middle-click, downloads, router links, forms, Escape and permission revocation. Repeat on representative public sites and physical GPUs; record site/browser/hardware and failures before production approval.
