import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
} from 'three';
import { emberBurnRequestSchema } from '@portalfx/contracts';
import {
  qualityBudgets,
  type FrameInfo,
  type ResourceScope,
  type RuntimeDefinition,
} from '@portalfx/core';
import { ThreeStage, createFullscreenQuadGeometry } from '@portalfx/renderer';
import { vertexQuad } from '@portalfx/renderer/shaders';
import { emberBurnFragment, emberParticleFragment, emberParticleVertex } from './shaders';

const PALETTES = {
  molten: {
    core: new Color('#fff3c4'),
    flame: new Color('#fb7124'),
    ash: new Color('#0c0a0e'),
  },
  cobalt: {
    core: new Color('#e0f7ff'),
    flame: new Color('#38bdf8'),
    ash: new Color('#080d17'),
  },
  emerald: {
    core: new Color('#ecfdf5'),
    flame: new Color('#34d399'),
    ash: new Color('#07110d'),
  },
} as const;

const EMBER_CAPS = {
  low: 180,
  medium: 800,
  high: 1800,
} as const;

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createEmbers(
  stage: ThreeStage,
  resources: ResourceScope,
  random: () => number,
  palette: (typeof PALETTES)[keyof typeof PALETTES],
  originUv: readonly [number, number],
  direction: 1 | -1,
) {
  const maxCount = Math.min(EMBER_CAPS[stage.tier], qualityBudgets[stage.tier].particles);
  const geometry = resources.own(new InstancedBufferGeometry(), 120 + maxCount * 4 * 4);
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 1, 0]),
      3,
    ),
  );
  const seeds = new Float32Array(maxCount * 4);
  for (let i = 0; i < maxCount; i++) {
    seeds[i * 4] = random() * Math.PI * 2;
    seeds[i * 4 + 1] = random();
    seeds[i * 4 + 2] = 0.6 + random() * 0.9;
    seeds[i * 4 + 3] = 0.0028 + random() * 0.0046;
  }
  geometry.setAttribute('seedVec', new InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = 0;

  const material = resources.own(
    new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: AdditiveBlending,
      uniforms: {
        time: { value: 0 },
        progress: { value: 0 },
        aspect: { value: stage.aspect },
        frontR: { value: 0 },
        direction: { value: direction },
        amplitude: { value: 0 },
        origin: { value: new Vector2(originUv[0], originUv[1]) },
        colorCore: { value: palette.core },
        colorFlame: { value: palette.flame },
      },
      vertexShader: emberParticleVertex,
      fragmentShader: emberParticleFragment,
    }),
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  stage.scene.add(mesh);

  return {
    update(frame: FrameInfo, amplitude: number, frontR: number) {
      const cap = Math.min(EMBER_CAPS[stage.tier], qualityBudgets[stage.tier].particles);
      const active = amplitude > 0.002;
      mesh.visible = active;
      geometry.instanceCount = active ? cap : 0;
      material.uniforms['time']!.value = frame.elapsedMs / 1000;
      material.uniforms['progress']!.value = frame.progress;
      material.uniforms['aspect']!.value = stage.aspect;
      material.uniforms['frontR']!.value = frontR;
      material.uniforms['amplitude']!.value = amplitude;
    },
    dispose() {
      stage.scene.remove(mesh);
    },
  };
}

export const emberBurnEffect: RuntimeDefinition<ThreeStage> = {
  id: 'ember-burn',
  stages: ['in-place', 'outgoing', 'arrival'],
  create({ renderer: stage, resources, random }, raw) {
    const request = emberBurnRequestSchema.parse(raw);
    const palette = PALETTES[request.params.palette];
    let material: ShaderMaterial | undefined;
    let mesh: Mesh | undefined;
    let embers: ReturnType<typeof createEmbers> | undefined;
    let closed = false;

    return {
      async prepare(signal) {
        await stage.prepare(signal);
        if (signal.aborted || closed) return;
        const geometry = createFullscreenQuadGeometry(resources);
        material = resources.own(
          new ShaderMaterial({
            glslVersion: GLSL3,
            depthTest: false,
            depthWrite: false,
            transparent: true,
            uniforms: {
              source: { value: stage.source },
              hasSource: { value: stage.hasSource },
              stage: {
                value: request.stage === 'arrival' ? 1 : request.stage === 'outgoing' ? 2 : 0,
              },
              progress: { value: 0 },
              aspect: { value: stage.aspect },
              seed: { value: request.seed % 65536 },
              time: { value: 0 },
              origin: { value: new Vector2(request.originUv[0], request.originUv[1]) },
              direction: { value: request.direction },
              spread: { value: request.params.spread },
              charWidth: { value: request.params.charWidth },
              heat: { value: request.params.heat },
              colorCore: { value: palette.core },
              colorFlame: { value: palette.flame },
              colorAsh: { value: palette.ash },
            },
            vertexShader: vertexQuad,
            fragmentShader: emberBurnFragment,
          }),
        );
        mesh = new Mesh(geometry, material);
        mesh.renderOrder = 1;
        stage.scene.add(mesh);
        if (request.params.embers) {
          embers = createEmbers(
            stage,
            resources,
            random,
            palette,
            request.originUv,
            request.direction,
          );
        }
        stage.postRequested = request.params.bloom;
        await stage.compile(signal);
      },
      update(frame) {
        if (closed || !material) throw new Error('Ember Burn effect is not prepared');
        stage.frame(frame);
        material.uniforms['progress']!.value = frame.progress;
        material.uniforms['time']!.value = frame.elapsedMs / 1000;
        material.uniforms['aspect']!.value = stage.aspect;
        const maxCorner =
          Math.hypot(
            Math.max(request.originUv[0], 1 - request.originUv[0]) * stage.aspect,
            Math.max(request.originUv[1], 1 - request.originUv[1]),
          ) + 0.25;
        const p = Math.max(0, Math.min(1, frame.progress));
        const arrivalEnvelope = smoothstep01(0, 0.06, p) * (1 - smoothstep01(0.86, 1, p));
        const curve =
          request.stage === 'in-place'
            ? Math.sin(Math.PI * p) ** 1.1
            : request.stage === 'arrival'
              ? arrivalEnvelope
              : Math.min(1, p * 1.25);
        const frontR =
          request.stage === 'arrival'
            ? Math.max(0.02, -0.1 + (maxCorner * 1.28 + 0.1) * smoothstep01(0, 0.94, p))
            : request.stage === 'in-place'
              ? maxCorner * 0.58 * curve
              : maxCorner * 1.15 * p;
        const activeInPlace = p > 0.0005 && p < 0.9995;
        const activeNonZero =
          request.stage === 'arrival'
            ? arrivalEnvelope > 0.002
            : request.stage === 'in-place'
              ? activeInPlace
              : p > 0.0005;
        stage.postOrigin = request.originUv;
        stage.postTime = frame.elapsedMs / 1000;
        stage.postGain = request.params.bloom && activeNonZero ? Math.max(0, curve) * 0.46 : 0;
        embers?.update(frame, activeNonZero ? Math.max(0, curve) * 0.9 : 0, frontR);
      },
      dispose() {
        if (closed) return;
        closed = true;
        embers?.dispose();
        if (mesh) stage.scene.remove(mesh);
      },
    };
  },
};
