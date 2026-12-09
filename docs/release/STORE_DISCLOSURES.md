# Privacy and permission worksheet

Draft for the publisher to transfer into the live Chrome Web Store dashboard after reviewing its current field wording. No dashboard certification or submission has occurred. This document describes the current implementation; it is not store approval.

## Single purpose

Provide explicitly invoked, on-device cinematic page effects with local customization and separately approved procedural arrival reveals.

## Permission justifications

| Manifest entry             | Justification for the dashboard                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `activeTab`                | Temporary access after the user explicitly invokes Play/shortcut/link action; captures at most one visible frame when enabled and safe.                                  |
| `scripting`                | Inject bundled controller/rendering code into the approved top document, and register a small arrival loader for an explicitly granted origin.                           |
| `storage`                  | Keep preferences/presets/site rules locally and non-pixel short-lived coordination state in session storage.                                                             |
| `contextMenus`             | Offer the separate same-tab PortalFX link command. Ordinary clicks are not intercepted.                                                                                  |
| Optional HTTP(S) host pool | Declare possible optional origins so Studio can request one exact origin per user gesture for screenshot-free arrival. No install-time host grant or whole-pool request. |

Remote code: **No**. All scripts, shaders, Three.js code and audio synthesis ship in the package. No imported preset code or shaders are executed. No backend or AI API is used.

## Data handling to disclose

Do not answer “no data handled” merely because the extension is offline. It handles visible website content and browsing context locally: a transient viewport image for explicit rendering, the invoking URL and destination origin for eligibility/navigation safety, limited DOM structure for safety checks, and user-selected origins/preferences/presets. It does not read form values or maintain browsing history. Incidental visible content may contain personal information; capture is optional and sensitive-page heuristics are imperfect.

Review the dashboard's **Website content** and **Web history/browsing activity** categories against this local-only processing, and disclose incidental-content handling accurately under the live form's definitions. No data is sold, transferred to a developer server or shared for advertising, creditworthiness or unrelated profiling. No telemetry or automatic feedback upload exists. Do not infer that local handling removes disclosure obligations. [Chrome's local-processing FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq).

Retention: screenshot references/textures live only for the effect and are disposed at completion/cancellation/error. Local settings persist until changed/uninstalled. Session coordination records enforce bounded lifetimes on use and are pruned on startup/tab closure. Exported preset files remain wherever the user saves them. The exact behavior is in the [canonical privacy policy](../PRIVACY_POLICY.md).

## Publisher review before submission

- Supply the actual published policy/support URLs; compare the hosted policy with the bundled copy.
- Review the Limited Use certifications against the implementation and current [privacy-field guidance](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy).
- Ensure listing, screenshots and in-product capture explanation agree. Do not promise every website, seamless browser transitions or certified FPS.
- Record the ZIP SHA-256 and publisher's answers in the release checklist. This file does not preselect or submit live dashboard declarations.
