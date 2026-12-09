# ADR 0002: A shared, manually driven VFX runtime

Date: 9 December 2026. Scope: Phase 2 implementation; validation results are recorded in the phase report.

The core owns a single injected frame scheduler per playback, the monotonic clock, timeline seeking, prepare deadline, lifecycle, registry and resource scope. Renderer/effect code has no independent ticker. Pause cancels its scheduled frame; seek updates analytic state at an absolute time with zero simulation delta. Completion, cancellation, error and context loss settle playback exactly once and dispose all owned resources. Resource acquisition after cancellation disposes immediately, so asynchronous decoding cannot mount stale output.

Core/contracts remain free of React, Three.js and Chrome imports. The renderer adapter owns WebGL 2, sRGB texture decoding/output, viewport/pixel budgets, fullscreen geometry, the original GLSL helpers and the instanced particle primitive. Audio is a small optional Web Audio adapter, unlocked only in an explicit playground Play/Replay gesture, muted by default and closed on cleanup. Browser overlay eligibility/navigation remain in the extension app; no Chrome APIs enter the reusable runtime.

Use a bundled `texture-probe` study to exercise the engine, separately from the three flagship IDs. It has strict bounded strength/particle/post-process parameters and cannot be imported as a release preset. Both the extension and standalone playground run this same definition. The source is a temporary explicit capture only in the extension, and original synthetic Canvas 2D art only in the playground. Frame export exists only in the synthetic playground path.

Particles use seeded instanced quads and absolute-time ballistic motion. Scrubbing does not reverse a physics world or replay an unbounded simulation. A bounded fixed-step utility is available for later stateful solvers. No Rapier/WASM is justified for this sample. The internal timeline is sufficient; GSAP is not introduced, so there is no redistribution/license dependency or global GSAP ticker to manage.

Small primitives live in `renderer` and pure math in `core` instead of creating empty shader/particle/physics packages. This follows the plan's permission to collapse small modules while maintaining logical boundaries. The sample is an engineering study, not a premature Black Hole/Rift/Shatter implementation.

Optional selective bloom uses one explicitly tracked render target and one output pass, with alpha preserved. A custom bounded pass was chosen instead of adding EffectComposer's two swap buffers and additional pass resources to this small sample. All dimensions and allocations are capped, and the pass is skipped on low quality and at the initial unmodified source frame. No floating-point target or GPU simulation is required. Shader code is original and bundled; preset data never becomes GLSL or executable code.

Quality profiles cap pixel count, DPR, source texture dimensions, particles and estimated owned memory. Auto starts at low until broader hardware evidence supports a higher default. Higher tiers require suitable WebGL 2 capabilities and are explicit choices. Sustained slow frame intervals can only lower the active tier; they never oscillate upward during playback. Reported resource bytes are conservative estimates, not GPU driver memory readback. Capability checks do not inspect GPU identity for policy selection.

The visible playground may hold a paused preview context, but has no paused RAF. Hiding it disposes that preview; returning creates a fresh paused preview. Ending a playback releases its renderer and shows the underlying synthetic 2D fixture. Content pages retain no idle engine context or animation loop.
