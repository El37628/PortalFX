<p align="center">
  <img src="assets/readme/hero.svg" alt="PortalFX — Bend the page. Explicit cinematic effects, rendered locally." width="1200" />
</p>

<p align="center">
  <a href="docs/release/RELEASE_CHECKLIST.md"><img src="assets/readme/beta.svg" alt="Local release candidate 1.3.0" height="28" /></a>
  <a href="docs/permissions.md"><img src="assets/readme/chrome.svg" alt="Chrome Manifest V3" height="28" /></a>
  <a href="docs/ARCHITECTURE.md"><img src="assets/readme/webgl.svg" alt="Three.js and WebGL 2" height="28" /></a>
  <a href="docs/PRIVACY_POLICY.md"><img src="assets/readme/local.svg" alt="Local-only processing" height="28" /></a>
  <a href="LICENSE"><img src="assets/readme/license.svg" alt="MIT license" height="28" /></a>
</p>

<p align="center">
  <strong>Open a rift. Bend light. Shatter the page.</strong><br />
  Six cinematic effects, a reusable WebGL engine, and a local customization Studio.<br />
  You choose when the effects play.
</p>

<p align="center">
  <a href="#get-started">Get started</a> ·
  <a href="#effects">Explore the effects</a> ·
  <a href="assets/release/1.3.0/explicit-handoff.webm">Watch the demo ↗</a> ·
  <a href="docs/INSTALLATION.md">Installation guide</a> ·
  <a href="docs/PROGRESS.md">Project status</a>
</p>

> [!NOTE]
> **Local release candidate (`1.3.0`), not a published store release.** Features a guided consumer-friendly Studio & Popup UI, instant live preview feedback when tuning sliders, six WebGL2 effects with Dual-Kawase bloom, Shuffle & per-site pinning, click-origin `originUv`, directional history cues, and optional automatic link & URL-path transitions. Physical GPU benchmarks and retail Chrome public-site sign-off remain pending. See the [release checklist](docs/release/RELEASE_CHECKLIST.md).

<a id="effects"></a>

## <img src="assets/readme/icons/sparkles.svg" width="20" height="20" alt="" /> Six ways to bend reality

Plus **Cyber Glitch** (slice shear, chromatic split & CRT scanlines), **Ember Burn** (thermal scorch front & rising sparks), and **Liquid Mercury** (reflective fluid ripples & iridescent Fresnel caustics).

|                                                    <img src="assets/readme/icons/hole.svg" width="20" height="20" alt="" /> Black Hole                                                     |                                                         <img src="assets/readme/icons/rift.svg" width="20" height="20" alt="" /> Dimensional Rift                                                          |                                                         <img src="assets/readme/icons/shatter.svg" width="20" height="20" alt="" /> Reality Shatter                                                          |
| :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <a href="assets/release/1.3.0/02-black-hole.png"><img src="assets/release/1.3.0/02-black-hole.png" alt="Black Hole bending the synthetic page around its luminous core" width="260" /></a> | <a href="assets/release/1.3.0/03-dimensional-rift.png"><img src="assets/release/1.3.0/03-dimensional-rift.png" alt="Dimensional Rift opening a charged seam through the synthetic page" width="260" /></a> | <a href="assets/release/1.3.0/04-reality-shatter.png"><img src="assets/release/1.3.0/04-reality-shatter.png" alt="Reality Shatter separating the synthetic page into irregular fragments" width="260" /></a> |
|                                                           Gravitational lensing, spiraling light and a luminous accretion disk.                                                            |                                                                      A spatial tear with a refracted boundary and an energetic core.                                                                       |                                                                   Image-mapped fragments with depth, crystalline edges and outward motion.                                                                   |

<p align="center"><sub>Actual built Studio previews on original synthetic artwork. Click an image for the full view. These are paused previews, not hardware performance claims.</sub></p>

## <img src="assets/readme/icons/controls.svg" width="20" height="20" alt="" /> Make the effect yours

|                                                                                                      | What you can do                                                                                 |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **<img src="assets/readme/icons/play.svg" width="20" height="20" alt="" /> Play intentionally**      | Use **Play on this page** in the toolbar popup or the `Ctrl+Shift+Y` keyboard shortcut.         |
| **<img src="assets/readme/icons/controls.svg" width="20" height="20" alt="" /> Customize in Studio** | Preview synthetic artwork, adjust parameters, scrub the timeline and save local presets.        |
| **<img src="assets/readme/icons/swap.svg" width="20" height="20" alt="" /> Share a preset**          | Import or export bounded JSON. No account or server is required.                                |
| **<img src="assets/readme/icons/shield.svg" width="20" height="20" alt="" /> Keep control**          | Exclude sites, disable page-pixel capture, respect reduced motion or turn effects off globally. |
| **<img src="assets/readme/icons/sound.svg" width="20" height="20" alt="" /> Add sound optionally**   | Local synthesized cues stay muted until you opt in.                                             |

<details>
<summary><strong><img src="assets/readme/icons/window.svg" width="20" height="20" alt="" /> See the Studio workspace</strong></summary>

![PortalFX Studio gallery and synthetic preview workspace](assets/release/1.3.0/01-studio.png)

The live Three.js preview loads when you launch it. Studio supports stage selection, aspect ratios, source resolutions, pause/replay, seeking, parameter controls and local presets. Hidden-tab disposal keeps previews from running in the background.

</details>

<a id="get-started"></a>

## <img src="assets/readme/icons/rocket.svg" width="20" height="20" alt="" /> Try it locally

Use **Node 22.20.0** and **pnpm 10.28.2**, both pinned in the workspace.

```bash
pnpm install --frozen-lockfile
pnpm package:all
pnpm fixtures
```

1. Open `chrome://extensions` (Chrome) or `edge://extensions` (Microsoft Edge) in an isolated profile and enable **Developer mode**.
2. Choose **Load unpacked** and select `apps/extension/.output/chrome-mv3` (Chrome) or `apps/extension/.output/edge-mv3` (Edge).
3. Open `http://localhost:4173`, then click **Play on this page** in the toolbar popup.
4. Open **Studio** to explore all six effects, toggle **Shuffle effects**, pin per-site favorites, customize parameters and review capture/site controls.

The audited Chrome and Microsoft Edge ZIPs and `.sha256` sidecars are generated under `apps/extension/.output/portalfx-1.3.0-chrome.zip` and `apps/extension/.output/portalfx-1.3.0-edge.zip`. For updates, keep the same unpacked directory. See the [installation and update guide](docs/INSTALLATION.md).

| Action                          | Trigger                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Play on this page**           | Toolbar popup → **Play on this page**                                                           |
| **Direct playback**             | **Ctrl+Shift+Y**, or Command on macOS; resolve conflicts at `chrome://extensions/shortcuts`     |
| **Cancel mid-effect / hold**    | **Escape**                                                                                      |
| **Animate left-click & routes** | Popup or Studio → approve a site, or turn on **All websites & URL path changes** (`<all_urls>`) |
| **Enable optional arrival**     | Studio → grant access to one exact origin                                                       |

## <img src="assets/readme/icons/shield.svg" width="20" height="20" alt="" /> Your page stays on your device

Explicit playback (and optional **Allow left-click snapshots**) can process **one visible page frame in transient memory** when **Use page pixels** is enabled. Frames are never saved or uploaded by the extension. Turn off **Use page pixels** or **Allow left-click snapshots** for procedural rendering, or exclude a site via **Skip this site**.

There are no accounts, servers, analytics or external runtime requests. Install-time permissions are limited to `activeTab`, `scripting` and `storage`. Optional arrival, per-site left-click, and opt-in `<all_urls>` left-click/route transitions remain revocable anytime.

**Ordinary browsing stays native by default.** Opt in to experimental left-click / URL-path mode to animate eligible same-tab links, `origin + pathname` route updates and Back/Forward navigation, including history entries with different queries. Ctrl/Cmd-click, middle-click, downloads, forms and page-prevented events retain native behavior. PortalFX does not promise a seamless canvas across origins. Unsupported contexts skip safely. Sensitive-page checks cannot identify every private page; capture opt-out and exclusions remain available. Shadow DOM provides style isolation, not a privacy boundary.

[Privacy policy](docs/PRIVACY_POLICY.md) · [Permissions and support matrix](docs/permissions.md) · [Known limitations](docs/release/KNOWN_ISSUES.md)

## <img src="assets/readme/icons/code.svg" width="20" height="20" alt="" /> For developers

**WXT · strict TypeScript · Three.js · WebGL 2 / GLSL · React · Tailwind v4 · shadcn/ui**

The rendering engine stays independent of React and Chrome APIs. Effects use deterministic time, seeded behavior and tracked resource ownership, with conservative Auto quality, bounded memory and explicit cleanup.

<details>
<summary><strong><img src="assets/readme/icons/controls.svg" width="20" height="20" alt="" /> Development and benchmark commands</strong></summary>

```bash
pnpm dev:extension
pnpm dev:playground

# Serve the production workbench at http://127.0.0.1:4175
pnpm --filter @portalfx/playground preview

# Local timing and ownership evidence
pnpm benchmark
pnpm benchmark:runtime
pnpm benchmark:effects
pnpm benchmark:hardening
```

The development workbench runs at `http://127.0.0.1:5173`. It provides deterministic play/pause/replay/cancel, seeking, synthetic source/seed/stage controls and synthetic-only PNG export, alongside the separate engineering probe.

Benchmarks report development-browser frame intervals and owned-resource estimates. Headless/SwiftShader results do not certify physical hardware FPS or driver memory. Auto starts conservatively at Low; explicit higher tiers remain subject to capability, budget and sustained-frame limits.

`pnpm benchmark:optimization` retains the historical Phase 6A source baseline regardless of the output evidence directory. Phase 6B intentionally changed artwork, so that image-equivalence comparison is historical evidence rather than the current release gate.

</details>

<details>
<summary><strong><img src="assets/readme/icons/check.svg" width="20" height="20" alt="" /> Phase-end validation and native Chrome checks</strong></summary>

Write coverage while implementing, then run checks **together after phase implementation is complete**, not after individual tasks:

```bash
pnpm exec playwright install chromium
pnpm validate:phase

PORTALFX_NATIVE_UI=1 PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-7 pnpm test:e2e
```

The consolidated pass covers formatting, lint, strict types, unit tests, production/ZIP audits, a clean frozen/offline build with matching hashes, benchmarks and headless browser checks. Native checks require Linux X11, `xdotool`, `xwininfo` and ImageMagick `import`, with Chrome’s default light menu theme. Prefer an isolated Xvfb display with `PORTALFX_VIRTUAL_DISPLAY=1`; see the [Phase 7 report](docs/phase-reports/phase-7.md) for the actual recipe and results.

The headless suite explicitly skips native checks and does not prove a trusted `activeTab` invocation. `PORTALFX_CHROME_PATH` can select Chrome for Testing. Retail Chrome installation and public-site smoke tests remain manual gates.

General browser trace/video/screenshot collection is off. The opt-in `PORTALFX_PHASE0_GATE=1` gate records only known synthetic fixtures and isolated management UI. Evidence defaults to `phase-7`; earlier phase artifacts remain separate. CI runs only through manual `workflow_dispatch`.

</details>

## <img src="assets/readme/icons/book.svg" width="20" height="20" alt="" /> Find your way around

| Guide                                                                                                                              | Contents                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| <img src="assets/readme/icons/check.svg" width="20" height="20" alt="" /> [Progress](docs/PROGRESS.md)                             | Completed work, actual results and remaining release gates |
| <img src="assets/readme/icons/code.svg" width="20" height="20" alt="" /> [Architecture](docs/ARCHITECTURE.md)                      | Shared packages, engine ports and browser boundaries       |
| <img src="assets/readme/icons/book.svg" width="20" height="20" alt="" /> [Implementation plan](docs/IMPLEMENTATION_PLAN.md)        | Phased specification and acceptance criteria               |
| <img src="assets/readme/icons/package.svg" width="20" height="20" alt="" /> [Release checklist](docs/release/RELEASE_CHECKLIST.md) | Candidate verification and publisher sign-off              |
| <img src="assets/readme/icons/bug.svg" width="20" height="20" alt="" /> [Beta feedback](docs/release/BETA_FEEDBACK.md)             | Voluntary reports without background telemetry             |
| <img src="assets/readme/icons/globe.svg" width="20" height="20" alt="" /> [GitHub handoff](docs/release/GITHUB_HANDOFF.md)         | Owner-operated push and optional privacy-page hosting      |

---

<p align="center">
  <img src="assets/extension-icon.svg" alt="PortalFX logo" width="48" height="48" /><br />
  Built for a little cinema, on your terms.<br />
  <a href="LICENSE">MIT license</a> · <a href="assets/ATTRIBUTION.md">Original artwork &amp; attribution</a> · <a href="CHANGELOG.md">Changelog</a>
</p>
