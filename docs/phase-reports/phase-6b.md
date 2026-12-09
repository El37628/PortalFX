# Phase 6B — Visual refinement

Date: 9 December 2026. Status: **visual refinement subphase complete; scoped exit gate passed**. Full Phase 6 hardware, privacy, security, and release gates remain incomplete.

## 1. Visual diagnosis & implemented refinements

Inspection of rendered Phase 6A PNGs (`docs/phase-reports/artifacts/phase-6a/*`) against Section 7 visual criteria identified three targeted areas for visual refinement, implemented with zero architectural or dependency changes:

- **Black Hole (`packages/effects/src/black-hole/{shaders,index}.ts`):**
  - Replaced unattenuated additive plasma blending over light backgrounds with smooth gravitational shadow extinction (`lensingDim`, `diskOcclusion`) and soft highlight rolloff (`rawPlasma / (1 + rawPlasma * 0.42)`), removing white blowout while preserving bright Doppler asymmetry, warm dust lanes, blue-white photon rim highlights, and legible radial streaks.
  - Refined `arrival` (`stage == 1`) perimeter rim thickness and streak rotation coordinates, and tuned peak `postGain` from `0.55` to `0.42`.
- **Dimensional Rift (`packages/effects/src/dimensional-rift/{shaders,index}.ts`):**
  - Eliminated the horizontal `atan(tp.y, tp.x)` branch-cut seam in `sampleTunnel` by sampling 2D polar direction vectors (`fxRot(...) * radialDir`) cleanly around 360°, while adding depth ring parallax inside the corridor.
  - Added a dark ionization corona under the glowing rim with soft highlight rolloff (`postGain` tuned `0.55` -> `0.38`) so rim detail and palette saturation hold cleanly on light-mode pages.
  - Tightened contour spark offsets (`0.04..0.18 * roughness`) and matched `arrival` contour expansion scale (`0.32 + 1.55 * openRatio^0.85`) so sparks track the active fiery tear boundary.
- **Reality Shatter (`packages/effects/src/reality-shatter/{shaders,physics}.ts`):**
  - Adjusted `in-place` (`sin^1.45`, peak `0.18 * durSec` capped at `0.23s`) and `outgoing`/`arrival` dispersion timescales so early crack/separation phases (`t = 0.25..0.55`) retain cohesive tumbling fragments across the frame before clearing.
  - Replaced flat light-mint extruded bevels with smoked emerald crystal (`vec3(0.032, 0.075, 0.09)` + Fresnel/anisotropic glints), darkened back-face reflections, and deepened `shatterBackdropFragment` into an atmospheric dark spatial void.
- **Artifact phase routing (`scripts/evidence.mjs`, `tests/e2e/support/evidence.ts`):**
  - Extended `PORTALFX_EVIDENCE_PHASE` regex validation (`/^phase-(?:[0-8]|6[ab])$/`) so `phase-6b` writes cleanly to `docs/phase-reports/artifacts/phase-6b/`.

## 2. Preserved architecture & invariants

- Retained Three.js WebGL2/GLSL, browser-free `@portalfx/effects` and `@portalfx/core`, deterministic seeding/seeking (`t=0` and `in-place` `t=1` byte-identical restoration), Phase 6A shader preparation before playback, existing `ResourceScope` ceilings, and all Chrome MV3 safety/permission/UI boundaries.

## 3. Verification commands & actual results

- **Consolidated automated validation (`PORTALFX_EVIDENCE_PHASE=phase-6b pnpm format --log-level warn && PORTALFX_EVIDENCE_PHASE=phase-6b pnpm validate:phase`):**
  - `format:check`, `lint`, `typecheck`: passed (`0` errors).
  - `pnpm test`: `9` test files, `109` unit tests passed (`469 ms`).
  - `pnpm build`: unpacked extension `2,012,025` bytes (`chunks/options-*.js` `49,173` B, `chunks/popup-*.js` `4,926` B, lazy `chunks/studio-preview-*.js` `595,760` B, `overlay.js` `702,614` B, `background.js` `119,524` B); manifest audit and `@portalfx/playground` audit passed.
  - `pnpm verify:reproducible`: passed (fresh offline frozen install matched output SHA-256 hashes).
  - `pnpm benchmark`, `pnpm benchmark:runtime`, `pnpm benchmark:effects`: passed (`liveAfter: 0` across all 48 matrix checks in headless Chromium `159.0.8154.6`; software-rasterizer frame times remain non-certifying, e.g. 720p `black-hole` low `p50 33.4 / p95 133.23 ms`, `reality-shatter` analytic low `p50 16.7 / p95 16.8 ms`).
  - `pnpm test:e2e` (headless): `23` passed, `50` native checks skipped.
- **Isolated Xvfb native Chrome regression (`Xvfb-portalfx :99`, Chrome for Testing `159.0.8154.59`, `PORTALFX_EVIDENCE_PHASE=phase-6b`):**
  - First full native run: `72 passed`, `1 failed` (`integration.spec.ts`: `arrival skips a redirect that mismatches its handoff ticket` timed out waiting for navigation within 5s).
  - Diagnostic repeat of `arrival skips a redirect that mismatches its handoff ticket` (`--repeat-each=3`): `3 passed` (`16.1s`).
  - Final full native run: **`73 passed` (`4.0m`), zero skipped, zero retries**, saved to [native-browser-results.json](artifacts/phase-6b/native-browser-results.json).
- **Visual inspection:** Reviewed rendered [phase-6b artifacts](artifacts/phase-6b/) (`black-hole-in-place-050.png`, `black-hole-arrival-040.png`, `dimensional-rift-in-place-050.png`, `dimensional-rift-outgoing-060.png`, `dimensional-rift-arrival-040.png`, `reality-shatter-in-place-025.png`, `reality-shatter-in-place-050.png`, `reality-shatter-outgoing-060.png`), confirming clean light-page lensing contrast, seamless 360° rift tunnel, perimeter-locked sparks, and balanced shatter fragmentation/material depth.

## 4. Gate status & next step

- **Gate status:** **Passed for Phase 6B visual refinement.** No release readiness or physical GPU certification claim.
- **Next step:** Proceed with remaining Phase 6 gates in [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) (named reference-hardware benchmarks and max-overlay tuning, privacy/accessibility audit, fuzzing, ZIP/rights audit, and retail public-site smoke checks).
