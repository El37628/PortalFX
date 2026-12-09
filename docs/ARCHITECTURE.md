# Workspace architecture

```mermaid
flowchart LR
  C[contracts: schemas and data] --> K[core: deterministic playback and ownership]
  K --> R[renderer: WebGL 2, shaders and analytic particles]
  K --> A[audio: optional local Web Audio]
  K --> X[effects: bundled flagship definitions]
  R --> X
  F[fixtures: original sample texture] --> E[WXT extension]
  C --> U[UI components and tokens]
  R --> E
  X --> E
  U --> E
  C --> E
  F --> P[Vite standalone playground]
  U --> P
  K --> P
  R --> P
  X --> P
  A --> P
```

Arrows show dependency flow from lower-level code to its consumer. Actual imports point toward lower levels. Core and contracts import no React, Three, WXT, Chrome or DOM APIs; ESLint enforces this. Other shared packages cannot import apps/tests or browser integration. The extension never imports the playground.

The worker validates messages, reads/migrates preferences, serializes mutations, and owns capture/navigation. Popup and Studio receive only validated status/settings data. Pixel payloads go directly from worker to the explicitly targeted content document, then are discarded. UI state uses Zustand; it is not an animation clock. The separate shortcut continues to invoke `activeTab` even though the toolbar now opens a popup.

The core owns one injected frame scheduler, a monotonic clock, absolute-time seeking, the effect registry, prepare deadline and tracked resource scope. Pause cancels the frame loop; terminal states settle once and dispose all owned resources, including late asynchronous acquisitions. The renderer owns WebGL 2, bounded source decoding, sRGB output, viewport/DPR caps, seeded instanced particles and an optional single-target post-process. Analytic motion and shader uniforms use absolute time so scrubbing is deterministic. Auto quality starts low; sustained slow frames can reduce the active tier. Small shader/particle primitives live in the renderer and pure physics/time helpers in core rather than empty standalone packages.

The playground runs the shared bundled registry: the three flagship effects in `packages/effects` plus the separate engineering probe. It uses only the original 2D fixture as its source. React controls the inspector without owning the animation clock. A visible paused preview retains its context with no RAF; hiding, cancellation and completion dispose it. Returning creates a fresh paused preview. PNG export renders a selected synthetic frame; browser captures have no export path. Optional local audio is muted by default, unlocked only by Play/Replay and closed on cleanup. The playground has no Chrome API dependency or page capture. Studio's source preview remains a static synthetic 2D canvas; polished live Studio controls belong to Phase 5.

Settings schema 2 migrates the three-field Phase 0 schema 1 without losing enabled state or arrival origins. Invalid/future data recovers with playback disabled; it is not silently overwritten until a user mutation. The worker serializes preference writes and policy reads. Protocol 1 now reserves a session before capture and requires a matching session/deadline for playback; a stale unreserved request cannot mount. Patch/preset schemas and per-effect parameters are strict, with no executable imports or evaluation.

The extension retains browser lifecycle ownership: page eligibility, transient capture identity, navigation, overlay mounting, Escape/visibility/context-loss cleanup and hard watchdogs. `controller.js` protects the document while capture is pending; `overlay.js` registers heavy rendering only after identity checks. The worker validates the reservation again before sending pixels, and persists a commit-attempt marker before requesting navigation once. Arrival has a lightweight document-start loader, per-document receipts and short matching handoff tickets, with no screenshot. No Chrome API enters core/renderer/effects. See [ADR 0004](adr/0004-production-browser-sessions.md) for browser ownership, [ADR 0002](adr/0002-deterministic-runtime.md) for runtime ownership and [ADR 0003](adr/0003-flagship-effects.md) for effect choices.
