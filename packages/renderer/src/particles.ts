import {
  AdditiveBlending,
  BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';
import { qualityBudgets, type FrameInfo, type ResourceScope } from '@portalfx/core';
import { fragmentOutput } from './shaders';
import type { ThreeStage } from './stage';

export function createParticles(
  stage: ThreeStage,
  resources: ResourceScope,
  random: () => number,
  cap = 256,
) {
  const count = Math.min(cap, qualityBudgets[stage.tier].particles);
  const geometry = resources.own(new InstancedBufferGeometry(), 120 + count * 7 * 4);
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 1, 0]),
      3,
    ),
  );
  const origins = new Float32Array(count * 2),
    velocities = new Float32Array(count * 2),
    phases = new Float32Array(count),
    sizes = new Float32Array(count),
    spins = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2,
      radius = 0.1 + random() * 0.25;
    origins[i * 2] = Math.cos(angle) * radius;
    origins[i * 2 + 1] = Math.sin(angle) * radius;
    velocities[i * 2] = Math.cos(angle) * (0.15 + random() * 0.2);
    velocities[i * 2 + 1] = Math.sin(angle) * (0.15 + random() * 0.2) + 0.2;
    phases[i] = random();
    sizes[i] = 0.002 + random() * 0.004;
    spins[i] = (random() - 0.5) * 4;
  }
  geometry.setAttribute('origin', new InstancedBufferAttribute(origins, 2));
  geometry.setAttribute('velocity', new InstancedBufferAttribute(velocities, 2));
  geometry.setAttribute('phase', new InstancedBufferAttribute(phases, 1));
  geometry.setAttribute('size', new InstancedBufferAttribute(sizes, 1));
  geometry.setAttribute('spin', new InstancedBufferAttribute(spins, 1));
  geometry.instanceCount = count;
  const material = resources.own(
    new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, amplitude: { value: 0 }, aspect: { value: stage.aspect } },
      vertexShader: `in vec2 origin,velocity; in float phase,size,spin; uniform float time,amplitude,aspect; out vec2 localUv;out float sparkle;
      void main(){float t=max(0.0,time-phase*.1);vec2 p=origin+velocity*t-vec2(0,.5*.28*t*t);float a=spin*t;mat2 rotation=mat2(cos(a),-sin(a),sin(a),cos(a));vec2 quad=rotation*position.xy*size;localUv=position.xy;sparkle=.4+.6*phase;gl_Position=vec4((p+quad)/vec2(aspect,1.0)*2.0,0.0,1.0);}`,
      fragmentShader: `${fragmentOutput}
      in vec2 localUv;in float sparkle;uniform float amplitude;
      void main(){float alpha=exp(-dot(localUv,localUv)*3.5)*amplitude*sparkle;gl_FragColor=vec4(vec3(.25,.7,.5)*alpha,alpha);
      #include <colorspace_fragment>
      }`,
    }),
  );
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  stage.scene.add(mesh);
  return {
    update(frame: FrameInfo, amplitude: number) {
      geometry.instanceCount = Math.min(count, qualityBudgets[stage.tier].particles);
      material.uniforms['time']!.value = frame.elapsedMs / 1000;
      material.uniforms['amplitude']!.value = amplitude;
      material.uniforms['aspect']!.value = stage.aspect;
    },
    dispose() {
      stage.scene.remove(mesh);
    },
  };
}
