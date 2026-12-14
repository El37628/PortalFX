# Install and update PortalFX 1.3.0

PortalFX `1.3.0` is a local release candidate. Public distribution is pending the release checklist. Chrome for Testing fixture automation is separate from a retail Chrome installation check.

## Build

Use Node 22.20.0 and pnpm 10.28.2:

```bash
pnpm install --frozen-lockfile
pnpm package:all
```

This produces `apps/extension/.output/portalfx-1.3.0-chrome.zip` (Chrome MV3) and `apps/extension/.output/portalfx-1.3.0-edge.zip` (Microsoft Edge MV3) along with their `.sha256` sidecars. Use `pnpm package:extension` for Chrome only or `pnpm package:edge` for Microsoft Edge only. Both ZIPs are built from audited production directories with fixed dates, sorted filenames and fixed permissions, and contain no source maps, remote runtime code, capture files or private keys.

## Load unpacked in a clean desktop profile

1. Create a separate Chrome or Microsoft Edge profile. Extract the matching ZIP (`portalfx-1.3.0-chrome.zip` or `portalfx-1.3.0-edge.zip`) into a stable directory you will keep for future updates. Developers can load `apps/extension/.output/chrome-mv3` or `apps/extension/.output/edge-mv3` directly.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Microsoft Edge), turn on Developer mode and choose Load unpacked. Select the extracted directory containing `manifest.json`.
3. Confirm version `1.3.0`, crisp icon, and clear Errors badge. Pin PortalFX if desired. No website origin grant is required to install.
4. Open Studio from the toolbar popup. Preview the synthetic artwork, select an effect, review Use page pixels, reduced motion and sound settings.
5. Open a supported HTTP(S) page. Explicitly click **Play on this page** in the popup or use the separate Play shortcut, normally Ctrl+Shift+Y (Command on macOS). Assign conflicting shortcuts at `chrome://extensions/shortcuts` or `edge://extensions/shortcuts`.
6. For automatic same-tab link and URL-path transitions, turn on **All websites & URL path changes** (or approve an exact origin under Studio left-click controls). Escape before commit cancels outgoing transitions, and ordinary links, forms and browser navigation remain native when disabled.
7. Optional arrival requires your exact-origin grant in Studio. It renders procedurally without capturing the destination. Removing the grant unregisters that origin.

Unpacked loading does not require a GitHub push or a store account. It does not provide automatic store updates. Chrome may show development-mode warnings; do not disable browser protections or enterprise policies to remove them.

## Update without resetting preferences

Export any presets you want to keep independently. Close Studio and active previews. Replace files in the **same extracted directory**, then use Reload on the same card in `chrome://extensions`. Do not remove and re-add it as an update procedure. Confirm the version and your disabled/capture/site/preset preferences afterward.

Changing the unpacked directory can change the extension ID and make it appear as a different extension. A future store item has its own ID; once the owner creates its draft, record the dashboard public key and ID as described in the release handoff. Do not generate, commit or share a private signing key. Cross-ID data transfer is not promised; preset JSON is the supported manual export path.

Preference schemas 1/2/3 migrate to schema 4, with left-click effects off. Invalid/future preferences recover with playback disabled. The release tests seed a legacy profile in the real preserved 0.0.1 package, close Chrome, replace files at the same path and reopen the same profile followed by Chrome’s extension Reload; they do not claim an unknown historical public release was upgraded. This also clears Chrome’s cached worker code after unpacked files change. Retail-site smoke testing remains manual.

## Disable, remove and delete data

The Studio enabled switch stops effects while keeping your configuration. Turning off the extension card in Chrome disables the extension itself. Re-enabling should retain preferences. Remove uninstalls the extension and Chrome-managed permissions/settings; preset files you exported remain under your control. Ordinary browsing must continue after either action.

## Troubleshooting

- No effect: check enabled/site rules, focus, reduced motion, restricted contexts and Chrome-assigned shortcuts. Inspect the local diagnostics in Studio. A safe skip is intentional when identity or timing cannot be established.
- Capture unavailable: use procedural rendering or disable Use page pixels. Do not grant broad access to try to bypass a restriction.
- Arrival absent: verify the exact origin was granted (or **All websites & URL path changes** is active) and not excluded. Redirect mismatches, expired tickets, and query-only URL changes intentionally skip it.
- Jank: start with Auto/Low, keep sound off unless wanted, or disable effects. Hardware performance remains unverified until the physical matrix is recorded.

See [permissions and support matrix](permissions.md), [known limitations](release/KNOWN_ISSUES.md) and [release checklist](release/RELEASE_CHECKLIST.md).

Experimental left-click mode starts off by default until enabled. In the popup or Studio, enable **Left-click effects (experimental)** (with exact-origin approvals in Studio) or turn on **All websites & URL path changes** / **Allow left-click snapshots** to authorize `<all_urls>` across non-excluded sites. See [permissions and limitations](permissions.md).
