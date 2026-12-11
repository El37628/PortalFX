# Phase 8B — URL-path transition reliability

11 December 2026. Local maintenance of the 1.1.0 build.

The previous built extension reproduced the failure on the synthetic SPA. Its Back button called `history.back()`, restored scroll position and reached the expected URL. A real Chrome URL update from a query-only `replaceState()` arrived while the worker was starting the destination effect. The unconditional tab update handler cancelled the session before it mounted an overlay. The time-based route dedupe could also suppress another notification for the destination.

- The background worker reserves one transition for the current tab navigation before checking Chrome or preferences asynchronously. Document notifications and matching tab updates share the reservation. Chrome tab metadata has up to 120 ms to catch up to a document notification. A newer pathname, page load, tab switch or permission removal invalidates stale work.
- The controller checks the expected pathname in the target document before starting playback. Query and hash changes on that path no longer cancel its reveal. Explicit and outgoing sessions still verify the source URL and viewport.
- In-app Back/Forward continue using the site's own History API calls. The reveal is procedural and runs on the destination after navigation. Existing opt-in settings, exclusions, privacy rules and renderer budgets apply. No package version or permission changes.

The regression extends the existing native test for rapid route changes and Back/Forward. It waits for Chrome to report the query update before delivering the worker's begin request. It checks that the destination gets exactly one screenshot-free reveal and that Forward and subsequent Back/Forward still work.

## Validation

- Previous built extension: `pnpm test:e2e tests/e2e/left-click.spec.ts --grep 'rapid consecutive route switches'` with the native environment below. One failure at the expected overlay assertion after the Back URL and query had committed.
- The initial phase-end command was `PORTALFX_EVIDENCE_PHASE=phase-8b bash -c 'pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm package:extension && pnpm verify:reproducible && pnpm test:e2e'`. Formatting, lint, strict types, 121 unit tests, production/ZIP audits and clean offline reproducibility passed. The headless run passed 28 cases and skipped 78 native-only cases.
- The first full native run (`pnpm test:e2e --max-failures=5`) passed 105 cases with one failure in 6.5 minutes. The Back regression passed. The run caught a diagnostics regression in the rapid-shortcut test. An attempted invocation-order change logged a duplicate press as skipped after the original effect had completed. Restored the existing diagnostics ordering and kept the route fix. The final build passed the same formatting, lint, types, 121 unit tests, package audit and clean offline build checks.
- Final native rerun on the rebuilt extension used `pnpm test:e2e tests/e2e/integration.spec.ts tests/e2e/left-click.spec.ts --grep 'burst invocation|all-websites mode animates|rapid consecutive route switches' --repeat-each=2`. All **6 cases passed** in 46.2 seconds, including two runs of the Back regression and two of the former diagnostics failure. The full native suite was run before the diagnostics correction and the affected cases were rerun on the final build. [Validation summary](artifacts/phase-8b/validation-summary.json).

The local 1.1.0 ZIP contains 20 entries and is 564,951 bytes. SHA-256 is `adf8a0edf0693554c8afd68b37ad33a919e7af4821b7d8aa658325e25f6cc258`. The final isolated frozen/offline build matched it byte for byte. [ZIP audit](artifacts/phase-8b/zip-audit.json) · [Reproducibility](artifacts/phase-8b/reproducible-build.json).

Native environment: isolated Xvfb display on Linux, Chrome for Testing 159.0.8154.59, `DISPLAY=:98 PORTALFX_VIRTUAL_DISPLAY=1 PORTALFX_NATIVE_UI=1 PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-8b` and `PORTALFX_CHROME_PATH` pointing to the Chrome executable. The [Phase 8A report](phase-8a.md) records the Xvfb startup procedure.

## Remaining checks

The local maintenance acceptance checks passed. The change exercises the existing experimental URL-path feature. The representative public-site and physical GPU gates remain open. For a retail smoke test, reload the unpacked build, enable **All websites & URL path changes**, navigate within a supported site, and press its Back button during and after a reveal. Check that the site returns to the expected URL and scroll position, runs one destination reveal and still accepts Escape. Query-only history changes intentionally skip effects.
