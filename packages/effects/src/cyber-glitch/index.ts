import { Color, GLSL3, Mesh, ShaderMaterial, Vector2 } from 'three';
import { cyberGlitchRequestSchema } from '@portalfx/contracts';
import type { RuntimeDefinition } from '@portalfx/core';
import { ThreeStage, createFullscreenQuadGeometry } from '@portalfx/renderer';
import { vertexQuad } from '@portalfx/renderer/shaders';
import { cyberGlitchFragment } from './shaders';

const PALETTES = {
  cyber: {
    primary: new Color('#38bdf8'),
    secondary: new Color('#e879f9'),
  },
  phosphor: {
    primary: new Color('#4ade80'),
    secondary: new Color('#a7f3d0'),
  },
  amber: {
    primary: new Color('#fbbf24'),
    secondary: new Color('#fb7185'),
  },
} as const;

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export const cyberGlitchEffect: RuntimeDefinition<ThreeStage> = {
  id: 'cyber-glitch',
  stages: ['in-place', 'outgoing', 'arrival'],
  create({ renderer: stage, resources }, raw) {
    const request = cyberGlitchRequestSchema.parse(raw);
    const palette = PALETTES[request.params.palette];
    let material: ShaderMaterial | undefined;
    let mesh: Mesh | undefined;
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
              intensity: { value: request.params.intensity },
              sliceDensity: { value: request.params.sliceDensity },
              chromaShift: { value: request.params.chromaShift },
              scanlines: { value: request.params.scanlines },
              colorPrimary: { value: palette.primary },
              colorSecondary: { value: palette.secondary },
            },
            vertexShader: vertexQuad,
            fragmentShader: cyberGlitchFragment,
          }),
        );
        mesh = new Mesh(geometry, material);
        mesh.renderOrder = 1;
        stage.scene.add(mesh);
        stage.postRequested = request.params.bloom;
        await stage.compile(signal);
      },
      update(frame) {
        if (closed || !material) throw new Error('Cyber Glitch effect is not prepared');
        stage.frame(frame);
        material.uniforms['progress']!.value = frame.progress;
        material.uniforms['time']!.value = frame.elapsedMs / 1000;
        material.uniforms['aspect']!.value = stage.aspect;
        const p = Math.max(0, Math.min(1, frame.progress));
        const arrivalEnvelope = smoothstep01(0, 0.06, p) * (1 - smoothstep01(0.86, 1, p));
        const curve =
          request.stage === 'in-place'
            ? Math.sin(Math.PI * p) ** 1.15
            : request.stage === 'arrival'
              ? arrivalEnvelope
              : Math.min(1, p * 1.35) * (1 - Math.max(0, (p - 0.85) / 0.15));
        const activeInPlace = p > 0.0005 && p < 0.9995;
        const activeNonZero =
          request.stage === 'arrival'
            ? arrivalEnvelope > 0.002
            : request.stage === 'in-place'
              ? activeInPlace
              : p > 0.0005;
        stage.postOrigin = request.originUv;
        stage.postTime = frame.elapsedMs / 1000;
        stage.postGain = request.params.bloom && activeNonZero ? Math.max(0, curve) * 0.44 : 0;
      },
      dispose() {
        if (closed) return;
        closed = true;
        if (mesh) stage.scene.remove(mesh);
      },
    };
  },
};
