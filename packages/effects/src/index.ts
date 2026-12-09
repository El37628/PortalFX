import { EffectRegistry } from '@portalfx/core';
import { ThreeStage, textureProbe } from '@portalfx/renderer';
import { blackHoleEffect } from './black-hole';
import { dimensionalRiftEffect } from './dimensional-rift';
import { realityShatterEffect } from './reality-shatter';

export { blackHoleEffect } from './black-hole';
export { dimensionalRiftEffect } from './dimensional-rift';
export { realityShatterEffect } from './reality-shatter';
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
    .register(textureProbe);
}
