import { EffectRegistry } from '@portalfx/core';
import { ThreeStage, textureProbe } from '@portalfx/renderer';
import { blackHoleEffect } from './black-hole';
import { dimensionalRiftEffect } from './dimensional-rift';
import { realityShatterEffect } from './reality-shatter';
import { cyberGlitchEffect } from './cyber-glitch';
import { emberBurnEffect } from './ember-burn';
import { liquidMercuryEffect } from './liquid-mercury';

export { blackHoleEffect } from './black-hole';
export { dimensionalRiftEffect } from './dimensional-rift';
export { realityShatterEffect } from './reality-shatter';
export { cyberGlitchEffect } from './cyber-glitch';
export { emberBurnEffect } from './ember-burn';
export { liquidMercuryEffect } from './liquid-mercury';
export {
  buildVoronoiFracture,
  type FractureMeshData,
  type VoronoiShard,
} from './reality-shatter/fracture';
export { ShatterSimulation } from './reality-shatter/physics';

export function createEffectsRegistry(): EffectRegistry<ThreeStage> {
  return new EffectRegistry<ThreeStage>()
    .register(blackHoleEffect)
    .register(dimensionalRiftEffect)
    .register(realityShatterEffect)
    .register(cyberGlitchEffect)
    .register(emberBurnEffect)
    .register(liquidMercuryEffect)
    .register(textureProbe);
}
