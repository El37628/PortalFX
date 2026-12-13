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
import { dimensionalRiftRequestSchema, type RiftShape } from '@portalfx/contracts';
import {
  qualityBudgets,
  type FrameInfo,
  type ResourceScope,
  type RuntimeDefinition,
} from '@portalfx/core';
import { ThreeStage, createFullscreenQuadGeometry } from '@portalfx/renderer';
import { vertexQuad } from '@portalfx/renderer/shaders';
import { dimensionalRiftFragment, riftSparkFragment, riftSparkVertex } from './shaders';

const RIFT_COLORS = {
  violet: {
    core: new Color('#f3e8ff'),
    rim: new Color('#9eabff'),
    tunnel: new Color('#5844c2'),
  },
  cyan: {
    core: new Color('#ebffff'),
    rim: new Color('#64e0e8'),
    tunnel: new Color('#1e6e96'),
  },
  amber: {
    core: new Color('#fff3d6'),
    rim: new Color('#f2a65a'),
    tunnel: new Color('#8c3b1e'),
  },
} as const;

const SPARK_TIER_CAPS = {
  low: 180,
  medium: 900,
  high: 2000,
} as const;

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sampleSpineContour(
  shape: RiftShape,
  u: number,
): { x: number; y: number; nx: number; ny: number } {
  let ax: number, ay: number, bx: number, by: number;
  if (shape === 'vertical') {
    if (u < 0.5) {
      ax = 0.03;
      ay = -1;
      bx = -0.045;
      by = 0;
      u *= 2;
    } else {
      ax = -0.045;
      ay = 0;
      bx = 0.02;
      by = 1;
      u = (u - 0.5) * 2;
    }
  } else if (shape === 'jagged') {
    if (u < 0.333) {
      ax = -0.42;
      ay = -0.95;
      bx = 0.16;
      by = -0.24;
      u *= 3;
    } else if (u < 0.666) {
      ax = 0.16;
      ay = -0.24;
      bx = -0.18;
      by = 0.28;
      u = (u - 0.333) * 3;
    } else {
      ax = -0.18;
      ay = 0.28;
      bx = 0.38;
      by = 0.96;
      u = (u - 0.666) * 3;
    }
  } else {
    if (u < 0.5) {
      ax = -0.56;
      ay = -0.82;
      bx = 0.05;
      by = 0.02;
      u *= 2;
    } else {
      ax = 0.05;
      ay = 0.02;
      bx = 0.54;
      by = 0.84;
      u = (u - 0.5) * 2;
    }
  }
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: ax + dx * u,
    y: ay + dy * u,
    nx: -dy / len,
    ny: dx / len,
  };
}

function createContourSparks(
  stage: ThreeStage,
  resources: ResourceScope,
  random: () => number,
  shape: RiftShape,
  roughness: number,
  colors: (typeof RIFT_COLORS)[keyof typeof RIFT_COLORS],
  originUv: readonly [number, number],
) {
  const maxCount = Math.min(SPARK_TIER_CAPS[stage.tier], qualityBudgets[stage.tier].particles);
  const geometry = resources.own(new InstancedBufferGeometry(), 120 + maxCount * 7 * 4);
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 1, 0]),
      3,
    ),
  );
  const spawns = new Float32Array(maxCount * 2);
  const velocities = new Float32Array(maxCount * 2);
  const metas = new Float32Array(maxCount * 3);
  for (let i = 0; i < maxCount; i++) {
    const u = random();
    const point = sampleSpineContour(shape, u);
    const side = random() > 0.5 ? 1 : -1;
    const widthOffset = (0.04 + random() * 0.14 * roughness) * side;
    spawns[i * 2] = point.x * 0.56 + point.nx * widthOffset;
    spawns[i * 2 + 1] = point.y * 0.56 + point.ny * widthOffset;
    const speed = 0.22 + random() * 0.55;
    const tangentJitter = (random() - 0.5) * 0.45;
    velocities[i * 2] = point.nx * side * speed + -point.ny * tangentJitter;
    velocities[i * 2 + 1] = point.ny * side * speed + point.nx * tangentJitter;
    metas[i * 3] = random();
    metas[i * 3 + 1] = 0.002 + random() * 0.0038;
    metas[i * 3 + 2] = (random() - 0.5) * 3;
  }
  geometry.setAttribute('spawn', new InstancedBufferAttribute(spawns, 2));
  geometry.setAttribute('velocity', new InstancedBufferAttribute(velocities, 2));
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
        aspect: { value: stage.aspect },
        scale: { value: 0.25 },
        amplitude: { value: 0 },
        origin: { value: new Vector2(originUv[0], originUv[1]) },
        rimCore: { value: colors.core },
        rimColor: { value: colors.rim },
      },
      vertexShader: riftSparkVertex.replace('FX_PI', '3.141592653589793'),
      fragmentShader: riftSparkFragment,
    }),
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  stage.scene.add(mesh);

  return {
    update(frame: FrameInfo, amplitude: number, scale: number) {
      const cap = Math.min(SPARK_TIER_CAPS[stage.tier], qualityBudgets[stage.tier].particles);
      const active = amplitude > 0.002;
      mesh.visible = active;
      geometry.instanceCount = active ? cap : 0;
      material.uniforms['time']!.value = frame.elapsedMs / 1000;
      material.uniforms['progress']!.value = frame.progress;
      material.uniforms['aspect']!.value = stage.aspect;
      material.uniforms['scale']!.value = scale;
      material.uniforms['amplitude']!.value = amplitude;
    },
    dispose() {
      stage.scene.remove(mesh);
    },
  };
}

export const dimensionalRiftEffect: RuntimeDefinition<ThreeStage> = {
  id: 'dimensional-rift',
  stages: ['in-place', 'outgoing', 'arrival'],
  create({ renderer: stage, resources, random }, raw) {
    const request = dimensionalRiftRequestSchema.parse(raw);
    const colors = RIFT_COLORS[request.params.color];
    const shapeMode =
      request.params.shape === 'vertical' ? 1 : request.params.shape === 'jagged' ? 2 : 0;
    let material: ShaderMaterial | undefined;
    let mesh: Mesh | undefined;
    let sparks: ReturnType<typeof createContourSparks> | undefined;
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
              shapeMode: { value: shapeMode },
              progress: { value: 0 },
              aspect: { value: stage.aspect },
              seed: { value: request.seed % 65536 },
              time: { value: 0 },
              origin: { value: new Vector2(request.originUv[0], request.originUv[1]) },
              direction: { value: request.direction },
              roughness: { value: request.params.roughness },
              warp: { value: request.params.warp },
              cameraIntensity: { value: request.params.cameraIntensity },
              rimCore: { value: colors.core },
              rimColor: { value: colors.rim },
              tunnelAccent: { value: colors.tunnel },
            },
            vertexShader: vertexQuad,
            fragmentShader: dimensionalRiftFragment,
          }),
        );
        mesh = new Mesh(geometry, material);
        mesh.renderOrder = 1;
        stage.scene.add(mesh);
        if (request.params.sparks) {
          sparks = createContourSparks(
            stage,
            resources,
            random,
            request.params.shape,
            request.params.roughness,
            colors,
            request.originUv,
          );
        }
        stage.postRequested = request.params.bloom;
        await stage.compile(signal);
      },
      update(frame) {
        if (closed || !material) throw new Error('Dimensional Rift effect is not prepared');
        stage.frame(frame);
        material.uniforms['progress']!.value = frame.progress;
        material.uniforms['time']!.value = frame.elapsedMs / 1000;
        material.uniforms['aspect']!.value = stage.aspect;

        const p = Math.max(0, Math.min(1, frame.progress));
        const arrivalEnvelope = smoothstep01(0, 0.08, p) * (1 - smoothstep01(0.86, 1, p));
        const openDrive =
          request.stage === 'in-place'
            ? Math.sin(Math.PI * p) ** 1.15
            : request.stage === 'arrival'
              ? arrivalEnvelope
              : Math.min(1, p * 1.45) * (1 - Math.max(0, (p - 0.85) / 0.15));

        const activeInPlace = p > 0.0005 && p < 0.9995;
        const activeNonZero =
          request.stage === 'arrival'
            ? arrivalEnvelope > 0.002
            : request.stage === 'in-place'
              ? activeInPlace
              : p > 0.0005;
        const sparkAmp = activeNonZero ? Math.max(0, openDrive) * 0.92 : 0;
        const contourScale =
          request.stage === 'arrival'
            ? 0.08 + 1.65 * smoothstep01(0, 0.94, p)
            : request.stage === 'in-place'
              ? 0.22 + 0.62 * openDrive
              : 0.24 + 1.1 * p;

        stage.postOrigin = request.originUv;
        stage.postTime = frame.elapsedMs / 1000;
        stage.postGain = request.params.bloom && activeNonZero ? Math.max(0, openDrive) * 0.38 : 0;
        sparks?.update(frame, sparkAmp, contourScale);
      },
      dispose() {
        if (closed) return;
        closed = true;
        sparks?.dispose();
        if (mesh) stage.scene.remove(mesh);
      },
    };
  },
};
