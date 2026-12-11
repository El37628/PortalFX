# Candidate limitations

Applies to `1.1.0`, prepared 11 December 2026.

- Physical integrated/discrete GPU and high-DPI performance certification is pending. SwiftShader/container frame observations do not establish hardware FPS. Larger requests may step down quality or disable bloom to fit 64 MiB.
- Manual retail Chrome installation and representative public-site smoke tests remain unsigned. Automated Chrome for Testing tests use original localhost fixtures.
- The manifest's API minimum remains Chrome 120; this candidate's automated browser evidence names Chrome/Chromium 159. Older allowed versions are not independently certified by these runs.
- Previous native Xvfb runs recorded intermittent shortcut-focus or `xdotool` menu-timing misses; phase reports preserve those failures. A later passing run does not prove every desktop/compositor is free of timing variance.
- Explicit **Play on this page** and the `Ctrl+Shift+Y` shortcut are always supported when enabled. Unless experimental `<all_urls>` or per-site left-click mode is enabled, ordinary clicks, SPA routes and forms remain native. There is no seamless cross-origin shared canvas.
- Restricted/internal pages, incognito, PDFs, sensitive page structures, focused editors, dialogs and fullscreen can skip/cancel effects. Structural heuristics cannot identify every private page; capture opt-out and site exclusions remain important controls.
- Exact-origin arrival is procedural and opt-in; redirect mismatch, expiry or stale worker state skips it, and query-parameter-only or `#hash` changes intentionally do not trigger URL-pathname route animations.
- Browser/OS scheduling, capture limits and context loss can skip visual work. Safe navigation and cleanup take precedence. An uncertain navigation acknowledgement is never retried.
- Unpacked IDs depend on path unless the store-assigned public key is configured. Store-ID migration and automatic updates remain unproven before a real store draft exists.
- The name PortalFX is provisional and has existing software-name matches. No trademark clearance or store-name reservation is claimed.
- Experimental `<all_urls>` all-sites left-click, SPA/DOM pathname and Back/Forward transitions (added through `1.1.0`) use procedural rendering by default or transient single-session snapshots when **Allow left-click snapshots** is enabled. Granting `<all_urls>` automatically activates `leftClickEnabled`; arbitrary third-party JavaScript router compatibility and retail public-site behavior remain unverified until manual smoke sign-off.

The candidate has no accounts, server, telemetry, remote code or marketplace. See [privacy](../PRIVACY_POLICY.md). Report reproducible bugs voluntarily using [the feedback guide](BETA_FEEDBACK.md).
