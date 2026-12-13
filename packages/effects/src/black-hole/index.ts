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
import { blackHoleRequestSchema } from '@portalfx/contracts';
import {
  qualityBudgets,
  type FrameInfo,
  type ResourceScope,
  type RuntimeDefinition,
} from '@portalfx/core';
import { ThreeStage, createFullscreenQuadGeometry } from '@portalfx/renderer';
import { blackHoleFragment, blackHoleParticleFragment, blackHoleParticleVertex } from './shaders';
import { vertexQuad } from '@portalfx/renderer/shaders';

const PALETTES = {
  amber: {
    core: new Color('#fff1d6'),
    mid: new Color('#efbc79'),
    edge: new Color('#b9dfff'),
  },
  solar: {
    core: new Color('#ffffff'),
    mid: new Color('#ff9e4a'),
    edge: new Color('#8fd0ff'),
  },
  violet: {
    core: new Color('#f2ecff'),
    mid: new Color('#9eabff'),
    edge: new Color('#80e8ff'),
  },
} as const;

const PARTICLE_TIER_CAPS = {
  low: 200,
  medium: 1200,
  high: 2800,
} as const;

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createSpiralParticles(
  stage: ThreeStage,
  resources: ResourceScope,
  random: () => number,
  palette: (typeof PALETTES)[keyof typeof PALETTES],
  originUv: readonly [number, number],
  tilt: number,
  baseRadius: number,
  swirl: number,
) {
  const maxCount = Math.min(PARTICLE_TIER_CAPS[stage.tier], qualityBudgets[stage.tier].particles);
  const geometry = resources.own(new InstancedBufferGeometry(), 120 + maxCount * 7 * 4);
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 1, 0]),
      3,
    ),
  );
  const orbits = new Float32Array(maxCount * 4);
  const metas = new Float32Array(maxCount * 3);
  for (let i = 0; i < maxCount; i++) {
    const r = baseRadius * (0.65 + Math.pow(random(), 0.75) * 2.5);
    orbits[i * 4] = r;
    orbits[i * 4 + 1] = random() * Math.PI * 2;
    orbits[i * 4 + 2] = 0.8 + (1.2 / (r + 0.15)) * 0.45 + random() * 0.6;
    orbits[i * 4 + 3] = (random() - 0.5) * 0.5;
    metas[i * 3] = 0.0022 + random() * 0.0042;
    metas[i * 3 + 1] = random();
    metas[i * 3 + 2] = random();
  }
  geometry.setAttribute('orbit', new InstancedBufferAttribute(orbits, 4));
  geometry.setAttribute('meta', new InstancedBufferAttribute(metas, 3));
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
        swirl: { value: swirl },
        aspect: { value: stage.aspect },
        origin: { value: new Vector2(originUv[0], originUv[1]) },
        tilt: { value: tilt },
        horizonR: { value: baseRadius },
        amplitude: { value: 0 },
        colorCore: { value: palette.core },
        colorMid: { value: palette.mid },
        colorEdge: { value: palette.edge },
      },
      vertexShader: blackHoleParticleVertex,
      fragmentShader: blackHoleParticleFragment,
    }),
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  stage.scene.add(mesh);

  return {
    update(frame: FrameInfo, amplitude: number, horizonR: number) {
      const cap = Math.min(PARTICLE_TIER_CAPS[stage.tier], qualityBudgets[stage.tier].particles);
      const active = amplitude > 0.002;
      mesh.visible = active;
      geometry.instanceCount = active ? cap : 0;
      material.uniforms['time']!.value = frame.elapsedMs / 1000;
      material.uniforms['progress']!.value = frame.progress;
      material.uniforms['aspect']!.value = stage.aspect;
      material.uniforms['horizonR']!.value = horizonR;
      material.uniforms['amplitude']!.value = amplitude;
    },
    dispose() {
      stage.scene.remove(mesh);
    },
  };
}

export const blackHoleEffect: RuntimeDefinition<ThreeStage> = {
  id: 'black-hole',
  stages: ['in-place', 'outgoing', 'arrival'],
  create({ renderer: stage, resources, random }, raw) {
    const request = blackHoleRequestSchema.parse(raw);
    const palette = PALETTES[request.params.palette];
    const dir = request.direction;
    const tilt = (-0.34 + (random() - 0.5) * 0.24) * dir;
    const directedSwirl = request.params.swirl * dir;
    let material: ShaderMaterial | undefined;
    let mesh: Mesh | undefined;
    let particles: ReturnType<typeof createSpiralParticles> | undefined;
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
              baseRadius: { value: request.params.radius },
              distortion: { value: request.params.distortion },
              swirl: { value: directedSwirl },
              colorCore: { value: palette.core },
              colorMid: { value: palette.mid },
              colorEdge: { value: palette.edge },
            },
            vertexShader: vertexQuad,
            fragmentShader: blackHoleFragment,
          }),
        );
        mesh = new Mesh(geometry, material);
        mesh.renderOrder = 1;
        stage.scene.add(mesh);
        if (request.params.particles) {
          particles = createSpiralParticles(
            stage,
            resources,
            random,
            palette,
            request.originUv,
            tilt,
            request.params.radius,
            directedSwirl,
          );
        }
        stage.postRequested = request.params.bloom;
        await stage.compile(signal);
      },
      update(frame) {
        if (closed || !material) throw new Error('Black Hole effect is not prepared');
        stage.frame(frame);
        material.uniforms['progress']!.value = frame.progress;
        material.uniforms['time']!.value = frame.elapsedMs / 1000;
        material.uniforms['aspect']!.value = stage.aspect;

        const p = Math.max(0, Math.min(1, frame.progress));
        const arrivalEnvelope = smoothstep01(0, 0.08, p) * (1 - smoothstep01(0.86, 1, p));
        const curve =
          request.stage === 'in-place'
            ? Math.sin(Math.PI * p) ** 1.15
            : request.stage === 'arrival'
              ? arrivalEnvelope
              : Math.min(1, p * 1.35) * (1 - Math.max(0, (p - 0.85) / 0.15));

        const activeInPlace = p > 0.0005 && p < 0.9995;
        const activeArrival = arrivalEnvelope > 0.002;
        const activeNonZero =
          request.stage === 'arrival'
            ? activeArrival
            : request.stage === 'in-place'
              ? activeInPlace
              : p > 0.0005;

        const particleAmp = activeNonZero ? Math.max(0, curve) * 0.85 : 0;
        const maxCorner =
          Math.hypot(
            Math.max(request.originUv[0], 1 - request.originUv[0]) * stage.aspect,
            Math.max(request.originUv[1], 1 - request.originUv[1]),
          ) + 0.15;
        const horizonR =
          request.stage === 'arrival'
            ? Math.max(0.04, 0.04 + (maxCorner * 1.12 - 0.04) * smoothstep01(0, 0.94, p))
            : request.params.radius * (0.4 + curve * 0.6);

        stage.postOrigin = request.originUv;
        stage.postTime = frame.elapsedMs / 1000;
        stage.postGain = request.params.bloom && activeNonZero ? Math.max(0, curve) * 0.48 : 0;
        particles?.update(frame, particleAmp, horizonR);
      },
      dispose() {
        if (closed) return;
        closed = true;
        particles?.dispose();
        if (mesh) stage.scene.remove(mesh);
      },
    };
  },
};
