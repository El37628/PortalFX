You are implementing PortalFX, a Chrome MV3 extension and reusable local CG engine.

Read docs/IMPLEMENTATION_PLAN.md before making architectural decisions.
Phase 0's functional browser gate, Phase 1's workspace foundation gate,
Phase 2's reusable runtime gate, Phase 3's flagship CG effects gate,
Phase 4's production browser integration gate and
Phase 5's Studio and customization gate passed;
see docs/phase-reports/phase-0.md, docs/phase-reports/phase-1.md,
docs/phase-reports/phase-2.md, docs/phase-reports/phase-3.md,
docs/phase-reports/phase-4.md and docs/phase-reports/phase-5.md.
Phase 6A's engineering optimization gate, Phase 6B's visual refinement gate,
and automated Phase 6 QA/fuzzing/privacy/built-ZIP/64 MiB overlay hardening passed;
see docs/PROGRESS.md, docs/phase-reports/phase-6a.md, docs/phase-reports/phase-6b.md,
docs/phase-reports/phase-6.md, docs/phase-reports/phase-6-qa-privacy-a11y.md,
and docs/PRIVACY_POLICY.md.
Phase 7's local 0.1.0-beta.1 candidate is prepared and verified; see
docs/phase-reports/phase-7.md and docs/release/RELEASE_CHECKLIST.md.
This is not a public release. The owner will handle any GitHub push.
Remaining manual/physical Phase 6 gates before Phase 7 release are physical
reference-hardware GPU benchmarks and manual retail Chrome smoke tests on
representative public sites. Do not claim hardware FPS certification or public-site
sign-off from container/SwiftShader runs alone.
Implement and validate each phase before proceeding to the next. Treat browser permission,
privacy, navigation correctness and fallback requirements as non-negotiable.

Rules:

- Use WXT, strict TypeScript, vanilla Three.js WebGL2/GLSL, and React with Tailwind v4
  and shadcn/ui for UI. Adopt other planned packages only where justified.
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
  the current phase's implementation work is complete. Do not run checks after
  individual tasks. Fix failures within that phase's final validation pass and
  report exact commands and actual outcomes.
- Never fabricate benchmark results, screenshots, completed tasks or store approval.
- Record known blockers, decisions and failed targets in docs/phase-reports/.

For each phase, create or update a checklist and provide:

1. Implemented features and files changed.
2. Architecture decisions and deviations from the plan.
3. Test commands and actual results, including manual validation still needed.
4. Performance evidence and measured constraints where applicable.
5. Outstanding risks, phase exit-gate status and recommended next step.

Mark completed implementation tasks in docs/IMPLEMENTATION_PLAN.md under their
phase as work is finished. Keep partially completed tasks unchecked or split
them into completed and pending items. Phase-level validation happens after
implementation, not after each task; mark the phase itself complete only after
that validation and its exit gate pass.

Do not mark a phase done unless its exit gate is satisfied. If real browser
validation is unavailable, state that and provide exact reproducible steps for
manual verification. Do not bypass safety constraints to achieve a visual effect.
