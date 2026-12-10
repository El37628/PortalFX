# Candidate limitations

Applies to `0.1.0-beta.1`, prepared 10 December 2026.

- Physical integrated/discrete GPU and high-DPI performance certification is pending. SwiftShader/container frame observations do not establish hardware FPS. Larger requests may step down quality or disable bloom to fit 64 MiB.
- Manual retail Chrome installation and representative public-site smoke tests remain unsigned. Automated Chrome for Testing tests use original localhost fixtures.
- The manifest's API minimum remains Chrome 120; this candidate's automated browser evidence names Chrome/Chromium 159. Older allowed versions are not independently certified by these runs.
- Previous native Xvfb runs recorded intermittent shortcut-focus/navigation timing misses; phase reports preserve those failures. A later passing run does not prove every desktop/compositor is free of that behavior.
- Explicit Play and the separate link action are supported. Ordinary clicks, address-bar navigation, SPA routing and form submissions do not receive universal outgoing transitions. There is no seamless canvas across origins.
- The link action intentionally skips child frames, shadow targets, downloads, new-tab targets, ambiguous or unfocused links, and links with unsupported semantics. It does not replay a website's click handlers.
- Restricted/internal pages, incognito, PDFs, sensitive page structures, focused editors, dialogs and fullscreen can skip/cancel effects. Structural heuristics cannot identify every private page; capture opt-out and site exclusions remain important controls.
- Arrival is procedural and exact-origin opt-in. Redirect mismatch, expiry, stale worker state and BFCache restoration can skip it. An arrival grant does not grant capture.
- Browser/OS scheduling, capture limits and context loss can skip visual work. Safe navigation and cleanup take precedence. An uncertain navigation acknowledgement is never retried.
- Unpacked IDs depend on path unless the store-assigned public key is configured. Store-ID migration and automatic updates remain unproven before a real store draft exists.
- The name PortalFX is provisional and has existing software-name matches. No trademark clearance or store-name reservation is claimed.

The candidate has no accounts, server, telemetry, remote code or marketplace. See [privacy](../PRIVACY_POLICY.md). Report reproducible bugs voluntarily using [the feedback guide](BETA_FEEDBACK.md).

- Local `0.1.1-beta.1` adds default-off experimental left-click effects on individually approved sites (procedural by default, with optional `<all_urls>` opt-in for transient viewport snapshots). Automatic mode supports a narrow subset of ordinary anchors; unknown JavaScript routers and retail public-site compatibility remain unverified. The `0.1.0-beta.1` media/provenance and Phase 7 results describe that earlier candidate.
