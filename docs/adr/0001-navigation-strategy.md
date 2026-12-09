# ADR 0001: Explicit actions and independent arrival

Date: 9 December 2026. Status: accepted for the Phase 0 spike; release eligibility remains gated.

## Decision

Use a toolbar action/shortcut for in-place playback and an explicitly labelled link context-menu action for same-tab GET navigation. Keep ordinary clicks, history, forms, SPA routing and native browser UI untouched. An optional, separately approved exact-origin arrival reveal is independent of outgoing playback. Do not carry screenshots across origins, load destination tabs in advance, or promise continuous compositing across documents.

The background worker owns capture and a coordinator. Injection produces Chrome's top-frame `documentId`; messages target that document explicitly. Probe the isolated controller before capture and again after it; compare URL, active/focused window, activation epoch and viewport. Activation, focus, navigation, permission removal or source geometry changes invalidate pending sessions. This is conservative and can skip an otherwise safe effect; Chrome exposes no atomic tab-specific `captureVisibleTab` transaction.

A single extension-wide capture gate records only timestamps in trusted `storage.session`, reserves before capture, and permits at most one request every 600 ms. A short in-flight lease protects against worker restarts. A timed-out capture cannot overlap another request in the same worker, and its late result is never forwarded. At most one session runs per tab. Capture/prepare uses a 250 ms budget; visual playback has its own watchdog; navigation validation has reserved time within the initial 700 ms budget. These are guards, not measured p95 guarantees.

The coordinator sets a synchronous commit guard and writes a short-lived attempt marker before `tabs.update`. The marker contains only session/document IDs and expiry. Restart does not recreate sessions or replay a commit, even if the previous outcome is ambiguous. Renderer failure may skip VFX and perform the explicitly requested navigation once if the source remains valid. Escape cancels before commit. A resolved `tabs.update` means only “navigation requested”.

## Evidence and limitations

The final unpacked Chromium suite passed all 12 tests, including explicit shortcut capture, dynamic isolated-world injection, texture decode/WebGL 2 rendering, one context-menu cross-origin navigation, Escape cancellation, exact-origin arrival permission/registration/revocation and cleanup after worker termination. These observations are separate from unit tests using mocked coordinator ports. Full phase validation results, earlier harness failures and outstanding manual checks are recorded in [the phase report](../phase-reports/phase-0.md).

The source canvas belongs to its document and disappears on navigation. Arrival uses procedural alpha over the new live document, without a snapshot/ticket from the source. There is no seamless-handoff claim. Handoff recordings, stable Chrome/DPR/zoom visual review and the remaining manual fixture matrix are still required.

## Deliberately limited implementation

The spike imports Three.js directly in one overlay module; there are no production renderer/core/effects packages yet. The native Options page uses minimal HTML/CSS/TypeScript, rather than starting React/Tailwind/shadcn Studio work before the browser gate. The arrival registrar loads a small packaged entrypoint and injects the heavier overlay only for eligible playback. All script paths are checked against the production output; no web-accessible resource declarations or remote code are needed. No WASM, audio, webNavigation, automatic link interception, background service or broad install-time host grant is introduced.

## References

- [Chrome tabs capture permissions and rate cap](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab)
- [User invocation of activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)
- [Programmatic injection and document targeting](https://developer.chrome.com/docs/extensions/reference/api/scripting)
- [Chrome match-pattern host syntax](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns)
- [WXT content-script contexts](https://wxt.dev/guide/essentials/content-scripts)
