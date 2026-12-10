# Privacy and permission worksheet

Draft for the publisher to transfer into the live Chrome Web Store dashboard after reviewing its current field wording for `1.0.0`. No dashboard certification or submission has occurred. This document describes the current implementation; it is not store approval.

## Single purpose

Provide explicitly invoked, on-device cinematic page effects with local customization, separately approved exact-origin arrivals, and opt-in experimental left-click / URL-path transitions.

## Permission justifications

| Manifest entry                        | Justification for the dashboard                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `activeTab`                           | Temporary access after the user explicitly invokes **Play on this page** or the keyboard shortcut; captures at most one visible frame when **Use page pixels** is enabled and context is safe.                                                                                                                                                                                                                                                    |
| `scripting`                           | Inject bundled controller and on-demand WebGL overlay renderer into the eligible top document (reusing active instances per `documentId`), and register small arrival/left-click loaders on explicitly granted origins.                                                                                                                                                                                                                           |
| `storage`                             | Store local preferences, parameters, presets, left-click mode toggles, and site rules (`chrome.storage.local`) plus bounded non-pixel coordination state (`chrome.storage.session`).                                                                                                                                                                                                                                                              |
| Optional `http://*/*` / `https://*/*` | Exact-origin permission pool requested one scheme/host/port at a time on explicit user gesture in Studio for procedural arrival or per-site left-click transitions. Zero install-time host access.                                                                                                                                                                                                                                                |
| Optional `<all_urls>`                 | Requested **only** when the user explicitly toggles **All websites & URL path changes** or **Allow left-click snapshots** in the popup/Studio. Required because `activeTab` alone cannot cover non-excluded link clicks, SPA/DOM `origin + pathname` route transitions, or transient single-session left-click viewport snapshots across visited sites. Immediately revocable via **Revoke all-sites permission** or Chrome Site access settings. |

Remote code: **No**. All scripts, shaders, Three.js code, vectors, and audio synthesis ship locally in the package. No imported preset JSON executes code or shaders. No backend or AI API is used.

## Data handling to disclose

Do not answer “no data handled” merely because the extension is offline. It handles visible website content and browsing context strictly on-device: a transient single-session viewport image for explicit or opted-in left-click snapshot rendering, active tab `origin + pathname` and destination origin in volatile memory for eligibility/navigation safety and opt-in SPA/DOM route comparison (query strings and `#hash` fragments are ignored), limited DOM structure for sensitive-context checks, and user-selected origins/preferences/presets. It does not read form values or maintain browsing history. Incidental visible content may contain personal information; pixel capture is optional and sensitive-page heuristics are imperfect.

Review the dashboard's **Website content** and **Web history/browsing activity** categories against this local-only processing, and disclose incidental-content handling accurately under the live form's definitions. No data is sold, transferred to a developer server, or shared for advertising, creditworthiness, or unrelated profiling. No telemetry or automatic feedback upload exists. Do not infer that local handling removes disclosure obligations. [Chrome's local-processing FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq).

Retention: screenshot references and WebGL textures live only inside the active effect session and are disposed on completion, cancellation (`Escape`, scroll, focus/tab switch), or error. Local settings persist until changed or uninstalled. Session coordination records enforce bounded lifetimes (up to 10 s commit / 10 min receipt) and are pruned on startup and tab closure/replacement. Exported preset files remain wherever the user saves them. Exact behavior is documented in the [canonical privacy policy](../PRIVACY_POLICY.md).

## Publisher review before submission

- Supply the actual published policy/support URLs (e.g., hosted `site/privacy.html`); verify HTTP 200 public access and compare against bundled `privacy.html`.
- Include clear reviewer test notes explaining that `<all_urls>` is optional (disabled on install) and triggered strictly by the **All websites & URL path changes** / **Allow left-click snapshots** controls.
- Review the Limited Use certifications against the implementation and current [privacy-field guidance](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy).
- Ensure listing copy, `1.0.0` screenshots, and in-product capture explanations agree. Do not promise universal site compatibility or certified hardware FPS.
- Record the exact `1.0.0` ZIP SHA-256 and publisher's answers in the release checklist. This file does not preselect or submit live dashboard declarations.
