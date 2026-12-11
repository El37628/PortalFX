# Phase 8C — Back navigation follow-up

11 December 2026. Local maintenance of PortalFX 1.1.0.

The previous build reproduced a missing in-app Back effect when the router moved from `/items?view=three` to `/items?view=two`. Navigation completed and the reveal never mounted. The test also verified that switching filters and going Back over a fragment alone stayed quiet. Two full-document cases already passed with Chrome's Back shortcut, covering both a cache miss and an actual back/forward cache restore.

- The isolated loader distinguishes a committed history traversal from a normal route edit. The existing opt-in now reveals query-based destinations after Back or Forward. It schedules the notice after the history event and waits for a visible, ready document. Browser events arriving during setup coalesce before the renderer starts. [Navigation API event types](https://developer.mozilla.org/en-US/docs/Web/API/NavigationCurrentEntryChangeEvent/navigationType).
- The worker and page controller check the destination pathname and query for a query traversal. A notice from the active document can replace a generic tab attempt that never verified that document. Ordinary pathname changes still tolerate the site's query updates and scroll restoration.
- The site and browser keep ownership of history. Reveals use the existing procedural stage and safety checks with the same permissions and settings. Ordinary filter edits, hash-only changes, and back/forward entries with identical path and query still skip the reveal.

Changed the route policy, coordinator invocation data, background worker, controller, isolated loader and protocol. Native fixtures use actual Chrome permissions, a page button calling `history.back()`, and X11 keyboard input for Chrome's Back and Forward shortcuts.

## Validation

- Baseline: `pnpm test:e2e tests/e2e/left-click.spec.ts --grep 'reveal query-based views|restores a document'` against the previous build. Two full-document cases passed and the query traversal failed at the first expected overlay. Chrome reported both a normal history reload and a genuine cached-document restoration in the matching cases.
- `PORTALFX_EVIDENCE_PHASE=phase-8c bash -c 'pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm package:extension && pnpm verify:reproducible'` passed. All 121 unit tests passed. The built ZIP audit and clean frozen/offline reproduction matched.
- `pnpm test:e2e tests/e2e/left-click.spec.ts tests/e2e/integration.spec.ts --grep 'reveal query-based views|restores a document|rapid consecutive route switches|all-websites mode animates|burst invocation' --repeat-each=2` passed **12/12** in about 76 seconds. Both runs confirmed query-based Back and Forward, one procedural reveal per traversal, zero capture calls in the query fixture, and genuine BFCache restoration in the cache-enabled case. The earlier path-based route and rapid-shortcut regressions passed.
- `PORTALFX_EVIDENCE_PHASE=phase-8c pnpm test:e2e` passed **28/28 headless cases** with 81 native-only skips in about 72 seconds. [Validation summary](artifacts/phase-8c/validation-summary.json).

Native run used isolated Linux Xvfb with `DISPLAY=:98 PORTALFX_NATIVE_UI=1 PORTALFX_VIRTUAL_DISPLAY=1 PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-8c` and `PORTALFX_CHROME_PATH` set to Chrome for Testing 159.0.8154.59. [Xvfb startup recipe](phase-8a.md).

## Remaining checks

The history notice waits for the current browser task to finish and expires after 500 ms if the document has not become ready. GPU budgets are unchanged. The automated fixtures do not certify retail sites or physical GPU performance. If a particular site still skips a reveal, record the source and destination path/query with private values removed and whether the site used full document navigation or an SPA state update.

Local reproducible ZIP is 565,358 bytes across 20 entries. SHA-256 is `b0722836029ac3ee1e751cdd17cc6932a82194e598a8064a200a6220ecfe82c4`. [ZIP audit](artifacts/phase-8c/zip-audit.json) · [Build hashes](artifacts/phase-8c/reproducible-build.json).
