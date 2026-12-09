import { BufferAttribute, BufferGeometry, GLSL3, Mesh, ShaderMaterial, Vector2 } from 'three';
import { EffectRegistry, envelope, type RuntimeDefinition } from '@portalfx/core';
import { probeRequestSchema } from '@portalfx/contracts';
import { probeFragment, vertexQuad } from './shaders';
import { createParticles } from './particles';
import { ThreeStage } from './stage';

export const textureProbe: RuntimeDefinition<ThreeStage> = {
  id: 'texture-probe',
  stages: ['in-place', 'outgoing', 'arrival'],
  create({ renderer: stage, resources, random }, raw) {
    const request = probeRequestSchema.parse(raw);
    let material: ShaderMaterial | undefined;
    let mesh: Mesh | undefined;
    let particles: ReturnType<typeof createParticles> | undefined;
    let closed = false;
    return {
      async prepare(signal) {
        await stage.prepare(signal);
        if (signal.aborted || closed) return;
        const geometry = resources.own(new BufferGeometry(), 120);
        geometry.setAttribute(
          'position',
          new BufferAttribute(
            new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 1, 0]),
            3,
          ),
        );
        geometry.setAttribute(
          'uv',
          new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), 2),
        );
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
              amplitude: { value: 0 },
              strength: { value: request.params.strength },
              aspect: { value: stage.aspect },
              seed: { value: request.seed % 65536 },
              time: { value: 0 },
              origin: { value: new Vector2(...request.originUv) },
            },
            vertexShader: vertexQuad,
            fragmentShader: probeFragment,
          }),
        );
        mesh = new Mesh(geometry, material);
        stage.scene.add(mesh);
        if (request.params.particles && request.stage !== 'arrival') {
          const cap = stage.tier === 'low' ? 64 : stage.tier === 'medium' ? 256 : 768;
          particles = createParticles(stage, resources, random, cap);
        }
        stage.postRequested = request.params.bloom && request.stage === 'in-place';
        await stage.compile(signal);
      },
      update(frame) {
        if (closed || !material) throw new Error('Sample effect is not prepared');
        stage.frame(frame);
        const amplitude = envelope(frame.progress);
        material.uniforms['progress']!.value = frame.progress;
        material.uniforms['amplitude']!.value = amplitude;
        material.uniforms['time']!.value = frame.elapsedMs / 1000;
        material.uniforms['aspect']!.value = stage.aspect;
        stage.postGain = amplitude * 0.35;
        particles?.update(frame, amplitude * request.params.strength);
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
export function createProbeRegistry(): EffectRegistry<ThreeStage> {
  return new EffectRegistry<ThreeStage>().register(textureProbe);
}
