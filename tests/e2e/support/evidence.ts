const requested = process.env.PORTALFX_EVIDENCE_PHASE;
export const phaseArtifacts = `docs/phase-reports/artifacts/${/^phase-(?:[0-8]|6[ab]|8[abc])$/.test(requested ?? '') ? requested : 'phase-7'}`;
