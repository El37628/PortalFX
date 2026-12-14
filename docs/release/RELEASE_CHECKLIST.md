# Release sign-off — 1.3.0

Status: **local Chrome & Microsoft Edge release candidates prepared and verified; manual smoke tests, policy hosting, and store submissions pending**.

## Prepared locally

- [x] Keep PortalFX provisional and record preliminary name collisions; final naming remains below.
- [x] Apply owner-selected MIT license and keep dependency/asset provenance notices (`16` production dependencies audited).
- [x] Implement versioned original icons, synchronized bundled (`privacy.html`) and publishable (`site/privacy.html`) privacy policies covering optional `<all_urls>` left-click/route transitions, and aligned Store listing/disclosure drafts.
- [x] Implement deterministic ZIP packaging, exact-build archive audit, and repeatable clean-build archive hashes.
- [x] Prepare installation/update/removal instructions, known issues, changelog, store copy/disclosures, permissions matrix, and voluntary feedback guide for `1.3.0`.
- [x] Prepare static `site/` directory (`site/privacy.html`, `site/index.html`, `.nojekyll`) ready for manual Netlify or GitHub Pages HTTPS deployment; no push or hosting upload performed.
- [x] Run consolidated `1.3.0` verification including actual Chrome & Edge ZIP installation, upgrade, disable/uninstall, consumer-friendly Studio/Popup redesign, interactive 3-step quick tour, instant live preview feedback, Shuffle/per-site pinning, click-origin focal UV, directional history cues, timeline-synchronized opaque-to-clear arrival reveals, all six flagship effects, and left-click/route E2E coverage (`126` unit / `33` headless / `118` native Chrome tests passed with `0` failed, `0` skipped, `0` flaky in the native run).
- [x] Generate and visually inspect five built `1.3.0` Studio screenshots, `300×300` Edge store logo (`store-logo-300.png`), two promotional images, and the unretimed synthetic native demo under `assets/release/1.3.0/`.
- [x] Record Chrome & Edge candidate hashes, sizes, and automated audit outcomes in `docs/phase-reports/artifacts/phase-7/release-candidate.json`, `docs/phase-reports/artifacts/phase-7/zip-audit-edge.json`, and `assets/release/1.3.0/provenance.json`.

## Required external/manual sign-off

- [ ] Physical reference GPU/high-DPI benchmark and capture/prepare calibration: named device, driver, browser, renderer, tier, first/warm sample counts and targets/outcomes. No SwiftShader certification.
- [ ] Clean-profile retail Chrome & Microsoft Edge installation and representative public-site smoke checks (ordinary links, SPA routes, Back/Forward, query-param filtering, snapshot toggle, Escape cancellation, forms, normal browsing after disable, zero `THREE.WARNING` or console errors in `chrome://extensions` / `edge://extensions`).
- [ ] Final product name after store/registry/rights checks; publisher decision recorded.
- [ ] Upload `site/` manually (e.g. Netlify / GitHub Pages), confirm HTTP 200 HTTPS URL for `/privacy.html`, record publisher identity and support contact, and verify live Chrome Web Store disclosures match `docs/release/STORE_DISCLOSURES.md` and `docs/PRIVACY_POLICY.md`.
- [ ] Store item/public key/ID and update behavior reviewed for that real item.
- [ ] Owner approves the exact ZIP hash and intended beta audience after all above gates pass.
- [ ] Small beta distributed; voluntary feedback collected and triaged; follow-up defaults justified by evidence.
- [ ] Store submission/review completed (Chrome Web Store & Microsoft Edge Add-ons) if public store availability is intended. No guaranteed outcome.

## Evidence record

Chrome ZIP: `apps/extension/.output/portalfx-1.3.0-chrome.zip` — `587,316` bytes, `20` entries; exact build audit and independent unzip check passed.

Edge ZIP: `apps/extension/.output/portalfx-1.3.0-edge.zip` — `587,316` bytes, `20` entries; exact build audit (`edge-mv3`) and independent unzip check passed.

SHA-256 (Chrome & Edge): `76f95f13a34896d81b6167ab1b0ad43ec60cad5b59016f27fc5857fcef9f5622`. Clean frozen build reproduced both `chrome-mv3` and `edge-mv3`. Actual test counts: `126` unit (`12` files) / `33` headless (`85` native skipped) / `118` native (`0` failed, `0` skipped, `0` flaky) passed. See `docs/phase-reports/artifacts/phase-7/release-candidate.json`, `docs/phase-reports/artifacts/phase-7/zip-audit-edge.json`, and `assets/release/1.3.0/provenance.json`.

Publisher/support/privacy URL/store ID: pending owner configuration and manual Netlify/Pages upload.

Hardware/public-site sign-off and reviewer/date: pending physical execution.

Distribution/submission date and outcome: not performed.
