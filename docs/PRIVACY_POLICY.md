# PortalFX Privacy Policy

Effective date: 10 December 2026. Local beta candidate; public release pending.

PortalFX is a local-only Chrome Manifest V3 browser extension. All shader rendering, page visual effects, sound synthesis, and customization controls run entirely on your device.

## 1. Data We Do Not Collect

- PortalFX has **no user accounts**, **no backend servers**, **no analytics**, and **no crash or usage telemetry**.
- PortalFX makes **zero external network requests** at runtime. All scripts, shaders, WebGL libraries, fonts/SVG assets, and audio synthesizers are bundled locally inside the extension package.
- PortalFX does **not** build a browsing history, sell or share browsing data, or transmit visited URLs. It processes the invoking tab's URL, exact origins and limited page structure locally to decide whether an effect is supported, to honor your site rules and to validate a requested link action, including eligible clicks on sites you approve for experimental left-click effects.

## 2. How Viewport Images Are Handled

When you explicitly trigger an effect (via the toolbar popup, keyboard shortcut, or link context menu), PortalFX may capture a single frame of your active visible tab using Chrome's `chrome.tabs.captureVisibleTab` API if you enabled **Use page pixels** (`captureEnabled`):

- The image stays strictly in transient volatile memory inside that single effect session so WebGL can deform or fracture the visible viewport.
- Captured frames are released immediately when the effect finishes, cancels (e.g., on `Escape`, tab switch, resize, scroll, or focus loss), or encounters an error.
- Captured frames are **never** written to disk, `chrome.storage`, IndexedDB, DOM attributes, diagnostic logs, or any network endpoint.
- You can disable viewport pixel capture at any time in PortalFX Studio by unchecking **Use page pixels**; effects then fall back cleanly to procedural rendering.

Experimental **Left-click effects** run procedural graphics on individually approved sites by default unless you also grant the optional **Allow left-click snapshots** (`<all_urls>`) permission in the popup or Studio and keep **Use page pixels** enabled. When granted, a temporary single-session snapshot is captured only for eligible outgoing link clicks on approved sites and follows the same zero-storage, immediate-disposal rules above; disabling it immediately restores screenshot-free procedural transitions. Eligible link destinations are handled in memory only; paths are not stored. Turning the switch off removes future registrations and disarms existing listeners. Browser navigation itself makes the usual request to the destination website.

## 3. Data Stored Locally on Your Device

PortalFX stores only the minimal settings and ephemeral coordination records needed inside Chrome's local extension storage APIs:

- **`chrome.storage.local` (`preferences`):** Stores your enabled/paused switch, selected effect and visual parameters, quality tier, reduced-motion setting, sound opt-in/volume, saved JSON presets (up to 32), excluded site origins, the default-off left-click switch, and separate exact-origin approval lists for arrival and left-click effects. No screenshots or browsing history are stored here.
- **`chrome.storage.session` (short-lived coordination state):** Stores non-pixel capture rate-limit timestamps (at least 600 ms between attempts), 10-second commit/handoff records and per-tab document receipts with a 10-minute lifetime. These records can include tab/document identifiers and a destination origin, but no screenshot or browsing-history list. Expiry is checked when records are used; stale records are pruned on worker startup and tab closure/replacement. No background expiry polling runs.

## 4. Browser Permissions Model

PortalFX requests only the minimum Chrome Manifest V3 permissions:

- `activeTab` & `scripting`: Temporarily access and render only on the active non-restricted tab you explicitly invoke.
- `storage`: Save your local preferences and ephemeral coordination state.
- `contextMenus`: Provide the explicit **"PortalFX: open link in this tab"** context-menu item.
- **Optional host permissions:** Zero website host permissions are requested at install. Arrival and experimental left-click access are requested **only** from a permission button you press in Studio or the popup for one exact `http(s)` origin. Optional `<all_urls>` snapshot access for left-click effects is likewise requested only when you explicitly click **Allow left-click snapshots**. Their approval lists are independent. Removing one feature's approval preserves permission still used by the other; Chrome's site-access controls revoke the shared permission.

## 5. Protected Contexts

Incognito mode is disabled (`incognito: "not_allowed"`). PortalFX refuses browser-internal and extension pages. It skips known sensitive routes and skips or cancels for password/payment/file/one-time-code fields, focused editors, open modals and fullscreen views. Structural heuristics do not read form values and cannot identify every sensitive page. A visible frame can contain personal information, so turn off Use page pixels or exclude a site whenever you do not want its pixels processed. Reduced motion is respected by default and is configurable in Studio.

## 6. Control and Deletion

You can disable effects globally, exclude exact origins, turn off page-pixel capture and sound, or remove arrival/left-click approvals in Studio. Left-click effects start off and require both the switch and source-site approval; exclusions and the master switch override them. Exported presets are files you choose to create and manage yourself. Removing the extension removes its Chrome-managed settings and permissions; exported files are not deleted. Browser profile backups or operating-system memory management are outside the extension's control.

## 7. Limited Use and Voluntary Feedback

PortalFX uses locally handled website content and browsing context only to provide its stated visual-effects features and their safety checks. It does not use them for advertising, profiling, sale, human review, or purposes unrelated to those features. Its use of that data follows the Chrome Web Store User Data Policy, including the Limited Use requirements.

There is no automatic feedback upload. If you voluntarily contact the publisher through a beta invitation or the Chrome Web Store support channel, send only information you choose to share. Do not include private page captures, credentials or personal browsing details. The selected support platform's own privacy practices apply to that voluntary message. The public publisher/support contact must be recorded before a public listing is submitted.

## 8. Policy Hosting and Changes

The extension includes this policy for offline reading. A separately hosted copy may be published for store review. Visiting that website is a separate action; its hosting provider may process ordinary web-request logs. PortalFX itself does not fetch that site or send extension data to it. Changes to this policy will be dated and included with the relevant release.
