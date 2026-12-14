# Store listing draft — publisher review pending

Working name approved for local preparation: PortalFX. MIT selected by the owner on 10 December 2026. This is draft copy for `1.3.0`, not a submitted or approved Chrome Web Store listing.

## Product copy

Title: **PortalFX — Cinematic page effects**

Short description:

> Six cinematic WebGL2 page effects, rendered locally. Play explicitly, shuffle or pin per site, tune in Studio, and opt into link & route transitions.

Full description:

Bring a touch of cinema to your browser on your terms. PortalFX renders six original Three.js/WebGL2 effects directly on your device: Black Hole warps the frame around a luminous core, Dimensional Rift tears open a charged prism seam, Reality Shatter fractures the viewport into flying glass shards, Cyber Glitch shears scanline slices with chromatic aberration, Ember Burn sweeps a glowing thermal edge with rising embers, and Liquid Mercury ripples the page into reflective chrome.

Trigger effects cleanly when you choose: open the compact toolbar popup and click Play on this page, or press your keyboard shortcut (Ctrl+Shift+Y / Cmd+Shift+Y). Inside the PortalFX Studio workbench you can preview synthetic scenes live, fine-tune shader parameters, toggle Shuffle mode or pin per-site favorite effects, inspect frame timings and estimated VRAM usage, manage local presets, and import/export schema-checked JSON files.

Need automatic transitions while browsing? PortalFX starts with zero website host permissions on install. You can selectively approve individual origins for procedural arrivals or left-click transitions, or explicitly turn on All websites & URL path changes (and optional transient left-click snapshots) to animate eligible same-tab links, SPA/DOM pathname updates, and Back/Forward navigation while leaving query-only changes native. Escape cancels immediately.

Page-pixel mode processes one visible viewport frame in volatile memory only and disposes it immediately when the effect finishes or cancels—frames are never saved or uploaded. Disable Use page pixels anytime for procedural graphics, skip any domain with Skip this site, or opt in to local synthesized sound cues. PortalFX leaves modified/middle clicks, downloads, forms, incognito windows, and protected/sensitive contexts native. No accounts, servers, analytics, or external runtime code.

## Media supplied locally

Run `PORTALFX_EVIDENCE_PHASE=phase-7 pnpm assets:store` after the phase-end native suite. Outputs are under `assets/release/1.3.0/`: five direct built `1.3.0` Studio screenshots, three original vector-derived store/promotional images (`store-logo-300.png` at `300×300`, `promo-small.png` at `440×280`, and `promo-marquee.png` at `1400×560`), and an unretimed native synthetic handoff video. `provenance.json` identifies every file and hash. Inspect all images before uploading; none demonstrates physical GPU FPS or retail public-site compatibility. Both the Chrome (`portalfx-1.3.0-chrome.zip`) and Microsoft Edge (`portalfx-1.3.0-edge.zip`) archives contain 16/32/48/128px icons. Store screenshots are 1280×800; Edge Partner Center accepts `store-logo-300.png` (300×300), `promo-small.png` (440×280), `promo-marquee.png` (1400×560), and the five 1280×800 screenshots alongside `portalfx-1.3.0-edge.zip`. [Current Chrome image guidance](https://developer.chrome.com/docs/webstore/images).

The demo remains a local WebM. A store video URL requires the publisher to upload it to a supported video host separately; no upload has been performed.

## Name research — 10 December 2026

Exact-name searches found existing projects including [PortalFx on SourceForge](https://sourceforge.net/projects/portalfx/) and [binjr/PortalFX](https://github.com/binjr/PortalFX), as well as visual-effects products using the same name. The Chrome Web Store search endpoint was unavailable to the browsing tool; an indexed exact-name search did not establish store availability. These are preliminary collision checks, not trademark clearance. Final name selection, appropriate registry checks and store availability remain unsigned. Keep asset and manifest naming provisional until resolved.

## Publisher fields still required

- Publisher/legal identity and support contact.
- Final display name after availability/rights review.
- Verified HTTPS privacy-policy URL (e.g., publishing `site/privacy.html` after reviewing `docs/PRIVACY_POLICY.md`).
- Store-assigned item ID/public key and reviewer instructions covering optional `<all_urls>` toggles, tied to the exact uploaded ZIP hash.
- Release-gate sign-off (physical GPU + retail Chrome smoke tests) and intended beta audience/visibility.

The [disclosure worksheet](STORE_DISCLOSURES.md) and [release checklist](RELEASE_CHECKLIST.md) must agree with the uploaded build. Publishing proceeds through the [Chrome Developer Dashboard](https://developer.chrome.com/docs/webstore/publish), not a GitHub push alone.
