# PortalFX Privacy Policy

Effective date: 10 December 2026. Local pre-release candidate (`0.1.3-beta.1`); public Chrome Web Store release pending.

PortalFX is a local-only Chrome Manifest V3 browser extension. All shader rendering, page visual effects, sound synthesis, and customization controls run entirely on your device.

## 1. Data We Do Not Collect

- PortalFX has **no user accounts**, **no backend servers**, **no analytics**, and **no crash or usage telemetry**.
- PortalFX makes **zero external network requests** at runtime. All scripts, shaders, WebGL libraries, vector assets, and audio synthesizers are bundled locally inside the extension package.
- PortalFX does **not** build a browsing history, sell or share browsing data, or transmit visited URLs. It compares only the invoking tab's active `origin + pathname` and limited DOM structure locally in transient memory to check eligibility, honor your site rules, validate a requested link action, or detect opt-in URL pathname changes on non-excluded websites.

## 2. How Viewport Images Are Handled

When you explicitly trigger an effect (via the toolbar popup, keyboard shortcut, or link context menu), PortalFX may capture a single frame of your active visible tab using Chrome's `chrome.tabs.captureVisibleTab` API if you enabled **Use page pixels** (`captureEnabled`):

- The image stays strictly in transient volatile memory inside that single effect session so WebGL can deform or fracture the visible viewport.
- Captured frames are released immediately when the effect finishes, cancels (e.g., on `Escape`, tab switch, resize, scroll, or focus loss), or encounters an error.
- Captured frames are **never** written to disk, `chrome.storage`, IndexedDB, DOM attributes, diagnostic logs, or any network endpoint.
- You can disable viewport pixel capture at any time in PortalFX Studio by unchecking **Use page pixels**; effects then fall back cleanly to procedural rendering.

Experimental **Left-click effects** remain off until enabled. They run procedural graphics on individually approved sites (`http://*/*` or `https://*/*` single-origin grants), or across non-excluded HTTP(S) sites if you explicitly grant the optional `<all_urls>` host permission via **All websites & URL path changes** or **Allow left-click snapshots** in the popup or Studio.

Granting `<all_urls>` enables `leftClickEnabled`, activates automatic left-click and `origin + pathname` SPA/DOM route and Back/Forward transitions across non-excluded websites (`leftClickAllSites`, ignoring query-parameter-only and `#hash`-only changes), and enables transient single-session viewport snapshots on eligible left clicks (`leftClickSnapshots`) when **Use page pixels** is enabled. Those snapshots follow the exact zero-storage, immediate-disposal rules above. Unchecking **Allow left-click snapshots** reverts left-click transitions to procedural graphics, unchecking **All websites & URL path changes** restricts automatic transitions to individually approved origins, **Skip this site** excludes any origin, and **Revoke all-sites permission** (or Chrome's Site access settings) removes `<all_urls>`. Eligible link destinations stay in volatile memory only; paths are not stored as history. Browser navigation itself makes the usual request to the destination website.

## 3. Data Stored Locally on Your Device

PortalFX stores only minimal settings and short-lived coordination records inside Chrome's local extension storage APIs:

- **`chrome.storage.local` (`preferences`, `leftClickAllSites`, `leftClickSnapshots`):** Stores your enabled/paused switch, selected effect and visual parameters, quality tier, reduced-motion setting, sound opt-in/volume, saved JSON presets (up to 32), excluded site origins, left-click mode toggles, and separate exact-origin approval lists for arrival and left-click effects. No screenshots or browsing history lists are stored here.
- **`chrome.storage.session` (short-lived coordination state):** Stores non-pixel capture rate-limit timestamps (at least 600 ms between attempts), 10-second commit/handoff records, and per-tab document receipts with a 10-minute lifetime. These records can include tab/document identifiers and a destination origin, but no screenshot or browsing-history list. Expiry is enforced when records are used; stale records are pruned on worker startup and tab closure/replacement. No background expiry polling runs.

## 4. Browser Permissions Model

PortalFX requests only the minimum Chrome Manifest V3 permissions:

- `activeTab` & `scripting`: Temporarily access and inject bundled controller/renderer code only into the eligible top document, reusing active document instances rather than re-loading WebGL libraries repeatedly.
- `storage`: Save your local preferences and ephemeral coordination state.
- `contextMenus`: Provide the explicit **"PortalFX: open link in this tab"** context-menu item.
- **Optional host permissions (`http://*/*`, `https://*/*`, `<all_urls>`):** Zero website host permissions are requested at install. Exact-origin arrival and left-click access are requested only from explicit buttons in Studio or the popup for one `http(s)` origin. Optional `<all_urls>` access is requested only when you explicitly turn on **All websites & URL path changes** or **Allow left-click snapshots**. Feature approval lists remain independent; removing one preserves permission still needed by the other, and Chrome's site-access controls or **Revoke all-sites permission** revoke optional access immediately.

## 5. Protected Contexts

Incognito mode is disabled (`incognito: "not_allowed"`). PortalFX refuses browser-internal and extension pages. It skips known sensitive routes and skips or cancels for password/payment/file/one-time-code fields, focused editors, open modals, and fullscreen views. Structural heuristics do not read form values and cannot identify every sensitive page. A visible frame can contain personal information, so turn off **Use page pixels** or exclude a site whenever you do not want its pixels processed. Reduced motion is respected by default and is configurable in Studio.

## 6. Control and Deletion

You can disable effects globally, exclude exact origins via **Skip this site**, turn off page-pixel capture, left-click snapshots, or sound, or remove arrival, left-click, and `<all_urls>` permissions from the popup, Studio, or Chrome's Site access panel. Removing the extension deletes Chrome-managed settings and permissions; JSON preset files you exported remain under your control. Browser profile backups or operating-system memory management are outside the extension's control.

## 7. Limited Use and Voluntary Feedback

PortalFX uses locally handled website content and browsing context only to provide its stated visual-effects features and their safety checks. It does not use them for advertising, profiling, sale, human review, or purposes unrelated to those features. Its use of that data follows the Chrome Web Store User Data Policy, including the Limited Use requirements.

There is no automatic feedback upload. If you voluntarily contact the publisher through a beta invitation or the Chrome Web Store support channel, send only information you choose to share. Do not include private page captures, credentials, or personal browsing details. The selected support platform's own privacy practices apply to that voluntary message. The public publisher/support contact must be recorded before a public listing is submitted.

## 8. Policy Hosting and Changes

The extension includes this policy (`privacy.html`) for offline reading, and a matching static copy (`site/privacy.html`) may be published over HTTPS for Store review. Visiting that website is a separate action; its hosting provider may process ordinary web-request logs. PortalFX itself does not fetch that site or send extension data to it. Changes to this policy will be dated and included with the relevant release.
