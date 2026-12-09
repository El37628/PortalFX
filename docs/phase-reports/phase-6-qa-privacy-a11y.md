# Phase 6 — Security, Privacy, Built-ZIP, and Accessibility Review

Date: 9 December 2026

## 1. Security & Built-ZIP Packaging Audit

Verified via [audit-build.mjs](file:///home/findteam/portalfx/scripts/audit-build.mjs) and [audit-zip.mjs](file:///home/findteam/portalfx/scripts/audit-zip.mjs) against `apps/extension/.output/*-chrome.zip`:

- **Manifest V3 least privilege:** `permissions` contains strictly `activeTab`, `contextMenus`, `scripting`, `storage`. Zero install-time `host_permissions`, zero static `content_scripts`, zero `web_accessible_resources`, zero `externally_connectable`, `incognito: "not_allowed"`.
- **Content Security Policy:** `script-src 'self'; object-src 'self';`.
- **No remote or dynamic code:** Archive extraction confirms zero `.map` files, zero `eval` / `new Function`, zero remote `import('http...')`, zero external font/CDN URLs, and zero dev/HMR endpoints.
- **Worker/controller isolation:** `chunks/popup-*.js` (< 15 kB), `content-scripts/arrival.js` (< 15 kB), and `content-scripts/controller.js` (< 180 kB) contain zero Three.js/WebGL renderer code. WebGL live preview sits strictly in lazy `chunks/studio-preview-*.js`, loaded only when visible Studio activates live preview.
- **Third-party licenses & asset provenance:** All production dependencies (`pnpm licenses list --prod --json`) use approved permissive licenses (`MIT`, `ISC`, `Apache-2.0`, `BSD-*`, `0BSD`), exact license texts are bundled inside `THIRD_PARTY_NOTICES.txt` in the release ZIP, and [ATTRIBUTION.md](file:///home/findteam/portalfx/assets/ATTRIBUTION.md) confirms all artwork, shaders, and Web Audio synthesizers are original.

## 2. Privacy & Schema Fuzzing Hardening

- **Network & pixel isolation ([qa-hardening.spec.ts](file:///home/findteam/portalfx/tests/e2e/qa-hardening.spec.ts)):** Automated Playwright monitoring confirms zero outbound requests outside extension/localhost test origins, zero idle `requestAnimationFrame` loops before Play, zero `data:image/` or pixel buffers persisted in `chrome.storage.local` or `chrome.storage.session`, and automatic cleanup of expired session coordination markers.
- **Schema & URL fuzzing ([fuzz-schemas.test.ts](file:///home/findteam/portalfx/tests/unit/fuzz-schemas.test.ts)):** 250+ deterministic seeded fuzz payloads plus targeted adversarial inputs test `workerMessageSchema`, `contentMessageSchema`, `presetSchema`, `parseImportedPreset` (strict 64 KiB cap), `preferencesSchema`, `settingsPatchSchema`, `readPreferences` (safe `enabled: false` corrupt recovery), `originSchema`, `allowedUrl`, and `exactOriginPattern`. Prototype pollution (`__proto__`), invalid URL schemes, credentialed/sensitive routes, and unbounded numeric inputs are rejected without throwing.

## 3. Accessibility Review

- **Keyboard & landmark navigation ([options/main.tsx](file:///home/findteam/portalfx/apps/extension/entrypoints/options/main.tsx), [popup/main.tsx](file:///home/findteam/portalfx/apps/extension/entrypoints/popup/main.tsx)):**
  - Single `<h1>` heading, `<header>`, `<nav aria-label="Studio sections">`, and `<main>` landmarks; visible `"Skip to Studio workspace"` skip link reachable cleanly on first `Tab`.
  - Toolbar popup auto-focuses `Play on this page` once settings finish loading (`Return` triggers immediately).
  - Automated DOM audit in `qa-hardening.spec.ts` verifies zero unlabeled interactive controls (`button`, `input`, `select`, `textarea`, `a[href]`).
  - Narrow viewport check (`390 × 844`) confirms zero horizontal overflow (`scrollWidth <= innerWidth`).
- **Sensory & motion safety:**
  - `respectReducedMotion` defaults to `true`, suppressing browser overlays and keeping Studio preview settled (`paused` frame) under OS `prefers-reduced-motion: reduce`.
  - Audio cues (`sound.enabled`) default to `false` (muted) and require explicit opt-in + user gesture unlock.
  - High-contrast dark palette tokens in [styles.css](file:///home/findteam/portalfx/packages/ui/src/styles.css) (`--background: #0b1019`, `--card: #111925`, `--foreground: #eef2f7`, `--primary: #8bdac7`).

## 4. Known Unsupported Cases (Explicit Matrix)

1. Internal browser UI (`chrome://`, `about:`, `edge://`, Chrome Web Store URLs) and incognito windows.
2. PDFs, binary downloads (`.pdf`, `.zip`, `.exe`, `.dmg`, etc.), credentialed URLs, and login/payment/banking/OAuth/checkout paths matched by [policy.ts](file:///home/findteam/portalfx/apps/extension/browser/policy.ts).
3. Pages with active `<dialog open>`, `:modal`, open `[popover]`, fullscreen elements, focused inputs/textareas/selects/contentEditable elements, or active IME composition.
4. Ordinary left-click navigations (never intercepted; explicit triggers and optional approved-origin arrivals only).
5. Headless or software-only contexts lacking WebGL2 (`ThreeStage` throws synchronously -> safe skip/cleanup).
