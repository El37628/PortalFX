# PortalFX

A local-first Chrome MV3 visual-effects extension with three bundled cinematic effects, a reusable deterministic WebGL engine, guarded explicit actions and local Studio customization. **0.1.0-beta.1 is a local candidate, not a published release.** Automated Phase 6 hardening passed; physical GPU and retail public-site sign-off remain pending. See [current progress](docs/PROGRESS.md), the [Phase 7 report](docs/phase-reports/phase-7.md) and the [release checklist](docs/release/RELEASE_CHECKLIST.md).

Build the candidate with `pnpm package:extension`. The ZIP and SHA-256 sidecar are under `apps/extension/.output/portalfx-0.1.0-beta.1-chrome.zip`. See the [installation and update guide](docs/INSTALLATION.md), [known issues](docs/release/KNOWN_ISSUES.md), [privacy policy](docs/PRIVACY_POLICY.md), [changelog](CHANGELOG.md) and [MIT license](LICENSE). GitHub hosting is optional; the owner will handle any push using the [handoff](docs/release/GITHUB_HANDOFF.md).

Progress is tracked by phase in [the implementation plan](docs/IMPLEMENTATION_PLAN.md). See [Phase 0 evidence and remaining checks](docs/phase-reports/phase-0.md).

## Run locally

Use Node **22.20.0** and pnpm **10.28.2** (also pinned in the workspace).

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm fixtures
```

In an isolated Chrome profile, open `chrome://extensions`, enable Developer mode and load unpacked **`apps/extension/.output/chrome-mv3`**. Open `http://localhost:4173` or `http://localhost:4174`.

- Open the toolbar popup and click **Play on this page**, or press **Ctrl+Shift+Y** (Command on macOS) for the separate direct-play shortcut. Chrome may require assigning a conflicting shortcut at `chrome://extensions/shortcuts`. You can also assign an optional popup action shortcut there.
- Right-click a plain link and choose **PortalFX: open link in this tab**. It opens the URL once in the current tab. Website click handlers, downloads, forms and new-tab semantics are not recreated.
- **Escape** cancels before a link is committed. Ordinary browsing is unaffected.
- Open **Studio** from the popup or extension Options for a lazy live synthetic WebGL preview, effect parameters, local presets/import/export, enable/disable, capture opt-out, **Sites to skip**, local diagnostics and optional site-approved arrival reveals.

Arrival requests persistent scheme/host/port access only after clicking Allow arrival, and PortalFX also checks your exact saved origin. A browser that refuses that permission scope leaves arrival disabled. Screenshot access remains tied to explicit invocation. See [the permission matrix](docs/permissions.md).

Screenshots remain in extension memory and are never stored or sent to a server. The page can observe its injected overlay; Shadow DOM is style isolation. Sensitive routes/forms, focused inputs, reduced motion, incognito and restricted pages skip playback. Capture may be skipped if identity, timing or permission is uncertain.

## Phase validation

Write tests while implementing tasks, then run the following together **at the end of a phase's implementation**, not per task:

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm validate:phase
PORTALFX_NATIVE_UI=1 PORTALFX_PHASE0_GATE=1 PORTALFX_EVIDENCE_PHASE=phase-7 pnpm test:e2e
```

The native suite needs Linux X11 (`DISPLAY`), `xdotool`, `xwininfo` and ImageMagick `import`, with Chrome's default light menu theme. It uses real shortcuts, context-menu selection and Chrome permission confirmation in an isolated profile. Use an isolated Xvfb display (`PORTALFX_VIRTUAL_DISPLAY=1`) to avoid host focus interference. The default headless suite explicitly skips native checks; a headless pass does not validate `activeTab`. General browser trace/video/screenshot collection is off. The opt-in `PORTALFX_PHASE0_GATE=1` suite records only the known synthetic fixtures. `PORTALFX_CHROME_PATH` may select an official Chrome for Testing executable; ordinary retail Chrome requires manual unpacked loading and is not supported by the automated sideload flags.

Development uses `pnpm dev:extension` and `pnpm dev:playground` (standalone workbench on `http://127.0.0.1:5173`). A built workbench can be served with `pnpm --filter @portalfx/playground preview` on port 4175. The workbench supports deterministic Play/Pause/Replay/Cancel, timeline seeking, source/seed/quality controls, an optional local sound cue and synthetic-only PNG frame export. The workbench runs Black Hole, Dimensional Rift and Reality Shatter as well as the separate engineering probe, with deterministic stage and parameter controls.

`pnpm benchmark` observes synthetic texture preparation/first render submission. `pnpm benchmark:runtime` records the shared study's frame intervals and resource estimates across quality tiers. Both use development headless Chromium and do not certify a physical hardware quality tier. Auto quality starts conservatively at low; higher tiers are explicit options with capability checks and sustained-frame degradation. Muted mode creates no AudioContext; opt-in sound unlocks only in the direct Play/Replay gesture.

`pnpm validate:phase` runs format, lint, types, unit tests, production builds/audits, clean offline/frozen install and matching output hashes, static, runtime and flagship-effect benchmarks, and headless browser integration together at phase completion. CI is **manual `workflow_dispatch` only**, so it is not triggered after individual tasks. Native checks form the separate phase-end display pass. `pnpm test:visual` runs the opt-in synthetic frame/recording gate on an available native display. `PORTALFX_EVIDENCE_PHASE=phase-7` (the current default) stores synthetic evidence under this subphase instead of replacing earlier artifacts. `pnpm benchmark:optimization` compares the preserved pre-change engine against the current production playground at matching buffers; its raw timing/visual/cleanup observations do not certify hardware targets. `pnpm package:extension` builds, canonically packages and audits the exact production ZIP.

Shared contracts, browser-free engine ports and boundaries are described in [the architecture guide](docs/ARCHITECTURE.md). Settings schema 3 migrates schemas 1/2; corrupted or unsupported settings recover with playback disabled. Release readiness still depends on the later hardware, privacy, installation and store review gates.

The optimization comparison retains the historical Phase 6A source baseline regardless of the output evidence directory. Phase 6B intentionally changed artwork, so that historical image-equivalence gate is not the current release gate. Current release QA uses the effects matrix, `benchmark:hardening` and the release/browser checks.
