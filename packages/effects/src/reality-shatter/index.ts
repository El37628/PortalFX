import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  FloatType,
  GLSL3,
  Mesh,
  NearestFilter,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
} from 'three';
import { realityShatterRequestSchema } from '@portalfx/contracts';
import { qualityBudgets, type RuntimeDefinition } from '@portalfx/core';
import { ThreeStage, createFullscreenQuadGeometry } from '@portalfx/renderer';
import { vertexQuad } from '@portalfx/renderer/shaders';
import { buildVoronoiFracture } from './fracture';
import { ShatterSimulation } from './physics';
import { shatterBackdropFragment, shatterFragmentShader, shatterVertexShader } from './shaders';

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export const realityShatterEffect: RuntimeDefinition<ThreeStage> = {
  id: 'reality-shatter',
  stages: ['in-place', 'outgoing', 'arrival'],
  create({ renderer: stage, resources, random }, raw) {
    const request = realityShatterRequestSchema.parse(raw);
    let material: ShaderMaterial | undefined;
    let mesh: Mesh | undefined;
    let backdropMaterial: ShaderMaterial | undefined;
    let backdropMesh: Mesh | undefined;
    let simulation: ShatterSimulation | undefined;
    let transformTexture: DataTexture | undefined;
    let closed = false;

    return {
      async prepare(signal) {
        await stage.prepare(signal);
        if (signal.aborted || closed) return;

        // Deep void backdrop behind flying shards for in-place / outgoing (omitted for arrival)
        if (request.stage !== 'arrival') {
          const backdropGeo = createFullscreenQuadGeometry(resources);
          backdropMaterial = resources.own(
            new ShaderMaterial({
              glslVersion: GLSL3,
              depthTest: false,
              depthWrite: false,
              transparent: true,
              uniforms: {
                opacity: { value: 0 },
                origin: { value: new Vector2(request.originUv[0], request.originUv[1]) },
                aspect: { value: stage.aspect },
              },
              vertexShader: vertexQuad,
              fragmentShader: shatterBackdropFragment,
            }),
          );
          backdropMesh = new Mesh(backdropGeo, backdropMaterial);
          backdropMesh.frustumCulled = false;
          backdropMesh.visible = false;
          backdropMesh.renderOrder = 0;
          stage.scene.add(backdropMesh);
        }

        const shardCap = Math.min(request.params.density, qualityBudgets[stage.tier].shards);
        const fracture = buildVoronoiFracture(
          shardCap,
          stage.aspect,
          request.originUv,
          request.params.shardDepth,
          random,
        );
        simulation = new ShatterSimulation(
          fracture.shards,
          stage.aspect,
          request.originUv,
          request.params.impact,
          request.params.gravity,
          request.params.physicsMode,
          random,
          request.direction,
        );

        const attrBytes =
          fracture.positions.byteLength +
          fracture.uvs.byteLength +
          fracture.normals.byteLength +
          fracture.shardIds.byteLength +
          fracture.shardMeta.byteLength +
          fracture.edgeProx.byteLength;

        const geometry = resources.own(new BufferGeometry(), attrBytes);
        geometry.setAttribute('position', new BufferAttribute(fracture.positions, 3));
        geometry.setAttribute('uv', new BufferAttribute(fracture.uvs, 2));
        geometry.setAttribute('normal', new BufferAttribute(fracture.normals, 3));
        geometry.setAttribute('shardId', new BufferAttribute(fracture.shardIds, 1));
        geometry.setAttribute('shardMeta', new BufferAttribute(fracture.shardMeta, 4));
        geometry.setAttribute('edgeProx', new BufferAttribute(fracture.edgeProx, 1));

        transformTexture = resources.own(
          new DataTexture(simulation.texels, 256, 2, RGBAFormat, FloatType),
          simulation.texels.byteLength,
        );
        transformTexture.minFilter = NearestFilter;
        transformTexture.magFilter = NearestFilter;
        transformTexture.generateMipmaps = false;
        transformTexture.needsUpdate = true;

        material = resources.own(
          new ShaderMaterial({
            glslVersion: GLSL3,
            side: DoubleSide,
            depthTest: true,
            depthWrite: request.stage !== 'arrival',
            transparent: true,
            uniforms: {
              source: { value: stage.source },
              hasSource: { value: stage.hasSource },
              shardData: { value: transformTexture },
              stage: {
                value: request.stage === 'arrival' ? 1 : request.stage === 'outgoing' ? 2 : 0,
              },
              progress: { value: 0 },
              aspect: { value: stage.aspect },
              glints: { value: request.params.glints },
              impact: { value: request.params.impact },
            },
            vertexShader: shatterVertexShader,
            fragmentShader: shatterFragmentShader,
          }),
        );

        mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.renderOrder = 1;
        stage.scene.add(mesh);
        stage.postRequested = request.params.bloom;
        await stage.compile(signal);
      },
      update(frame) {
        if (closed || !material || !simulation || !transformTexture)
          throw new Error('Reality Shatter effect is not prepared');
        stage.frame(frame);
        if (simulation.evaluate(frame.progress, request.durationMs, request.stage))
          transformTexture.needsUpdate = true;
        material.uniforms['progress']!.value = frame.progress;
        material.uniforms['aspect']!.value = stage.aspect;

        const p = Math.max(0, Math.min(1, frame.progress));
        const activeInPlace = p > 0.0005 && p < 0.9995;
        const arrivalEnvelope = smoothstep01(0, 0.06, p) * (1 - smoothstep01(0.84, 1, p));
        const activeNonZero =
          request.stage === 'arrival'
            ? arrivalEnvelope > 0.002
            : request.stage === 'in-place'
              ? activeInPlace
              : p > 0.0005;

        if (backdropMesh && backdropMaterial) {
          const backdropAlpha = !activeNonZero
            ? 0
            : request.stage === 'in-place'
              ? Math.min(1, Math.sin(Math.PI * p) * 3.2)
              : Math.min(1, p * 5.0);
          backdropMesh.visible = backdropAlpha > 0.002;
          backdropMaterial.uniforms['opacity']!.value = backdropAlpha;
          backdropMaterial.uniforms['aspect']!.value = stage.aspect;
        }

        const bloomAmp =
          request.stage === 'in-place'
            ? Math.sin(Math.PI * p)
            : request.stage === 'arrival'
              ? arrivalEnvelope
              : 1 - Math.max(0, (p - 0.78) / 0.22);
        stage.postOrigin = request.originUv;
        stage.postTime = frame.elapsedMs / 1000;
        stage.postGain = request.params.bloom && activeNonZero ? Math.max(0, bloomAmp) * 0.45 : 0;
      },
      dispose() {
        if (closed) return;
        closed = true;
        if (backdropMesh) stage.scene.remove(backdropMesh);
        if (mesh) stage.scene.remove(mesh);
      },
    };
  },
};
