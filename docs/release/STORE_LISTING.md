# Store listing draft — publisher review pending

Working name approved for local preparation: PortalFX. MIT selected by the owner on 10 December 2026. This is copy for a future listing, not a submitted or approved listing.

## Product copy

Title: **PortalFX — Cinematic page effects**

Short description:

> Three cinematic page effects, rendered locally. Play explicitly, customize in Studio, and control optional site arrivals.

Full description:

Bring a little cinema to a page when you choose. PortalFX renders three original effects on your device: Black Hole bends a page around a luminous core, Dimensional Rift opens a charged seam, and Reality Shatter separates the image into irregular glass-like fragments.

Open the toolbar popup and choose Play, use your assigned shortcut, or select PortalFX's separate action on a supported ordinary link. Studio lets you preview synthetic artwork, adjust the effects, save local presets and import or export bounded preset JSON. Optional arrival reveals work only on origins you explicitly approve.

Page-pixel mode processes one visible frame locally in memory during an explicit effect. Frames are never uploaded or saved by the extension. Turn off Use page pixels for procedural rendering, exclude individual sites, or disable effects globally. Sound is off until you opt in; reduced motion is respected by default.

PortalFX does not animate every click or browser navigation. It leaves ordinary links, SPA routes, forms and browser controls native, and safely skips unsupported or sensitive contexts. Performance varies by device; quality may step down within its memory budget. This beta has no account, server, background telemetry or external runtime code.

## Media supplied locally

Run `PORTALFX_EVIDENCE_PHASE=phase-7 pnpm assets:store` after the phase-end native suite. Outputs are under `assets/release/0.1.0-beta.1/`: five direct Studio screenshots, two original icon-based promotional images and an unretimed native synthetic handoff video. `provenance.json` identifies every file and hash. Inspect all images before uploading; none demonstrates hardware FPS or public-site compatibility. The extension ZIP contains 16/32/48/128px icons. Store screenshots are 1280×800; promotional artwork is 440×280 / 1400×560. [Current image guidance](https://developer.chrome.com/docs/webstore/images).

The demo remains a local WebM. A store video URL requires the publisher to upload it to a supported video host separately; no upload has been performed.

## Name research — 10 December 2026

Exact-name searches found existing projects including [PortalFx on SourceForge](https://sourceforge.net/projects/portalfx/) and [binjr/PortalFX](https://github.com/binjr/PortalFX), as well as visual-effects products using the same name. The Chrome Web Store search endpoint was unavailable to the browsing tool; an indexed exact-name search did not establish store availability. These are preliminary collision checks, not trademark clearance. Final name selection, appropriate registry checks and store availability remain unsigned. Keep asset and manifest naming provisional until resolved.

## Publisher fields still required

- Publisher/legal identity and support contact.
- Final display name after availability/rights review.
- Verified HTTPS privacy-policy URL (the generated page is prepared in `site/privacy.html`).
- Store-assigned item ID/public key and reviewer instructions tied to the actual uploaded ZIP hash.
- Release-gate sign-off and intended beta audience/visibility.

The [disclosure worksheet](STORE_DISCLOSURES.md) and [release checklist](RELEASE_CHECKLIST.md) must agree with the uploaded build. Publishing proceeds through the [Chrome Developer Dashboard](https://developer.chrome.com/docs/webstore/publish), not a GitHub push alone.
