# Candidate limitations

Applies to `0.1.3-beta.1`, prepared 10 December 2026.

- Physical integrated/discrete GPU and high-DPI performance certification is pending. SwiftShader/container frame observations do not establish hardware FPS. Larger requests may step down quality or disable bloom to fit 64 MiB.
- Manual retail Chrome installation and representative public-site smoke tests remain unsigned. Automated Chrome for Testing tests use original localhost fixtures.
- The manifest's API minimum remains Chrome 120; this candidate's automated browser evidence names Chrome/Chromium 159. Older allowed versions are not independently certified by these runs.
- Previous native Xvfb runs recorded intermittent shortcut-focus or `xdotool` menu-timing misses; phase reports preserve those failures. A later passing run does not prove every desktop/compositor is free of timing variance.
- Explicit Play and the separate link action are always supported when enabled. Unless experimental `<all_urls>` all-sites mode is enabled, ordinary clicks, SPA routes and forms remain native. There is no seamless cross-origin shared canvas.
- The context-menu link action intentionally skips child frames, shadow targets, downloads, new-tab targets, ambiguous or unfocused links, and links with unsupported semantics. It does not replay a website's click handlers.
- Restricted/internal pages, incognito, PDFs, sensitive page structures, focused editors, dialogs and fullscreen can skip/cancel effects. Structural heuristics cannot identify every private page; capture opt-out and site exclusions remain important controls.
- Exact-origin arrival is procedural and opt-in; redirect mismatch, expiry or stale worker state skips it, and query-parameter-only or `#hash` changes intentionally do not trigger URL-pathname route animations.
- Browser/OS scheduling, capture limits and context loss can skip visual work. Safe navigation and cleanup take precedence. An uncertain navigation acknowledgement is never retried.
- Unpacked IDs depend on path unless the store-assigned public key is configured. Store-ID migration and automatic updates remain unproven before a real store draft exists.
- The name PortalFX is provisional and has existing software-name matches. No trademark clearance or store-name reservation is claimed.
- Experimental `<all_urls>` all-sites left-click, SPA/DOM pathname and Back/Forward transitions (added through `0.1.3-beta.1`) use procedural rendering by default or transient single-session snapshots when **Allow left-click snapshots** is enabled. Granting `<all_urls>` automatically activates `leftClickEnabled`; arbitrary third-party JavaScript router compatibility and retail public-site behavior remain unverified until manual smoke sign-off.

The candidate has no accounts, server, telemetry, remote code or marketplace. See [privacy](../PRIVACY_POLICY.md). Report reproducible bugs voluntarily using [the feedback guide](BETA_FEEDBACK.md).
