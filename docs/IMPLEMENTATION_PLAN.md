# PortalFX — Full Implementation Plan

**Product:** A real-time cinematic computer-generated visual effects engine for Chrome  
**Target:** Chrome desktop, Manifest V3  
**Architecture:** Local-first, TypeScript, WebGL 2, no backend  
**Status:** Phase 0/1/2/3/4/5 gates passed. Phase 5 Studio and customization passed 105 unit tests, reproducible offline builds and audits, runtime/effect benchmarks, 20 headless Chrome E2E checks (including onboarding, schema-driven customization, preset export/import bounds, lazy WebGL loading, hidden-tab disposal, and popup controls), and 6/6 non-headless Chromium UI checks (`studio.spec.ts` + `foundation.spec.ts`). Phase 6 Performance, privacy and QA hardening is next; hardware GPU certification, full virtual-X11 native WM hotkey/context-menu regression re-run, and Chrome Web Store QA remain Phase 6/7 gates. See [Phase 5 report](phase-reports/phase-5.md).
**Revision:** 1.0 · 9 December 2026

---

## 1. Product vision

PortalFX makes supported browsing actions feel like transitions between different realities. It is a browser VFX product, not a new-tab dashboard, productivity utility, CSS animation pack, or AI video generator.

Its defining feature is the use of the actual visible webpage as a texture in real-time GPU-rendered effects: gravitational lensing, physically simulated destruction, spatial rifts, procedural energy and cinematic lighting. The user should be able to preview, customize and enable effects without signing in or sending their browsing information to a server.

### 1.1 Product principles

- Visual quality before effect count: ship three excellent effects rather than dozens of superficial ones.
- Real-time CG: shaders, geometry, GPU particles and selective physics, not prerecorded overlays masquerading as dynamic effects.
- Browsing always wins: an animation must never prevent normal navigation or interfere with forms, accessibility or security.
- Local-first: no external AI, accounts, telemetry, remote asset fetching or mandatory backend.
- Chrome compatibility is a product requirement, not something to bypass using debugger privileges or security-header modification.
- Modular engine: separate rendering, effect definitions and browser integration so effects can be developed in a standalone playground.
- Accessible and configurable: skip, disable, reduce motion, mute, per-site exclusions and quality presets.

### 1.2 Scope and release milestones

| Capability              | First public release                                                                                                   | Later releases                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| CG effects              | Black Hole, Dimensional Rift, Reality Shatter                                                                          | Hyperspace, Absolute Zero, Matter Disintegration, Reality Folding      |
| Triggers                | Explicit action / shortcut, explicit link context menu; optional arrival effects on approved sites                     | Opt-in automatic outgoing transitions where proven safe                |
| Actual webpage textures | Source viewport capture with explicit permission; optional approved automatic capture mode only after feasibility gate | Higher-quality handoff variants if supported                           |
| Cross-origin navigation | Separate outgoing and incoming stages with normal browser navigation between                                           | Improved handoff, never a promise of seamless browser-wide compositing |
| Studio                  | Live preview, effect parameters, quality, sound, per-site preferences, JSON import/export                              | Declarative effect graph, community preset files                       |
| Sound                   | Bundled original/licensed short SFX, off by default                                                                    | More sound packs                                                       |
| Distribution            | Chrome Web Store and reproducible release ZIP                                                                          | Other Chromium browsers after testing; Firefox separately              |

**Explicit non-goals:** replacing Chrome's native tab bar/address bar; animating every browser action; changing third-party site content permanently; injecting into restricted Chrome pages; continuous screenshot recording; network proxy, security-header stripping, debugger API, remote executable plugins, server-side video generation, user accounts, a paid tier or public marketplace in v1.

## 2. Technical feasibility and architectural decisions

### 2.1 Hard browser boundaries

1. `chrome.tabs.captureVisibleTab(windowId, options)` captures the active tab's visible viewport, not the full document, and requires `activeTab` or `<all_urls>` access. An individual site host grant alone does not satisfy this capture API's documented permission condition. The screenshot is not a live GPU texture; it must be decoded and uploaded.
2. Chrome limits `captureVisibleTab` to two calls per second. Implement an extension-wide conservative limiter, not a per-tab limiter alone. A screenshot is a still image; do not build a continuous screen capture pipeline with this API.
3. A content script and its visible canvas belong to a document. On cross-document navigation the original canvas is lost or frozen. An offscreen document is hidden and cannot provide a persistent visible overlay on the browser viewport. Cross-origin native view transitions are not a general extension solution.
4. `webNavigation` observes navigation, it cannot cancel it. `onHistoryStateUpdated` reports SPA history changes after the update; it does not provide a guaranteed pre-change capture. BFCache, prerendering, redirects and service-worker restarts require document identity checks.
5. Browser pages, the Chrome Web Store, other extension pages, incognito unless specifically permitted, many PDFs and browser-native UI are unsupported. Even if a capture API can capture a restricted page under some permissions, PortalFX must explicitly refuse to do so.
6. Normal Chrome extensions cannot intercept all address-bar, keyboard, native back/forward or tab-switch operations before they happen. Do not advertise universal effects.
7. The extension cannot obtain the target site's future screenshot before it loads without a separate rendering context, which would cause privacy, session, side-effect and performance problems. Do not prefetch pages, create hidden destination tabs or iframe arbitrary sites. Instead use a procedural intermediate visual and reveal the live destination document when eligible.
8. Captured screen pixels are potentially sensitive. Never persist them, expose them in shared DOM attributes or transmit them outside extension contexts; a page can still inspect its own DOM, including an injected canvas, so Shadow DOM is style isolation, not a security boundary.

### 2.2 Supported interaction modes

| Mode                                              | Source capture                                                                                                               | Navigation semantics                                | Release status                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------ |
| Preview in Studio                                 | Bundled synthetic textures only                                                                                              | No real navigation                                  | Required                                         |
| Play effect on current tab                        | Explicit extension invocation grants activeTab; no navigation                                                                | Pure visual effect then restore live page           | Required                                         |
| Portal link context menu                          | User invokes extension context-menu item on an ordinary HTTP(S) link; activeTab capture if available                         | Explicit alternative navigation, same tab, GET only | Required after spike                             |
| Arrival mode                                      | No capture required; procedural transparent reveal                                                                           | Observes normal navigation, never blocks it         | Optional per-site grant in v1                    |
| Automatic outgoing link mode                      | Requires optional broad capture access or existing valid activeTab grant, plus source/destination permissions as appropriate | Best-effort only for carefully classified links     | Experimental, disabled; ship only if gate passes |
| Native tab switch, close, address-bar/back/reload | No guaranteed pre-event capture                                                                                              | Native action unchanged                             | Arrival-only if feasible; otherwise unsupported  |

**Default permission decision:** start with `activeTab`, `scripting`, `storage`, `contextMenus` and optional host permissions for arrival mode. Request broad `<all_urls>` access only from a clearly explained user gesture if an experimental automatic screenshot feature proves worthwhile and store policy supports it. Do not include broad permissions at install by default. Add `webNavigation` only when navigation observation is implemented and justified; it can reveal navigation metadata, so filter early and never record history. No `tabs` permission solely for `captureVisibleTab`. Disable incognito by default (`incognito: not_allowed` for v1). No `debugger`, `history`, `webRequest`, `declarativeNetRequest`, `tabCapture`, microphone or camera permissions.

### 2.3 Phase-zero go/no-go rule

Build the browser mechanics before investing in production art. Demonstrate captured page pixels in an overlay, explicit link navigation once, arrival effect under a separate site grant, and cleanup during tab switches, permission revocation, redirect, slow load and service-worker restart.

If cross-origin continuity has a visible gap, document it and use deliberate two-stage effects. If capture is slow, denied, rate-limited or ambiguous, skip the screenshot rather than delaying browsing. If automatic interception breaks native semantics on real sites, remove that feature from the release. Studio and explicit action mode remain viable independently.

## 3. Technology stack

| Layer           | Selection                                                     | Notes                                                                        |
| --------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Extension       | WXT + Manifest V3                                             | Vite build, typed entrypoints, packaging                                     |
| Language        | TypeScript strict                                             | no unchecked boundary casts                                                  |
| UI              | React, Tailwind CSS v4, shadcn/ui                             | Studio and popup only; minimal native DOM overlay                            |
| UI state        | Zustand                                                       | UI preferences and preview controls; not a per-frame engine store            |
| Renderer        | Vanilla Three.js `WebGLRenderer`                              | WebGL 2; no React Three Fiber requirement                                    |
| Shaders         | GLSL ES 3.00 where appropriate                                | Bundled shader modules; consistent precision and color conventions           |
| Post-processing | Three.js EffectComposer + selective custom passes             | Bloom, distortion, tone/output as needed                                     |
| Particles       | Instanced geometry / GPU simulation via render targets        | Analytic motion first, ping-pong textures where justified                    |
| Physics         | `@dimforge/rapier3d-compat` candidate                         | Lazy bundled WASM; validate CSP and browser context; analytic fallback       |
| Timeline        | GSAP candidate or small deterministic timeline                | Use own clock; confirm redistribution terms, no independent permanent ticker |
| Audio           | Web Audio API                                                 | User gesture, short bundled sounds, mute default                             |
| Messaging       | `@webext-core/messaging` or narrow typed adapter              | Runtime validation regardless of TS typings                                  |
| Persistence     | Chrome storage.local; optional Dexie / IndexedDB              | Preferences, profiles, custom preset data only; no screenshot persistence    |
| Schemas         | Zod                                                           | Validate messages, settings, imported presets                                |
| Tooling         | pnpm workspace, Vite, ESLint, Prettier, Vitest, Playwright    | Build and test reproducibly                                                  |
| Art             | Blender, original GLSL, licensed CC0/properly licensed assets | No required online shader service                                            |
| Backend         | None                                                          | No remote runtime dependencies                                               |

Use current compatible stable releases at implementation time; pin exact package versions and lockfile after the spike. Pick one supported Node LTS for CI. No Next.js, database server, Electron, Unity or Unreal. WebGPU is a future experiment; GLSL ShaderMaterial is tied to WebGLRenderer, so backend abstraction does not imply free shader portability. Re-check GSAP license for standalone redistribution; use the internal timeline if the license or runtime integration is unsuitable. Keep third-party notices.

## 4. Repository architecture

```text
portalfx/
├── apps/
│   ├── extension/
│   │   ├── entrypoints/
│   │   │   ├── background.ts
│   │   │   ├── content.ts             # dynamically registered or injected
│   │   │   ├── popup/                # toolbar
│   │   │   └── options/              # full-page Studio
│   │   ├── browser/
│   │   │   ├── capture/              # permission, rate limiter, identity checks
│   │   │   ├── navigation/           # eligibility, coordinator, document lifecycle
│   │   │   ├── permissions/
│   │   │   ├── messaging/
│   │   │   ├── overlay/
│   │   │   └── storage/
│   │   ├── components/
│   │   ├── public/                   # bundled icons and static assets
│   │   └── wxt.config.ts
│   └── playground/                   # Vite standalone CG workbench
├── packages/
│   ├── contracts/                   # schemas, presets, effect IDs, shared types
│   ├── core/                        # effect lifecycle, clock, registry, quality policy
│   ├── renderer/                    # Three adapter, textures, targets, disposal
│   ├── shaders/                     # noise, masks, sampling, color, distortion
│   ├── particles/                   # GPU/analytic emitters
│   ├── physics/                     # optional Rapier adapter, analytic solver
│   ├── audio/                       # cue scheduler, gain, bundled SFX
│   ├── effects/
│   │   ├── black-hole/
│   │   ├── dimensional-rift/
│   │   └── reality-shatter/
│   └── ui/                          # shared Studio components, design tokens
├── assets/                          # authored source assets, attribution manifest
├── tests/
│   ├── fixtures/                    # two local HTTP origins, SPA, forms, downloads
│   ├── e2e/
│   ├── visual/
│   └── benchmarks/
├── scripts/                         # build audit, size reports, release packaging
├── docs/                            # ADRs, architecture, effect specifications
├── AGENTS.md
├── pnpm-workspace.yaml
└── pnpm-lock.yaml
```

Dependency direction: `contracts → core → renderer/primitives → effects → apps` denotes increasing dependency level; actual imports point toward lower-level packages. Core declares renderer/physics/audio ports; adapters implement them. Browser APIs must never be imported by the engine or effects. Effect definitions must not import React. Extension code must not depend on the playground. Avoid excessive packages if implementation complexity warrants collapsing small primitives; maintain logical boundaries. Use workspace package exports and bundle everything locally.

## 5. Chrome extension integration

### 5.1 Context ownership

| Context                           | Responsibilities                                                                                           | Prohibited                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| MV3 service worker                | Commands, context menus, permission checks, capture, rate limiting, session coordination, metadata routing | DOM, WebGL rendering, persistent in-memory state as sole source of truth |
| Top-frame isolated content script | Overlay, source texture decode, renderer, actual effect playback, cancellation                             | Persistent screenshots, page monkey-patching, arbitrary page commands    |
| Extension Studio                  | React UI, sample textures, previews, import/export                                                         | Reading real page data unless explicitly needed (not needed for v1)      |
| Storage                           | Versioned preferences; temporary non-pixel session metadata if necessary                                   | Browsing history, screenshots, tokens in logs                            |

No offscreen document in v1 unless a measured need emerges; no keepalive hacks. Keep the coordinator resilient to worker shutdown. Browser session metadata may use `chrome.storage.session` with trusted-context access only and short expiry. Source screenshot lives only in memory and is never carried across origins for v1. All runtime messages validate sender, tab, window, frame (top only), document ID, session ID, state and permission. Never trust URL strings supplied by a web page. No public `externally_connectable` bridge or arbitrary window.postMessage API.

### 5.2 Manifest and registration

- WXT background entrypoint registers listeners synchronously at worker startup; register context menu IDs idempotently on install/update.
- Use the extension command or context menu to invoke `activeTab`; verify behavior of popup invocation in real Chrome. Capture only the invoking tab while active, top-level HTTP(S), non-incognito, permitted by site policy, not an excluded/sensitive page.
- Dynamically inject the packaged content script for explicit actions using `chrome.scripting.executeScript` (or an equivalent WXT-supported mechanism). Avoid duplicate injection with an idempotent per-document controller. Validate actual WXT output file names; do not hardcode dev HMR paths in release builds.
- For optional arrival mode, request exact host grants via user gesture, register a lightweight document-start content script for approved origins, reconcile registrations after restart and permission removal. If WXT registration conflicts with build behavior, use a dedicated packaged entrypoint and test the built manifest. Do not load heavy Three/Rapier chunks on every page visit. Web-accessible resources are limited to exact needed bundled paths and matches; no secrets in them.
- Add extension CSP `script-src 'self' 'wasm-unsafe-eval'; object-src 'self';` only when needed for the selected bundled WASM approach. Test whether the relevant execution world permits compilation. Never add unsafe-eval or remote code. If WASM fails, use analytic physics or run an independently validated packaged context; do not weaken website CSP.

### 5.3 Explicit navigation sequence (primary MVP)

```mermaid
sequenceDiagram
    actor U as User
    participant W as MV3 worker
    participant S as Source content script
    participant B as Chrome
    participant D as Destination content script
    U->>W: Portal link context menu / explicit command
    W->>W: Validate tab, frame, URL, permission, rate budget
    W->>S: Ensure controller is ready
    W->>B: Capture visible viewport before mounting overlay
    B-->>W: Snapshot or failure
    W->>W: Recheck active tab and document identity
    W->>S: Start effect (or procedural fallback)
    S-->>W: Commit point or cancel/timeout
    W->>B: Navigate once to approved HTTP(S) destination
    B-->>W: Navigation committed / error
    opt Destination has an approved arrival-mode script
      D->>W: Document ready, identity and eligibility
      W-->>D: Short procedural arrival descriptor
      D->>D: Reveal live destination, dispose overlay
    end
```

Explicit link action intentionally differs from native clicking: it opens the selected URL in the current tab, does not recreate page-defined click handlers, referrer, attribution, target or download behavior. Clearly label it as a separate action. Exclude non-HTTP(S), credentialed URLs, ambiguous links, downloads when identifiable, editable targets, restricted pages and security-sensitive flows. Do not replay form submissions, POSTs, JavaScript URLs or site scripts. Redirects are handled by Chrome; never fetch the destination ourselves. If target is invalid, do not navigate. Never claim the target was successfully loaded based solely on `tabs.update` completion.

### 5.4 Session state machine

```text
IDLE → VALIDATING → CAPTURING → PREPARING → OUTGOING
     → COMMITTING → AWAITING_DESTINATION → INCOMING → COMPLETED
Any pre-commit state → SKIPPED / CANCELLED / FAILED
Any post-commit state → COMPLETED / FAILED (never navigate again)
```

- Key by `(tabId, sourceDocumentId, sessionId)` and track window ID and creation time. One in-flight session per tab and one active capture across extension. Separate per-document local overlay ownership from background coordination.
- Before commit, revalidate source identity, active tab/window, permissions and user cancellation; commit exactly once with compare-and-set within the coordinator. Persist only a short-lived commit-attempt marker before calling Chrome; if worker restarts during ambiguous commit, never blindly retry. Prefer a missed effect over duplicate navigation. For explicit action after effect failure, navigate once only if session is valid; Escape cancellation may cancel the explicit link before commit. On ordinary native navigation never cancel user navigation.
- Capture timeout and effect watchdog always free overlay and settle session; stale messages do nothing. A destroyed document cleans itself on `pagehide`, visibility loss and context invalidation. BFCache restore (`pageshow.persisted`) rechecks state without restarting old effects.
- Arrival ticket contains effect ID, seed, normalized origin when needed, allowed destination rule and expiry; no snapshot. Use a short TTL (e.g. 10 seconds) and match observed active top-frame document after commit. If worker restart loses context or redirect mismatch occurs, skip. Independent arrival-only mode may operate without a ticket on approved sites, once per committed document; avoid playing twice.
- If tab switches during capture, discard result after rechecking. The capture method targets the active tab, not a specific tab ID: no API-level atomic guarantee. Never send a possibly wrong screenshot to a document; cancel on activation, focus, navigation changes and identity uncertainty. No background tab screenshot caching.

### 5.5 Experimental automatic outgoing mode (post-MVP gate)

Do not implement global interception by default. If investigated, use optional exact-origin host permission for screenshot-free rendering (broad screenshot access would require a separate gate) with a separate explanation, per-site enablement, allow/deny rules and explicit user opt-in. Only consider trusted unmodified primary clicks on plain same-tab HTTP(S) anchors; skip events with `defaultPrevented`, modifiers, non-default targets, downloads, form controls, contenteditable, SPA/router handlers, `ping`, attribution, referrer-policy differences, shadow/iframe ambiguity and unknown site behavior. Event propagation order is not a reliable way to detect all JS routers; automatic support must be limited to proven cases rather than claiming semantic equivalence. Avoid `window.location` replacement of normal anchors when semantics differ. An arrival-only effect is the safe fallback. Never intercept payment, login, checkout, upload or submission actions. If correct semantics cannot be proven, keep automatic outgoing unshipped.

### 5.6 Trigger support matrix

| Trigger                                         | v1 behavior                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Explicit toolbar / shortcut effect              | Capture if permitted, animate in place, restore                                            |
| Explicit link context menu                      | Outgoing CG, navigate once, optional approved-site arrival                                 |
| Native link click                               | Native by default; experimental Phase 8A procedural outgoing on approved source sites only |
| SPA route update                                | No outgoing effect; optional arrival experiment later                                      |
| Reload / back / forward / typed URL             | Unchanged; arrival only where approved and not duplicated                                  |
| New tab / tab switch / tab closure              | No universal transition; never block native UI                                             |
| Restricted page / permission denied             | Skip, optionally show explanation in popup                                                 |
| Fullscreen video, input focus, IME, hidden page | Skip or cancel effect                                                                      |

## 6. Rendering engine specification

### 6.1 Render pipeline

1. Create a fixed viewport canvas in an isolated style root only when needed. Avoid altering body layout, overflow, history, native scroll, focus or existing website styles. Prefer `pointer-events: none`; use a non-blocking accessible status only if needed. Hide overlay when tab hidden. Respect top-layer/fullscreen conflicts by skipping.
2. Decode captured data URL using a local Blob/ImageBitmap path where supported. Check image dimensions and pixel ratio, downsample to quality budget, release intermediate references. Do not insert data URL into DOM attributes or use it as a CSS background. Keep capture source protected from other extension messages; cannot promise pixels inaccessible to host page with injected overlay.
3. Set texture sampling, UV origin, viewport aspect, sRGB input and linear working color correctly. Preserve orientation and screen alignment. Use `visualViewport` and resize checks; if geometry changes during capture, skip or safely adapt.
4. Render full-screen quad or mesh scene, then selective post-processing, output transform and alpha compositing. For captured outgoing effects the starting frame should align with the real page. For arrival use alpha masks and procedural geometry over the live document; no destination snapshot required.
5. Own a single `requestAnimationFrame` loop per active effect. Drive all shader uniforms, camera, particles, physics and cues from a monotonic engine clock. Clamp large deltas; physics fixed step with bounded substeps. Use GSAP paused/manual seek or internal timeline so no background ticker persists.
6. On complete/cancel/error, remove canvas, stop RAF/audio, dispose geometries, materials, textures, composer targets and world, close ImageBitmaps and detach listeners. Handle `webglcontextlost` by immediately cancelling and returning to native browsing. Dispose renderer; use forced context loss only for a renderer exclusively owned by PortalFX if benchmark supports it. No indefinite GPU context per open tab.

### 6.2 Engine APIs (illustrative contracts, not final code)

```ts
type EffectId = 'black-hole' | 'dimensional-rift' | 'reality-shatter';
type EffectStage = 'outgoing' | 'arrival' | 'in-place';
type QualityTier = 'low' | 'medium' | 'high';
interface EffectRequest {
  id: EffectId;
  stage: EffectStage;
  seed: number;
  durationMs: number;
  originUv: readonly [number, number];
  quality: QualityTier;
  params: Readonly<Record<string, number | boolean | string>>;
}
interface FrameInfo {
  elapsedMs: number;
  deltaMs: number;
  progress: number;
}
interface EffectInstance {
  prepare(signal: AbortSignal): Promise<void>;
  update(frame: FrameInfo): void;
  dispose(): void;
}
interface EffectDefinition {
  id: EffectId;
  create(ctx: EffectContext, request: EffectRequest): EffectInstance;
}
interface EffectHandle {
  finished: Promise<'completed' | 'cancelled' | 'failed'>;
  cancel(reason: string): void;
}
```

`EffectContext` injects renderer, optional immutable source texture, optional audio, quality budgets, seeded RNG, resource tracker and stage-specific capabilities. Engine owns lifecycle; effects own their tracked scene resources. Definitions include schema, defaults, stage support and capability requirements. No arbitrary strings compiled as code from imported presets. Use a small registry of bundled definitions. Ensure cancellation during async `prepare` prevents stale mounting and frees late-loaded resources.

### 6.3 Reusable primitives

- Fullscreen quad with aspect-correct UV utilities; signed distance functions for ring, ellipse and irregular rift.
- Seeded noise (value/simplex-like), fBm, curl/noise fields, time easing curves; guard singularities, zero denominators and NaN.
- Distortion/refraction sampling, chromatic offset, bloom threshold and vignette; bounded intensity.
- Instanced billboards and mesh shards; particle emitters with deterministic seeds, lifetimes, velocity, trails, color ramps and capped count.
- Analytic motion for most particles; optional floating-point render-target simulation if supported and measured. Probe capabilities and fallback to analytic/CPU-lite. Avoid readback in RAF.
- Lightweight resource scope with idempotent dispose and ownership semantics. Small capped pool inside a playback session; no global unbounded caches.
- Quality policy selects resolution, particles, post-process passes and physics budget. Use local frame time sampling, not invasive fingerprinting.
- Audio cue scheduler with master gain, bounded concurrency, fade-out and explicit user gesture unlock; no automatic sound if policy denies it.

## 7. CG production specifications

### 7.1 Effect A: Black Hole (Gravitational Collapse)

**Art direction:** deep black center, warm white/amber accretion disk, curved light streaks, blue-white edge highlights and restrained lensing. Not a flat black circle with a rotating page.

**Stages (normalized progress):** 0–15% subtle warp originating at click/center; 15–60% increasing tangential/radial UV distortion and spiraling dust; 60–85% contraction into event horizon, luminous disk peaks; 85–100% dark procedural cover then handoff. Arrival opens a small light aperture and removes mask over live destination. In-place version reverses/reconstructs original scene and returns to normal.

**Implementation:** aspect-correct radial shader with softening epsilon, bounded deflection and angular shear; texture sampling with edge clamp/fade; ring SDF, procedural disk noise with temporal rotation, lightweight pseudo-lensing (not physically accurate relativity), instanced particles; optional half-resolution bloom. No need for a full raymarch by default. Hero mode may add a bounded raymarch pass only after profiling.

**Controls:** center, radius, distortion strength, swirl, disk color palette, particle density, bloom, duration, optional SFX.

**Acceptance:** source image visually aligns at t=0; readable curved webpage features are visibly pulled toward center; disk has depth cues; no invalid pixels near center or edges; ends cleanly on dark cover or transparent restore, no permanent black screen; deterministic preview seed.

### 7.2 Effect B: Dimensional Rift

**Art direction:** an irregular spatial tear with a luminous blue/violet or amber rim, sparks emitted along its boundary, refracted surroundings and a sense of camera movement. Original artwork, no franchise logos or copied movie assets.

**Stages:** 0–18% thin tear forms at origin; 18–55% noisy aperture expands, rim energy accumulates; 55–85% sparks/trails and surrounding lens distortion, procedural tunnel visible inside; 85–100% aperture fills viewport and hands off. Arrival uses a matching expanding reveal over the live destination.

**Implementation:** procedural signed-distance aperture with animated noise, edge masks, warp field and rim layers; perspective tunnel or layered planes; particle emitters sample the contour, seeded motion. Optional bloom and short camera movement. Never pretend the portal contains the actual future website; show a procedural environment until destination is loaded.

**Controls:** rift shape, color, edge roughness, warp strength, sparks, camera intensity, duration.

**Acceptance:** visibly irregular opening rather than a simple CSS circle; coherent rim and sparks; texture refraction follows boundary; no sample bleed/UV seam; final mask expands across corners on any aspect ratio; arrival reveal does not cover the page longer than its watchdog.

### 7.3 Effect C: Reality Shatter

**Art direction:** source webpage breaks into irregular glass-like fragments with actual image segments, depth, specular glints and physically plausible outward impulse/gravity. Avoid tiled squares and excessive opacity.

**Stages:** 0–20% crack propagation from origin; 20–35% separations and highlight flash; 35–85% fragments tumble, fall and disperse; 85–100% clear viewport. Arrival uses short inverse-style geometric reveal, not a claimed reconstruction of the target snapshot.

**Implementation:** seeded 2D Voronoi or triangulated fracture pattern in normalized page space; build convex polygon shards with UVs mapped to source texture, triangulate faces and optional thin extrusion; share materials and atlas/texture. Use per-shard position/rotation and mesh batching/instancing where geometry permits. Rapier only for high quality or if collisions materially improve result; cap rigid bodies and collision pairs. Baseline analytic ballistic motion with angular velocities, damping and gravity. Shards may use stylized reflective Fresnel edges instead of expensive true refraction. Precompute topology for aspect/seed where helpful; no sync heavy work on click.

**Controls:** fracture density, impact strength, gravity, shard depth, edge highlights, duration, quality.

**Acceptance:** intact texture reconstructed at t=0, no visible grid gaps; each shard carries correct unique UV segment; believable depth and angular movement; no GPU/physics leak after repeated playback; low-tier fallback retains irregular fragments.

### 7.4 Later effects (after release)

- Hyperspace: perspective star trails, page-warp mesh and additive light, no excessive flicker.
- Absolute Zero: procedural frost growth, branching noise, refraction, then shard release using existing primitives.
- Matter Disintegration: stratified texture-colored particles, curl noise, erosion mask, GPU simulation where supported.
- Reality Folding: tessellated page mesh with hinge/curvature transforms, perspective and lighting.

Each effect must have an effect spec, parameter schema, minimum quality fallback, cancellation test, deterministic fixture, real browser demo, asset provenance and benchmark report before release.

## 8. User experience and Studio

### 8.1 Product surface

**Toolbar popup:** enabled toggle; selected effect with preview thumbnail; play on current page; quick intensity/quality; mute toggle; site status (allowed, excluded, requires permission, unsupported); open Studio; disable this site. No permission prompts on install or automatic popups.

**Studio:** dark cinematic UI, strong preview area, effect gallery, action mapping, parameter inspector, quality and accessibility settings, privacy/permissions view, preset library and import/export. Use React/Tailwind/shadcn components only outside hot rendering loop. Preview synthetic branded sample pages with light/dark modes, configurable aspect and resolution. Include pause, replay, scrub, reset and reduced-motion preview. Separate deterministic timeline seeking from physics: replay fixed steps from initial state or checkpoint within a capped budget; no arbitrary reverse of live Rapier state.

**First-run experience:** demonstrate bundled preview, explain capture locally and permission differences, let user choose explicit mode first, offer per-site arrival permission separately. Sound off. Respect OS reduced-motion by default; reduced-motion mode uses no VFX or brief non-flashing reveal. Provide keyboard navigation, visible focus, accessible labels, high contrast, screen-reader-friendly controls. Escape cancels active effects; never capture keystrokes beyond necessary shortcut handling.

**Profiles:** global default plus explicit site overrides (normalized exact origin by default), with deny rule taking precedence. Persist no list of visited sites, only user-created preferences. Never enable on banking, authentication or payment-like routes where detectable; heuristics are not foolproof, so explicit site controls remain essential. Skip editable inputs, password fields and sensitive pages. User can disable screenshot-based features entirely.

### 8.2 Settings and preset data

```json
{
  "schemaVersion": 1,
  "enabled": true,
  "mode": "explicit",
  "defaultEffect": "dimensional-rift",
  "quality": "auto",
  "durationMs": 550,
  "sound": { "enabled": false, "volume": 0.25 },
  "respectReducedMotion": true,
  "siteRules": [],
  "effectParameters": {}
}
```

Preset export contains only schema version, effect ID, label and allowlisted typed parameters. No capture images, site URLs, scripts, GLSL, external URLs or executable expressions. Validate JSON with strict schemas, reject unknown effect IDs and unsupported versions, clamp or reject out-of-bounds numeric fields, limit file size (e.g. 64 KiB) and label length. Never eval or dynamically execute imported content. Provide preview before applying. Version storage migrations, atomic-ish settings writes via one authority, default recovery, and tests for old settings. Use Chrome storage.local for small preferences. Add Dexie only for a demonstrated need (e.g. larger local preset collection); do not store screenshots there.

## 9. Performance and quality budgets

Targets are initial engineering budgets, not measured claims. Measure on a low-power integrated GPU, mainstream desktop and high-DPI system; test software rendering fallback separately. No requirement for a particular developer workstation.

| Metric                     | Initial target                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------- |
| Active animation           | 60 FPS preferred; 30 FPS minimum quality fallback when practical                                         |
| Frame time                 | p95 ≤ 16.7 ms on named reference device, ≤ 33.3 ms on low-tier target                                    |
| Idle                       | Zero active animation RAF, no WebGL canvas/audio/physics loop on idle content pages                      |
| Source capture calls       | At most 1 per explicit session; global ≤ 2/s; skip on budget exhaustion                                  |
| Capture + prepare deadline | Start with 150 ms capture/prepare soft budget, 250 ms hard budget, measured and adjustable               |
| Everyday effect            | 400–800 ms total visual time goal across stages, default 550 ms (outgoing ~350 + incoming ~200)          |
| Added navigation delay     | Explicit outgoing mode target ≤ 500 ms p95, hard watchdog 700 ms; arrival-only must not block navigation |
| Studio showcase            | 1–3 seconds allowed; explicit user choice, not default browsing                                          |
| Arrival overlay            | ≤ 300 ms default; independent watchdog ≤ 500 ms                                                          |
| Source texture             | Cap by render tier; decode/upload once; release immediately after effect                                 |
| GPU memory                 | Initial tracked texture/target budget ≤ 64 MiB low, ≤ 128 MiB medium/high unless measured justified      |
| Main-thread work           | No extension-attributable long task >50 ms in steady playback; profile first-play separately             |
| Package size               | Initial compressed release budget ≤ 12 MiB, audit additions                                              |
| Cleanup                    | No retained snapshot or live engine resources after playback/cancel; no monotonic leak in 100-cycle test |

### 9.1 Tier starting values

| Setting           |             Low |         Medium |                           High |
| ----------------- | --------------: | -------------: | -----------------------------: |
| Render max pixels |         0.65 MP |         1.3 MP |                         2.1 MP |
| DPR cap           |             1.0 |            1.5 |                            2.0 |
| Particle maximum  |             800 |          3,000 |                          8,000 |
| Shards maximum    |              48 |            120 |                            220 |
| Post effects      | None / one pass | Half-res bloom |     Selective bloom/distortion |
| Physics           |        Analytic |       Analytic | Rapier only when proven useful |

Use capability probes, conservative initial tier, user override and frame-time-based downgrade. No changes that cause visible mid-effect popping unless required to avoid jank; adjust emission/resolution at safe points. Skip effects when context unavailable, reduced-motion active, page hidden or capture fails. Prewarm shaders only in Studio or within bounded approved interaction; no hidden always-on renderer. Separate capture latency, decoding, shader compile, CPU update and GPU frame timings. Use `EXT_disjoint_timer_query_webgl2` only when available and avoid synchronous GPU queries. Record local aggregate metrics in development only; no production browsing telemetry. Report device, browser version, DPR, viewport, tier, first vs warm playback and sample count.

## 10. Security, privacy and Chrome Web Store readiness

- No remote JS/WASM/shader code, CDN execution, remote script imports or dynamically evaluated presets. Bundle resources locally and audit production output. Community effect packs initially parameter-only for bundled effects; new effect implementations require a reviewed extension release.
- Never request broader permissions for convenience; document why each is needed. Permission revocation unregisters scripts, clears session tickets and cancels effects. Source/destination access is separate.
- Never save screenshot files, persist raw captures, put capture data in debug logs, crash reports, storage, clipboard or exported presets. Release references and GPU resources on cancellation and completion; JavaScript garbage collection does not guarantee immediate physical memory erasure. Use no external network calls or telemetry from production extension. Do not claim a host page cannot observe an injected overlay.
- Filter sensitive/restricted contexts before capture. Do not capture incognito, browser settings, extension stores, file pages, password/login/payment forms or hidden/inactive documents. Do not attempt to defeat browser restrictions. Avoid automatic screenshot mode until privacy and usability are validated.
- Treat host DOM and messages as untrusted. Strict runtime schemas; no external runtime messaging, no page-supplied executable instructions, no HTML injection from preset names, no arbitrary URL redirection. Validate context-menu-provided URL and sender; protect against stale-tab/session races. Never read page cookies, form values or authentication tokens.
- No permissions escalation via site CSP modifications, CORS proxy or debugger. No collecting website content beyond the transient pixel input needed for the effect. Document actual behavior and user-facing controls in privacy policy and store listing. Store acceptance is not guaranteed; check policy at release.
- Maintain LICENSE, THIRD_PARTY_NOTICES, asset provenance and dependency review. Prefer MIT/Apache-compatible dependencies if publishing an open-source core; verify GSAP terms and asset rights before redistribution. Do not copy SlingTab implementation or third-party shaders without compatible licensing and attribution.

## 11. Test strategy and quality gates

### 11.1 Unit tests (Vitest)

- Seeded RNG, easing, UV mapping, bounds, color utility, quality policy, fixed-step clock, resource ownership and cancellation idempotency.
- Session state transitions, duplicate commit prevention, timeout, tab/document identity changes, rate limiter (fake clock), invalid/expired ticket, worker restart recovery.
- URL and context eligibility, permissions state, site rule precedence, settings migration, preset validation (unknown keys, malformed data, huge inputs, NaN/infinity via runtime messages).
- Audio scheduler unlock/mute/cleanup; geometry UV mapping and shard triangulation; schema contracts and effect registry consistency.

### 11.2 Browser integration (Playwright + real Chrome smoke test)

Use unpacked MV3 extension in persistent Chromium context, packaged extension path, local fixture servers on two origins. Verify actual extension APIs; do not mistake mocked APIs for Chrome feasibility. Some native UI/permission dialogs/context menus require manual Chrome verification; do not simulate them and claim full E2E coverage. Headed runs and hardware GPU runs are necessary; CI software rendering is not a performance benchmark.

Fixture matrix: standard anchors, cross-origin redirect, slow/failing destination, downloads, target blank, modifiers, forms POST, router prevented clicks, SPA history change, iframe, shadow DOM, input focus, contenteditable, fullscreen, BFCache, resize/zoom, DPR, restricted page, simultaneous tab/window activation, revoked permissions, service-worker termination, disabled extension, WebGL context loss, denied audio and capture limit.

Verify no duplicate navigation, no altered history for native mode, no lost form state due to extension, no unexpected request, no overlay stuck, no page style mutation, no raw image in persistence, no unauthorized arrival/capture. Real Chrome manual testing on representative sites (news, documentation, video, SPA, commerce without submitting transactions). Do not test real sensitive capture.

### 11.3 Visual and performance tests

- Deterministic synthetic textures, fixed seeds, capture frames at t=0/25/50/75/100% for each effect/tier; GPU-driver tolerance instead of brittle exact pixel hashes. Baseline on fixed browser/render environment; visual review for artistic quality.
- Test dark/light pages, portrait-ish/wide/ultrawide viewports, 100/125/200% zoom, high contrast and high DPI. Verify no inverted texture, color shift, seams, clipped masks or visible texture jump.
- Run 100 repeated effects, cancellation midway, rapid invocations and multiple tabs. Count owned resources, check JS heap/GPU estimates and inspect DevTools/Spector.js. Distinguish expected browser cache from leaks.
- Benchmark first use and subsequent use; track p50/p95 capture, prepare, added navigation delay, frame time, dropped frames, package size. Fail or downgrade if budget missed. Manually review cinematic polish against original reference board; screenshot diffs cannot prove artistic quality.

### 11.4 CI and release checks

`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, browser smoke, dependency/license audit, package/manifest audit, size report. Use lockfile frozen install, pinned CI runtime, no secrets in build. Upload visual and benchmark reports as CI artifacts; package ZIP from verified production build only. Test unpacked build in clean Chrome profile and upgrade from previous version. No auto-publishing without human release approval.

## 12. Phased implementation roadmap

Execute phases in order. Mark completed implementation tasks in the checklist under their phase; leave incomplete work unchecked. Finish the current phase's implementation work before running one consolidated phase validation pass (lint, typecheck, unit tests, browser tests, build and the applicable manual exit checks). Do not run tests after individual tasks. Fix failures within the phase validation pass, then update the evidence report and exit-gate status. Do not declare a phase complete just because the code compiles: its validation and exit gate must pass. Phase effort ranges are relative planning estimates in developer-days for one experienced engineer; artistic iteration and Chrome compatibility can expand them substantially. They are not delivery commitments.

### Phase 0 — Browser feasibility spike (3–6 developer-days)

**Goal:** Prove Chrome integration with the smallest possible implementation before developing production CG.

- [x] Create a minimal WXT MV3 TypeScript extension and two localhost fixture origins.
- [x] Register toolbar command and link context-menu action; implement permission-aware dynamic injection. Actual shortcut `activeTab` capture and context-menu navigation have been observed in clean Chromium profiles.
- [x] Capture the active viewport and render its transient pixels to a basic Three.js WebGL 2 quad with cancellation and disposal.
- [x] Verify first-frame pixel alignment on stable Chrome for Testing at DPR 1/2 and 100/125/200% zoom; save and inspect synthetic frames. Retail Chrome mouse-toolbar installation remains release QA.
- [x] Prototype explicit outgoing effect, guarded single navigation commit and optional procedural arrival with a separately approved exact origin.
- [x] Capture a synthetic outgoing → cross-origin navigation → separately approved arrival recording; retain the deliberate two-stage navigation model, without claiming seamless continuity.
- [x] Implement capture-rate leases, capture fallback, tab/document invalidation, cancellation, commit markers, worker-restart safety and lifecycle test coverage.
- [x] Run the consolidated automated Phase 0 validation: frozen install, lint, typecheck, 43 unit tests, production build/manifest audit and all 12 native Chromium integration tests pass. Native coverage includes explicit capture/navigation, Escape, sensitive contexts, arrival grant/removal, capture/tab-switch race, redirects, slow/failing destinations and worker termination before commit.
- [x] Complete the functional Phase 0 gate on stable Chrome for Testing: 20 browser tests pass, including capture denial/exhaustion fault injection, zoom/DPR alignment, cross-origin recording and actual WebGL context loss. Broader production lifecycle, retail installation and hardware checks remain assigned to Phases 4/6/7 in the phase report.
- [x] Add local capture/decode/first shader compile/first-frame and elapsed-time diagnostics; record development-machine observations in the phase report without treating them as release benchmarks.
- [x] Audit the production manifest, packaged content-script paths, CSP and local bundles. No physics/WASM dependency is introduced in Phase 0, so WASM feasibility remains deferred.
- [x] Write `docs/adr/0001-navigation-strategy.md` and an evidence-based permission matrix in `docs/permissions.md`.

**Phase status:** Complete for the functional feasibility gate. The stable Chrome for Testing 159.0.8154.59 acceptance run passed 20/20 browser tests, plus lint/typecheck, 43 unit tests and production audit. Broad production QA remains in its later phases; no release-readiness claim. Tests remain batched after each phase's implementation.

**Exit gate:** explicit in-place effect and explicit link action demonstrated on real Chrome, no stuck overlay or duplicate navigation. Arrival may be released only where independently proven. If capture identity cannot be safely resolved or latency exceeds budget, ship procedural/no-capture variant or disable the feature. Do not proceed with an unproven seamless cross-origin design.

### Phase 1 — Workspace foundation (2–4 days)

**Goal:** Establish a clean, testable foundation and reproducible builds.

- [x] Initialize pnpm workspace, WXT extension, Vite React playground, strict TS configs, shared lint/format/test scripts and manual phase-completion CI.
- [x] Pin compatible stable dependencies and Node runtime; include the exact lockfile and verify a fresh offline frozen install. No commit was created because this workspace has no Git repository.
- [x] Set up contracts and package exports, import-boundary lint rules, browser-free engine interfaces.
- [x] Implement versioned settings schemas and migration/recovery, validated message envelopes, error types and seeded RNG.
- [x] Add original synthetic page textures, SVG visual-direction board and an attribution manifest.
- [x] Create basic React/Tailwind v4/shadcn-style popup and Studio shells; mark unimplemented effect previews clearly.
- [x] Establish `AGENTS.md`, architecture diagrams, issue/task/phase templates and benchmark report format.
- [x] Complete consolidated Phase 1 validation and record actual results in `docs/phase-reports/phase-1.md`: format/lint/types, 69 unit tests, production audits, matching clean-build hashes, static texture observation, five headless flows and 23/23 native stable Chrome checks.

**Phase status:** Complete for the workspace foundation gate. The standalone workbench renders its synthetic WebGL texture, and production output is reproducible from a clean frozen install. Retail installation/toolbar, physical GPU and broader production QA remain assigned to the later release gates.

**Exit gate:** clean install, typecheck, unit tests and reproducible production extension build pass; playground renders a sample texture. No remote runtime code.

### Phase 2 — Core VFX renderer (5–10 days)

**Goal:** Build the reusable, deterministic runtime before authoring complex effects.

- [x] Implement Three.js renderer adapter, sRGB color pipeline, viewport/DPR/pixel controls, bounded texture decoding, quad and tracked resource ownership.
- [x] Implement clock, stage context, registry, lifecycle, cancellation, prepare watchdog and a single injected render scheduler.
- [x] Implement original seeded GLSL helpers, SDF masks, distortion, fBm noise and palette functions.
- [x] Add instanced analytic particles and a bounded selective post-process. Implement quality/capability checks and sustained-frame degradation.
- [x] Use an internal deterministic timeline and bounded fixed-step helper; no GSAP dependency or idle RAF.
- [x] Implement optional Web Audio adapter with an original local oscillator fixture and mute default.
- [x] Build playground inspector with pause/replay/scrub, synthetic-only PNG export, quality controls and live metrics.
- [x] Implement and validate context-loss, late-prepare, deterministic seeking, actual audio lifecycle and 100-cycle cleanup coverage in the consolidated phase pass.
- [x] Complete consolidated Phase 2 validation: format/lint/types, 87 unit tests, both production builds/audits, matching clean-install hashes, static/animated observations, 10 headless checks and all 28 native Chrome checks. Record evidence and limits in `docs/phase-reports/phase-2.md`.

**Phase status:** Complete for the reusable runtime gate. The shared sample runs in the extension and playground with aligned initial textures, deterministic seeking, safe cancellation and zero owned resources after cleanup. Conservative Auto-low is supported by development observations; physical hardware certification remains a later gate.

**Exit gate:** sample effect runs in playground and extension context; t=0 texture correct; cancellation safe; resource ownership test passes; measured frame times justify baseline quality tiers.

### Phase 3 — Flagship CG effects (12–25 days)

**Goal:** Deliver three visually distinct effects that meet the art direction and engineering budgets.

- [x] Black Hole: lensing field, spiral disk, depth cues, particles, incoming and in-place variants.
- [x] Dimensional Rift: irregular aperture, refraction, contour particles, tunnel, stage variants.
- [x] Reality Shatter: seeded fracture geometry, UV-correct shards, depth/glints, analytic motion, optional Rapier comparison (deterministic fixed-step neighbor-impulse solver implemented; Rapier WASM deferred per ADR 0003).
- [x] Create original bundled SFX or use properly licensed assets; synchronize cues and control gain.
- [x] Add parameter descriptors, safe ranges, defaults, quality fallback, deterministic snapshots and stage support for each.
- [x] Perform art-direction review at normal browsing speed and slower Studio speed. Improve visible quality, not merely particle counts.
- [x] Profile each effect across resolutions; eliminate shader compilation stalls, excessive overdraw, CPU geometry bursts and leaks.

**Phase status:** Complete for the flagship CG effects gate. All three flagship effects render across `in-place`, `outgoing`, and `arrival` stages in the standalone playground and Chrome extension overlay, pass deterministic seeking and 30-cycle multi-effect leak checks, and satisfy Section 7 visual acceptance criteria. Phase 4 completed the previously pending full isolated-Xvfb native regression run; hardware GPU certification remains a later gate. See the phase reports for evidence and performance limits.

**Exit gate:** each effect satisfies section 7 acceptance criteria, supports cancel/replay, works on low tier, and is demonstrably more than CSS transitions. If an effect cannot meet performance or polish gates, defer it instead of lowering release quality.

### Phase 4 — Production browser integration (5–10 days)

**Goal:** Replace the spike with robust permission-aware navigation and capture infrastructure.

- [x] Implement actual manifest configuration, explicit activation, lightweight injection controller and idempotent context menu management.
- [x] Implement capture coordinator, conservative persisted rate limiter, deadlines, active-tab/document checks and cleanup.
- [x] Implement ordered state transitions, validated/reserved messages, commit-attempt marker, worker restart and stale-session guards.
- [x] Implement optional exact-origin grants and lightweight arrival registration, permission revocation, document receipts, TTL and redirect handling.
- [x] Implement overlay isolation, capture-period cancellation, resize, hidden page, BFCache/history, reduced-motion and Escape handling.
- [x] Add exact-origin exclusion controls and sensitive-flow heuristics. No native anchor interception in baseline.
- [x] Run cross-origin, concurrency, failure, permission, expiry, history and unsupported-page fixtures in actual native Chrome, including mouse/keyboard menus and the actual action popup.
- [x] Update support matrix and UX copy for explicit actions, user-assigned popup shortcuts, focused top-document links, expiry, exclusions and arrival limits; final native evidence belongs to the phase report.
- [x] Complete consolidated Phase 4 validation: format/lint/types, 104 unit tests, production builds/audits, clean frozen-install matching hashes, benchmarks, 17 headless checks and all 67 native Chrome checks. Record actual results and limits in `docs/phase-reports/phase-4.md`.

**Phase status:** Complete for the production browser integration gate. The native suite passed without skips or flaky results: guarded capture, one navigation attempt, no stuck overlay, no pixel persistence, exact-origin arrival, actual BFCache restoration and unchanged ordinary browsing are verified in the fixture matrix. Subsequent phase status is recorded below. Hardware, representative public-site and retail installation QA remain later release gates.

**Exit gate:** no duplicate navigation, no stuck overlay, no capture persistence, normal browsing unaffected outside explicit action and approved arrival. All capture and navigation failure paths verified in real browser. If source capture race cannot be handled sufficiently, disable affected mode.

### Phase 5 — Studio and customization (5–9 days)

**Goal:** Make the engine accessible and attractive without making the UI itself a heavy runtime dependency.

- [x] Build polished full-page Studio: gallery, preview, controls, action map, quality panel and permissions page.
- [x] Implement per-effect parameter UI driven by schemas; preview and reset defaults.
- [x] Implement global settings, site rules, preset management, schema migration and strict JSON import/export.
- [x] Build onboarding, toolbar popup and keyboard-accessible interactions; permission prompts only after explicit selection.
- [x] Add sound opt-in, reduced-motion, skip and disable controls.
- [x] Ensure no preview rendering outside visible Studio; use static gallery thumbnails, lazy load previews.
- [x] Test accessibility, settings persistence, corrupted storage, permissions denial and imported data bounds.
- [x] Complete consolidated Phase 5 validation: format/lint/types, 105 unit tests, reproducible production builds/audits, benchmarks, 20 headless E2E checks, and non-headless Studio/UI Chrome checks (`studio.spec.ts` + `foundation.spec.ts`). Record actual results and native WM limits in `docs/phase-reports/phase-5.md`.

**Phase status:** Complete for the Phase 5 Studio and customization exit gate. Studio gallery, lazy WebGL live preview (`16:9` / `4:3` / `21:9`, `720p` / `1080p`, stage/scrubber, hidden-tab disposal, reduced-motion preview, local audio opt-in), schema-driven parameters (`effectParameterDescriptors`), starter & custom presets, `v1/v2 -> v3` migration, strict 64 KiB JSON import preview/validation, explicit-permission site controls, onboarding, and upgraded toolbar popup are complete and verified. Phase 6A subsequently completed the full native Chrome shortcut/menu/permission regression suite on isolated Xvfb and repaired popup Play focus. Physical desktop/hardware certification and Chrome Web Store packaging remain later gates.

**Exit gate:** a new user can preview effects, enable the extension on an approved page, customize an effect, export/import a preset and disable the extension without reading documentation. No account or server.

### Phase 6 — Performance, privacy and QA hardening (5–10 days)

**Goal:** Confirm real-world stability and establish measurable quality.

#### Phase 6A — Engineering optimization

User-scoped engineering work only; this subphase does not complete Phase 6 hardware/privacy/release gates. Current details and actual results belong in [PROGRESS.md](PROGRESS.md) and the Phase 6A report.

- [x] Review existing effects, Studio/browser behavior and Section 7/9 acceptance criteria; preserve a pre-change engine baseline.
- [x] Remove redundant resize/target allocation and repeated statistics/physics scratch work without changing the architecture or visual specification.
- [x] Prepare shader variants before playback, preserve cancellation during async prepare, enforce existing tier/caller memory ceilings and include attachment accounting.
- [x] Measure requested render surfaces rather than gallery-constrained canvases; add a controlled before/after synthetic engineering harness.
- [x] Run consolidated checks, deterministic image comparisons and repeated cleanup checks; document actual baseline/candidate results and update `docs/PROGRESS.md`.

**Phase 6A acceptance:** no completed feature/architecture regression; deterministic source restoration and representative pixel comparisons pass; removal of redundant steady-playback preparation/allocation is observed; all owned resources release; dimensions and budgets are reported accurately. Record unmet timing targets without claiming physical-device certification.

**Phase 6A status:** Complete for engineering optimization. Lint/types, 109 unit tests, production audits/reproducible builds, 23 headless tests, 73/73 native Chrome tests, 18 byte-identical comparison frames and 100 Shatter cleanup cycles passed. The [Phase 6A report](phase-reports/phase-6a.md) records initial failures, the popup repair, mixed CPU/frame timings, readiness tradeoffs and memory ceilings. Full Phase 6 timing/privacy/release gates below remain unchecked.

#### Phase 6B — Visual refinement

User-scoped visual refinement subphase only; this subphase does not complete Phase 6 hardware/privacy/release gates. Current details and actual results belong in [PROGRESS.md](PROGRESS.md) and the [Phase 6B report](phase-reports/phase-6b.md).

- [x] Inspect rendered snapshots (`black-hole`, `dimensional-rift`, `reality-shatter`) against Section 7 acceptance criteria while preserving Phase 6A preparation, resource ceilings and deterministic seeking.
- [x] Refine Black Hole disk contrast/occlusion on light pages, Dimensional Rift seamless polar tunnel & spark alignment, and Reality Shatter crystalline bevels, backdrop void & stage pacing.
- [x] Pass consolidated lint/types/unit/build/reproducible/benchmark/headless checks (23/23) and the full native Chrome Xvfb suite (73/73 after 1 initial redirect timeout diagnostic); update `docs/PROGRESS.md`.

**Phase 6B acceptance:** visual polish fixes verified against actual rendered PNGs, deterministic `t=0`/`t=1` invariants and zero resource leaks preserved, no browser/Studio regressions, and no unmet hardware/release claim.

**Phase 6B status:** Complete for visual refinement. See [Phase 6B report](phase-reports/phase-6b.md) and [PROGRESS.md](PROGRESS.md). Full Phase 6 hardware/privacy/release gates below remain unchecked.

#### Remaining Phase 6 gates

- [x] Run 100-cycle multi-effect review, first-use vs warm matrix, and `64 MiB` max-overlay transparent quality step-down (`fitQualityToBudget`) in isolated Chromium (`scripts/benchmark-hardening.mjs`).
- [ ] Run the hardware benchmark matrix on physical named reference devices (integrated GPU, desktop GPU, high-DPI display) to certify physical 60/30 FPS targets (`i7-12700F` container lacks physical GPU / `/dev/dri`).
- [x] Enforce live-overlay quality/bloom ceiling guards (`ThreeStage` + `fitQualityToBudget`) under the `64 MiB` ceiling.
- [ ] Validate/tune capture/prepare timing thresholds on physical reference hardware.
- [x] Verify no idle loops, no retained page pixels, no unwanted network requests, no broad permission at install (`tests/e2e/qa-hardening.spec.ts`).
- [x] Fuzz message and preset schemas, simulate stale worker state and rapid tab switching, validate cleanup (`tests/unit/fuzz-schemas.test.ts` + `qa-hardening.spec.ts`).
- [x] Audit built ZIP, permissions, CSP, web-accessible resources, dependencies and third-party asset rights (`scripts/audit-zip.mjs`, `pnpm package:extension`).
- [x] Document unsupported cases explicitly in [phase-6-qa-privacy-a11y.md](phase-reports/phase-6-qa-privacy-a11y.md).
- [ ] Run manual Chrome smoke tests on representative public sites in a clean desktop profile (blocked in offline container without public internet / retail desktop UI).
- [x] Create accessibility and privacy review report ([phase-6-qa-privacy-a11y.md](phase-reports/phase-6-qa-privacy-a11y.md)) and publishable privacy policy ([PRIVACY_POLICY.md](PRIVACY_POLICY.md)).

**Phase 6 status:** Automated QA, schema fuzzing, `64 MiB` max-overlay tier step-down, 100-cycle ceiling verification, built-ZIP/license/asset audits, zero-network/idle/pixel-retention verification, accessibility review, and privacy policy are complete (see [Phase 6 report](phase-reports/phase-6.md) and [PROGRESS.md](PROGRESS.md)). Physical reference-device GPU benchmarks and live retail Chrome public-site smoke checks remain unchecked and cannot pass inside a GPU-less offline container.

**Exit gate:** all mandatory acceptance tests pass; documented performance targets met on specified reference hardware or quality tier adjusted transparently; no critical privacy/security/compatibility defect. Explicitly record any failed target and defer its feature rather than masking the result.

### Phase 7 — Public beta and release (3–6 days of implementation/packaging, excluding external review)

User requested local Phase 7 preparation on 10 December 2026 while physical/manual Phase 6 checks remain pending. This authorizes a local candidate and release materials, not publication or bypassing those checks. The user will handle GitHub pushes. See [Phase 7 report](phase-reports/phase-7.md) and [release checklist](release/RELEASE_CHECKLIST.md).

- [x] Record preliminary name collisions and the owner's decision to keep PortalFX provisional; select MIT.
- [ ] Finalize product name after trademark/store availability and publisher review.
- [x] Implement original SVG/PNG extension icons and truthful product copy; prepare actual-media capture tooling.
- [x] Generate and inspect five actual Studio screenshots, two promotional images and the unretimed native synthetic demo.
- [x] Prepare installation/update steps, permission guide, known limitations, changelog, LICENSE and notices.
- [x] Implement canonical production ZIP packaging and archive reproducibility/audit coverage.
- [x] Validate production ZIP, fresh-profile installation, real-package upgrade/migration and Chrome disable/uninstall behavior in the consolidated phase-end pass (116 unit / 28 headless / 79 native Chrome checks passed).
- [x] Prepare local store privacy/permission worksheet and bundled/publishable static privacy policy. Explain that images are transient and local.
- [x] Prepare an owner-operated, manual-only policy-hosting workflow and GitHub push handoff.
- [ ] Publish and verify the policy URL, record publisher/support identity and review live dashboard disclosures.
- [ ] Release a small beta, collect voluntary feedback without background telemetry; triage bugs and adjust defaults.
- [ ] Submit to Chrome Web Store when ready; review outcome and timing are external dependencies, not guaranteed.

**Phase 7 status:** Local `0.1.0-beta.1` candidate prepared and verified: MIT, provisional naming, original icons/media, reproducible audited ZIP, 116 unit / 28 headless / 79 native tests, installation/persistent-profile upgrade/disable/uninstall coverage and release documentation complete. GitHub push/hosting, physical/manual Phase 6 sign-off, final publisher/name decisions, beta distribution and store review remain pending; Phase 7 itself is not marked complete. See [PROGRESS.md](PROGRESS.md) and [Phase 7 report](phase-reports/phase-7.md).

**Exit gate:** beta artifact verified, release checklist signed off, no unlicensed assets or misleading claims, known issues documented. Public availability depends on store approval.

### Phase 8A — Experimental left-click transitions (user-requested local scope)

Requested on 10 December 2026 before public release. This bounded expansion adds a default-off left-click switch and exact-origin approvals. It does not waive Phase 6 manual gates or mark Phase 7/8 released. Automatic clicks cannot grant `activeTab`; this mode is **procedural and screenshot-free**, using existing optional host permissions only for individually approved source origins. No broad install-time access is added.

Only trusted, unmodified primary clicks on ordinary same-tab HTTP(S) anchors qualify. Page-handled events, SPA/router links, same-document fragments, downloads, special referrer/target semantics, forms, shadow/frame ambiguity and sensitive contexts retain native behavior. A source-document owner bounds the delay to 700 ms, performs a single GET navigation, and rejects late worker commits. Escape, document changes and loss of focus cancel pending work. This cannot certify arbitrary site JavaScript semantics: keep experimental pending retail-site review.

- [x] Add versioned default-off preferences, strict messages and independent origin approvals.
- [x] Reuse the guarded GPU coordinator without capturing pixels; bind work to the clicked document.
- [x] Add bounded, single-owner left-click handling, cancellation and fail-open navigation.
- [x] Add popup/Studio enable, disable and site approval controls; preserve explicit and arrival behavior.
- [x] Update support/privacy documentation and cover permission, navigation and lifecycle edges.
- [x] Complete phase-end lint, types, units, built-output audits and browser validation; record actual evidence.
- [ ] Complete manual retail-site compatibility review before treating automatic interception as production-ready.

**Phase 8A status:** Local experimental implementation and automated validation passed: 119 units, 28 headless checks and 112 native Chrome checks (33 left-click cases), reproducible audited `0.1.1-beta.1` ZIP, existing renderer/resource gates preserved. Production retail-site compatibility and the existing physical/release gates remain open; full Phase 8 is not marked complete. See [Phase 8A report](phase-reports/phase-8a.md) and [PROGRESS.md](PROGRESS.md).

### Phase 8B — Route reliability follow-up

Local 1.1.0 maintenance (11 December 2026). Fix notification ordering for the existing opt-in URL-path reveals, including in-app Back buttons. Browser and document signals for one committed path should share a transition. Keep native history navigation, current permissions and pathname-only scope. This work does not expand the Phase 8A production gate.

- [x] Coalesce duplicate browser and document route notifications without cancelling a valid destination reveal.
- [x] Validate on a built extension with a late URL update, in-app Back/Forward and a genuinely superseding navigation.

**Phase 8B status:** Local route reliability checks passed. The final native rerun passed all six targeted cases, including repeated Back/Forward and the rapid shortcut regression. See [Phase 8B](phase-reports/phase-8b.md). The Phase 8 production compatibility gate remains open.

### Phase 8C — Back navigation follow-up

Add coverage for Chrome's Back command and in-app traversal between history entries with the same pathname. Treat committed Back/Forward changes to the query as navigation in the existing opt-in mode. Regular query edits and hash-only changes still skip effects. Prepare a reveal after the destination has been restored and keep the browser's native history operation.

- [x] Detect committed history traversals, handle destination readiness and deduplicate browser signals.
- [x] Verify the built extension with native Chrome Back, Forward, in-app Back, and full-document history restoration.

**Phase 8C status:** Local maintenance validation passed with 121 unit cases, 28 headless cases and 12 focused native cases. Public-site compatibility remains open. See [Phase 8C](phase-reports/phase-8c.md).

### Phase 8 — Post-release expansions (independently scoped)

- [ ] Investigate optional automatic outgoing mode only if Phase 0/4 evidence supports it, privacy review is passed and user feedback justifies access. Ship behind explicit opt-in or keep experimental.
- [ ] Add four additional cinematic effects, one at a time with section 7.4 gates.
- [ ] Explore declarative effect graphs made of bundled nodes (bounded graph depth, node counts and parameter ranges). No external code/shader evaluation. Import/export local preset packs; no server required.
- [ ] Evaluate WebGPU/TSL as a separate renderer backend using benchmarked benefits; do not rewrite working GLSL effects without justification.
- [ ] Evaluate standalone open-source engine release, API stabilization, examples, versioning and license compatibility.
- [ ] Consider other Chromium browsers after independent API and store policy validation.

**Indicative scope:** Phases 0–7 total roughly 40–80 engineering days using the ranges above (arithmetic sum 40–80), excluding Chrome Web Store review, substantial artistic rework and optional extensions. The largest uncertainties are browser handoff fidelity and CG polish. Treat the phase-zero evidence as the basis for revising this estimate, not a promise of a fixed delivery date.

## 13. Prioritized backlog and release definition

| Priority | Deliverable                                                                 | Dependency                                          |
| -------- | --------------------------------------------------------------------------- | --------------------------------------------------- |
| P0       | Explicit screenshot-based in-place effect and link action                   | Phase 0 feasibility                                 |
| P0       | Safe permission model, capture rate limit, fail-open navigation and cleanup | Phase 0/4                                           |
| P0       | Engine, quality policy and resource lifecycle                               | Phase 2                                             |
| P0       | Three flagship effects and local Studio                                     | Phase 3/5                                           |
| P0       | Accessibility controls, tests, privacy policy and store-ready build         | Phase 5/6/7                                         |
| P1       | Procedural arrival on approved origins                                      | Permission/identity validation                      |
| P1       | Optional sound cues and local preset sharing                                | Bundled rights and audio policy                     |
| P2       | Automatic outgoing effects                                                  | Independent feasibility, privacy and semantics gate |
| P2       | Additional effects and declarative editor                                   | Stable engine and product feedback                  |
| P3       | WebGPU backend and standalone SDK                                           | Measured need, API/license review                   |

A release is acceptable only if a user can install it in a clean Chrome profile, preview three visually polished effects in Studio, explicitly play a texture-based effect on a supported page, use the validated link action, customize/disable effects, and browse normally whenever an effect cannot run. All private page imagery must remain transient and local. Approved arrival effects are optional, not a reason to hold the entire product hostage if Chrome behavior prevents a good experience. No blanket claim of effects on every website or native browser action.

## 14. Main project risks and mitigation

| Risk                                                 | Severity | Mitigation / decision                                                                                |
| ---------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| Visible discontinuity during cross-origin navigation | High     | Two-stage outgoing/arrival; no promise of continuous canvas; use Phase 0 evidence                    |
| Automatic link interception breaks app semantics     | High     | Explicit link action + arrival-only baseline; optional automation remains gated                      |
| Wrong-tab screenshot during switch                   | High     | Strict identity, activation cancellation, discard on ambiguity; no automatic broad capture initially |
| Excessive capture/compile delay                      | High     | Hard watchdogs, one capture, fallback, quality caps, measure first use                               |
| Generic-looking VFX                                  | High     | Original art direction, three effect focus, review real footage at actual browsing speed             |
| GPU battery or memory overhead                       | High     | No idle rendering, adaptive quality, bounded resources, disposal/leak tests                          |
| Web Store rejects permission or remote code model    | High     | Least privilege, local bundle, policy review, honest disclosures; no approval guarantee              |
| WASM fails in content context                        | Medium   | Bundled CSP validation; analytic shatter as default                                                  |
| Host page clashes with overlay                       | Medium   | Isolated styles, minimal DOM, no layout mutation, skip top-layer/fullscreen conflicts                |
| Third-party shader/audio license conflict            | Medium   | Original work or documented compatible license, dependency audit                                     |
| Motion discomfort or novelty fatigue                 | Medium   | Reduced motion, short defaults, per-site toggle, sound off, explicit mode                            |

## 15. Instructions for Codex / coding agents

Place this file in the repository as `docs/IMPLEMENTATION_PLAN.md`. Create `AGENTS.md` with the following working agreement. The plan is a specification, not an instruction to claim all phases completed at once.

```text
You are implementing PortalFX, a Chrome MV3 extension and reusable local CG engine.

Read docs/IMPLEMENTATION_PLAN.md before making architectural decisions.
Begin with Phase 0 only. Prove the browser mechanics on real Chrome before
implementing the full engine or production effects. Treat browser permission,
privacy, navigation correctness and fallback requirements as non-negotiable.

Rules:
- Use WXT, strict TypeScript, vanilla Three.js WebGL2/GLSL, React + Tailwind v4
  + shadcn/ui for UI. Adopt other planned packages only where justified.
- Do not add backend services, AI APIs, CDN/runtime code, broad install-time host
  access, debugging privileges, header rewriting or persistent screenshot storage.
- Do not implement ordinary link interception or universal browser transitions
  as if the platform guarantees them. Follow the explicit/arrival support matrix.
- Keep rendering independent from React and Chrome APIs. Use clear interfaces,
  deterministic time, seeded effects and tracked resource ownership.
- Prioritize actual cinematic GPU effects, not CSS-only approximations as final
  implementations. Validate artwork, frame timings and actual captured textures.
- Do not overengineer: no unnecessary dependencies, premature WebGPU migration,
  generic effect editor or marketplace before the MVP.
- Keep changes within the current phase. Before expanding scope, document why.
- Write tests for every browser lifecycle and permission edge case. Never report
  mocked results as real Chrome validation; clearly separate manual tests pending.
- Validate built extension output, not only development/HMR behavior.
- Run lint, typecheck, unit tests, browser tests and build together only after
  the current phase's implementation work is complete, never after each task.
  Fix failures within that phase's final validation pass and report exact
  commands and actual outcomes.
- Never fabricate benchmark results, screenshots, completed tasks or store approval.
- Record known blockers, decisions and failed targets in docs/phase-reports/.

For each phase, create or update a checklist and provide:
1. Implemented features and files changed.
2. Architecture decisions and deviations from the plan.
3. Test commands and actual results, including manual validation still needed.
4. Performance evidence and measured constraints where applicable.
5. Outstanding risks, phase exit-gate status and recommended next step.

Mark completed tasks under their phase in docs/IMPLEMENTATION_PLAN.md. Keep
incomplete work unchecked. Run validation after the phase implementation is
complete and mark the phase done only once validation and its exit gate pass.

Do not mark a phase done unless its exit gate is satisfied. If real browser
validation is unavailable, state that and provide exact reproducible steps for
manual verification. Do not bypass safety constraints to achieve a visual effect.
```

### 15.1 Suggested engineering workflow

1. Open the Phase 0 tasks and identify required APIs and permissions from official docs.
2. Implement the current phase's tasks and fixtures, marking completed work in the phased checklist. Write the needed tests alongside the implementation, but do not run checks per task.
3. Once phase implementation is complete, run the consolidated lint, typecheck, unit/browser tests, production build, performance checks and applicable manual validation. Fix failures within this phase validation pass; record actual outcomes and update ADRs.
4. Check the phase exit gate before starting the next phase. If the spike contradicts the plan, narrow supported modes before production code. Use focused changes and avoid unrelated refactors.
5. For each effect: reference board → shader/geometry prototype → synthetic playground → real-page integration; batch performance checks, visual review and release-gate validation at the end of its implementation phase.
6. Keep benchmark assets synthetic and publish only user-approved demonstration pages; never include raw browsing snapshots in repository artifacts.

### 15.2 Initial command convention

Define these root commands in Phase 1 (these are intended scripts, not existing executable commands):

```bash
pnpm install --frozen-lockfile
pnpm dev:extension
pnpm dev:playground
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm test:visual
pnpm build
pnpm benchmark
pnpm package:extension
```

The first dependency initialization is allowed to create the lockfile; subsequent CI/reproducible installs use `--frozen-lockfile`. Document exact unpacked build path produced by WXT (commonly `.output/chrome-mv3` under extension app). Use Chrome `chrome://extensions` → Developer mode → Load unpacked for development validation. Use an isolated test profile.

## 16. Official references and implementation research

Reviewed for the architectural constraints on 9 December 2026. Verify compatibility, licensing and current policy again before pinning dependencies or submitting the extension.

- [Chrome tabs API — captureVisibleTab and documented capture limit](https://developer.chrome.com/docs/extensions/reference/api/tabs)
- [Chrome activeTab permission](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)
- [Chrome scripting API — dynamic registration and injection](https://developer.chrome.com/docs/extensions/reference/api/scripting)
- [Chrome webNavigation — navigation events and document identity](https://developer.chrome.com/docs/extensions/reference/api/webNavigation)
- [Chrome offscreen API — hidden document, not visible compositing](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- [Chrome MV3 extension CSP](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy)
- [Chrome extension security guidance](https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure)
- [Chrome Web Store program policies](https://developer.chrome.com/docs/webstore/program-policies/policies)
- [Chrome Web Store review process](https://developer.chrome.com/docs/webstore/review-process/)
- [WXT manifest configuration](https://wxt.dev/guide/essentials/config/manifest)
- [WXT content scripts and isolated UI helpers](https://wxt.dev/guide/essentials/content-scripts)
- [Three.js ShaderMaterial](https://threejs.org/docs/pages/ShaderMaterial)
- [Three.js EffectComposer](https://threejs.org/docs/pages/EffectComposer)
- [Three.js GPUComputationRenderer](https://threejs.org/docs/pages/GPUComputationRenderer.html)
- [Rapier physics](https://rapier.rs/), [GSAP](https://gsap.com/), [Playwright](https://playwright.dev/), [Spector.js](https://spector.babylonjs.com/) — tool candidates; validate exact versions and license terms at implementation.
- [SlingTab](https://github.com/AtlasAnatomy/SlingTab) — related concept previously discussed, not evidence that every PortalFX navigation mode is feasible; do not assume feature parity or copy code without license review.

---

**Final recommendation:** Build PortalFX as a local cinematic CG engine first, with Chrome as its initial delivery platform. Protect the product's identity by prioritizing real visual quality and explicit, reliable interactions. Phase 0 is the decisive milestone: validate the browser's constraints before investing in expensive CG development. This document is a plan, not proof of implemented behavior, benchmark performance, market novelty or store acceptance.
