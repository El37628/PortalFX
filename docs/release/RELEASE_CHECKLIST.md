# Release sign-off — 1.3.0

Status: **local release candidate prepared and verified; manual smoke test, policy hosting, and Chrome Web Store submission pending**.

## Prepared locally

- [x] Keep PortalFX provisional and record preliminary name collisions; final naming remains below.
- [x] Apply owner-selected MIT license and keep dependency/asset provenance notices (`16` production dependencies audited).
- [x] Implement versioned original icons, synchronized bundled (`privacy.html`) and publishable (`site/privacy.html`) privacy policies covering optional `<all_urls>` left-click/route transitions, and aligned Store listing/disclosure drafts.
- [x] Implement deterministic ZIP packaging, exact-build archive audit, and repeatable clean-build archive hashes.
- [x] Prepare installation/update/removal instructions, known issues, changelog, store copy/disclosures, permissions matrix, and voluntary feedback guide for `1.3.0`.
- [x] Prepare static `site/` directory (`site/privacy.html`, `site/index.html`, `.nojekyll`) ready for manual Netlify or GitHub Pages HTTPS deployment; no push or hosting upload performed.
- [x] Run consolidated `1.3.0` verification including actual ZIP installation, upgrade, disable/uninstall, consumer-friendly Studio/Popup redesign, interactive 3-step quick tour, instant live preview feedback, Shuffle/per-site pinning, click-origin focal UV, directional history cues, timeline-synchronized opaque-to-clear arrival reveals, all six flagship effects, and left-click/route E2E coverage (`123` unit / `32` headless / `117` native Chrome tests passed with `0` failed, `0` skipped, `0` flaky in the native run).
- [x] Generate and visually inspect five built `1.3.0` Studio screenshots, two promotional images, and the unretimed synthetic native demo under `assets/release/1.3.0/`.
- [x] Record candidate hash, sizes, and automated audit outcomes in `docs/phase-reports/artifacts/phase-7/release-candidate.json` and `assets/release/1.3.0/provenance.json`.

## Required external/manual sign-off

- [ ] Physical reference GPU/high-DPI benchmark and capture/prepare calibration: named device, driver, browser, renderer, tier, first/warm sample counts and targets/outcomes. No SwiftShader certification.
- [ ] Clean-profile retail Chrome installation and representative public-site smoke checks (ordinary links, SPA routes, Back/Forward, query-param filtering, snapshot toggle, Escape cancellation, forms, normal browsing after disable, zero `THREE.WARNING` or console errors in `chrome://extensions`).
- [ ] Final product name after store/registry/rights checks; publisher decision recorded.
- [ ] Upload `site/` manually (e.g. Netlify / GitHub Pages), confirm HTTP 200 HTTPS URL for `/privacy.html`, record publisher identity and support contact, and verify live Chrome Web Store disclosures match `docs/release/STORE_DISCLOSURES.md` and `docs/PRIVACY_POLICY.md`.
- [ ] Store item/public key/ID and update behavior reviewed for that real item.
- [ ] Owner approves the exact ZIP hash and intended beta audience after all above gates pass.
- [ ] Small beta distributed; voluntary feedback collected and triaged; follow-up defaults justified by evidence.
- [ ] Store submission/review completed if public store availability is intended. No guaranteed outcome.

## Evidence record

Candidate ZIP: `apps/extension/.output/portalfx-1.3.0-chrome.zip` — `587,189` bytes, `20` entries; exact build audit and independent unzip check passed.

SHA-256: `a802f42d90cec619eac47b261894a5d812c12be006684fb58011d7a7af262c7a`. Clean frozen build reproduced this ZIP. Actual test counts: `123` unit (`12` files) / `32` headless (`85` native skipped) / `117` native (`0` failed, `0` skipped, `0` flaky) passed. See `docs/phase-reports/artifacts/phase-7/release-candidate.json` and `assets/release/1.3.0/provenance.json`.

Publisher/support/privacy URL/store ID: pending owner configuration and manual Netlify/Pages upload.

Hardware/public-site sign-off and reviewer/date: pending physical execution.

Distribution/submission date and outcome: not performed.
