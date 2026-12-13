import type { EffectStage, ShatterPhysicsMode } from '@portalfx/contracts';
import type { VoronoiShard } from './fracture';

export interface ShardMotionInit {
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly spinX: number;
  readonly spinY: number;
  readonly spinZ: number;
  readonly spinSpeed: number;
  readonly crackDelay: number;
  readonly normDist: number;
  readonly mass: number;
}

export interface ShatterStateBuffer {
  /** Packed DataTexture row 0 (tx, ty, tz, opacity) and row 1 (qx, qy, qz, qw), width = 256. */
  readonly texels: Float32Array;
}

function normalizeAxis(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export class ShatterSimulation {
  readonly inits: readonly ShardMotionInit[];
  readonly texels = new Float32Array(256 * 2 * 4);
  private readonly stepPos: Float32Array;
  private readonly stepVel: Float32Array;
  private readonly stepAngle: Float32Array;
  private readonly neighborPairs: readonly [number, number][];
  private currentStep = 0;
  private lastProgress = NaN;
  private lastDurationMs = NaN;
  private lastStage: EffectStage | undefined;

  /** Write directly into the texture row; no per-shard quaternion tuples. */
  private writeRotation(index: number, init: ShardMotionInit, angle: number): void {
    const half = angle * 0.5,
      sine = Math.sin(half);
    const offset = (256 + index) * 4;
    this.texels[offset] = init.spinX * sine || 0;
    this.texels[offset + 1] = init.spinY * sine || 0;
    this.texels[offset + 2] = init.spinZ * sine || 0;
    this.texels[offset + 3] = Math.cos(half) || 0;
  }

  constructor(
    readonly shards: readonly VoronoiShard[],
    aspect: number,
    originUv: readonly [number, number],
    readonly impact: number,
    readonly gravity: number,
    readonly mode: ShatterPhysicsMode,
    random: () => number,
    direction: 1 | -1 = 1,
  ) {
    const ox = originUv[0] * aspect;
    const oy = originUv[1];
    const maxCorner = Math.hypot(Math.max(ox, aspect - ox), Math.max(oy, 1 - oy)) || 1;
    const inits: ShardMotionInit[] = [];
    const pairs: [number, number][] = [];
    const seenPairs = new Set<number>();

    for (let i = 0; i < shards.length; i++) {
      const s = shards[i]!;
      const dx = s.centroid.x - ox;
      const dy = s.centroid.y - oy;
      const dist = Math.hypot(dx, dy);
      const nx = dist > 1e-4 ? dx / dist : Math.cos(random() * Math.PI * 2);
      const ny = dist > 1e-4 ? dy / dist : Math.sin(random() * Math.PI * 2);
      const proximityBoost = 0.55 + 0.9 * Math.exp(-dist * 1.8);
      const radialSpeed = (0.45 + random() * 0.75) * impact * proximityBoost;
      const [spinX, spinY, spinZ] = normalizeAxis(
        -ny + (random() - 0.5) * 0.7,
        nx + (random() - 0.5) * 0.7,
        (random() - 0.5) * 1.1,
      );

      inits.push({
        vx: nx * radialSpeed + ((random() - 0.5) * 0.18 + 0.08 * direction) * impact,
        vy: ny * radialSpeed + (0.14 + random() * 0.25) * impact,
        vz: (0.18 + random() * 0.52) * impact * proximityBoost,
        spinX,
        spinY,
        spinZ: spinZ * direction,
        spinSpeed: (2.2 + random() * 5.8) * (0.6 + 0.55 * impact),
        crackDelay: Math.min(0.2, dist * 0.14),
        normDist: Math.min(1, dist / maxCorner),
        mass: Math.max(0.002, s.area),
      });

      for (const n of s.neighbors) {
        if (n > i && n < shards.length) {
          const key = i * 256 + n;
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            pairs.push([i, n]);
          }
        }
      }
    }

    this.inits = inits;
    this.neighborPairs = pairs;
    this.stepPos = new Float32Array(shards.length * 3);
    this.stepVel = new Float32Array(shards.length * 3);
    this.stepAngle = new Float32Array(shards.length);
    this.resetImpulseState();
    this.evaluate(0, 1, 'in-place');
  }

  private resetImpulseState(): void {
    this.currentStep = 0;
    this.stepPos.fill(0);
    this.stepAngle.fill(0);
    for (let i = 0; i < this.shards.length; i++) {
      const init = this.inits[i]!;
      this.stepVel[i * 3] = init.vx;
      this.stepVel[i * 3 + 1] = init.vy;
      this.stepVel[i * 3 + 2] = init.vz;
    }
  }

  private stepImpulse(dt: number, stage: EffectStage, effectiveOutSec: number): void {
    const count = this.shards.length;
    const drag = Math.exp(-0.55 * dt);
    const activeTime = this.currentStep * dt;
    const startSec = (init: ShardMotionInit) =>
      stage === 'arrival' ? init.normDist * 0.54 * effectiveOutSec : init.crackDelay * 0.45;

    for (let i = 0; i < count; i++) {
      const init = this.inits[i]!;
      if (activeTime < startSec(init)) continue;
      const idx = i * 3;
      this.stepVel[idx] = this.stepVel[idx]! * drag;
      this.stepVel[idx + 1] = (this.stepVel[idx + 1]! - this.gravity * dt) * drag;
      this.stepVel[idx + 2] = this.stepVel[idx + 2]! * drag;

      this.stepPos[idx] = this.stepPos[idx]! + this.stepVel[idx]! * dt;
      this.stepPos[idx + 1] = this.stepPos[idx + 1]! + this.stepVel[idx + 1]! * dt;
      this.stepPos[idx + 2] = this.stepPos[idx + 2]! + this.stepVel[idx + 2]! * dt;
      this.stepAngle[i] = this.stepAngle[i]! + init.spinSpeed * dt * 0.92;
    }

    // Bounded neighbor-pair collision impulses (no WASM, strictly deterministic)
    for (const [i, j] of this.neighborPairs) {
      if (activeTime < startSec(this.inits[i]!) || activeTime < startSec(this.inits[j]!)) continue;
      const si = this.shards[i]!;
      const sj = this.shards[j]!;
      const ix = i * 3;
      const jx = j * 3;
      const ax = si.centroid.x + this.stepPos[ix]!;
      const ay = si.centroid.y + this.stepPos[ix + 1]!;
      const az = this.stepPos[ix + 2]!;
      const bx = sj.centroid.x + this.stepPos[jx]!;
      const by = sj.centroid.y + this.stepPos[jx + 1]!;
      const bz = this.stepPos[jx + 2]!;

      const dx = bx - ax;
      const dy = by - ay;
      const dz = bz - az;
      const dist = Math.hypot(dx, dy, dz);
      const minGap = (si.radius + sj.radius) * 0.55;
      if (dist > 1e-5 && dist < minGap) {
        const nx = dx / dist;
        const ny = dy / dist;
        const nz = dz / dist;
        const relVx = this.stepVel[jx]! - this.stepVel[ix]!;
        const relVy = this.stepVel[jx + 1]! - this.stepVel[ix + 1]!;
        const relVz = this.stepVel[jx + 2]! - this.stepVel[ix + 2]!;
        const approach = relVx * nx + relVy * ny + relVz * nz;
        if (approach < 0) {
          const mi = this.inits[i]!.mass;
          const mj = this.inits[j]!.mass;
          const restitution = 0.42;
          const jImpulse = (-(1 + restitution) * approach) / (1 / mi + 1 / mj);
          const pi = jImpulse / mi;
          const pj = jImpulse / mj;
          this.stepVel[ix] = this.stepVel[ix]! - nx * pi;
          this.stepVel[ix + 1] = this.stepVel[ix + 1]! - ny * pi;
          this.stepVel[ix + 2] = this.stepVel[ix + 2]! - nz * pi;
          this.stepVel[jx] = this.stepVel[jx]! + nx * pj;
          this.stepVel[jx + 1] = this.stepVel[jx + 1]! + ny * pj;
          this.stepVel[jx + 2] = this.stepVel[jx + 2]! + nz * pj;
        }
      }
    }
    this.currentStep++;
  }

  evaluate(progress: number, durationMs: number, stage: EffectStage): boolean {
    if (
      progress === this.lastProgress &&
      durationMs === this.lastDurationMs &&
      stage === this.lastStage
    )
      return false;
    const stageChanged = stage !== this.lastStage;
    this.lastProgress = progress;
    this.lastDurationMs = durationMs;
    this.lastStage = stage;
    const p = Math.min(1, Math.max(0, progress));
    const durSec = Math.max(0.1, durationMs / 1000);
    const count = this.shards.length;

    if (this.mode === 'impulse') {
      // Deterministic fixed-step playback/seek using FixedStepper semantics
      const effectiveInPlaceSec = Math.min(durSec * 0.18, 0.23);
      const effectiveOutSec = Math.min(durSec * 0.58, 0.58);
      const targetSec =
        stage === 'in-place'
          ? Math.pow(Math.sin(Math.PI * p), 1.45) * effectiveInPlaceSec
          : p * effectiveOutSec;
      const stepSec = 1 / 60;
      const targetSteps = Math.min(240, Math.floor(targetSec / stepSec));
      if (stageChanged || targetSteps < this.currentStep) this.resetImpulseState();
      // targetSteps is capped at 240, so replay/seek is bounded without a
      // new stepper and closure on each evaluation. Keep exactly 1/60 s steps.
      while (this.currentStep < targetSteps) this.stepImpulse(1 / 60, stage, effectiveOutSec);
      const outgoingFade = 1 - Math.max(0, (p - 0.78) / 0.22);

      for (let i = 0; i < count; i++) {
        const init = this.inits[i]!;
        let alpha = 1;
        if (stage === 'outgoing') {
          alpha = outgoingFade;
        } else if (stage === 'arrival') {
          const breakStart = init.normDist * 0.54;
          if (p <= breakStart) {
            alpha = 1;
          } else {
            const localP = Math.min(1, (p - breakStart) / 0.44);
            const fadeT = Math.max(0, Math.min(1, (localP - 0.46) / 0.52));
            alpha = 1 - fadeT * fadeT * (3 - 2 * fadeT);
          }
        }
        this.writeRotation(i, init, this.stepAngle[i]!);
        const row0 = i * 4;
        this.texels[row0] = this.stepPos[i * 3]!;
        this.texels[row0 + 1] = this.stepPos[i * 3 + 1]!;
        this.texels[row0 + 2] = this.stepPos[i * 3 + 2]!;
        this.texels[row0 + 3] = Math.max(0, alpha);
      }
      return true;
    }

    // Analytic closed-form ballistic motion with drag, gravity and crack delay
    const damping = 0.55;
    for (let i = 0; i < count; i++) {
      const init = this.inits[i]!;
      let localTime: number;
      let alpha = 1;

      if (stage === 'in-place') {
        const delay = init.crackDelay * 0.55;
        const localP = Math.max(0, (p - delay) / (1 - delay));
        const arc = Math.pow(Math.sin(Math.PI * Math.min(1, localP)), 1.45);
        localTime = arc * Math.min(durSec * 0.18, 0.23);
      } else if (stage === 'arrival') {
        const breakStart = init.normDist * 0.54;
        if (p <= breakStart) {
          localTime = 0;
          alpha = 1;
        } else {
          const localP = Math.min(1, (p - breakStart) / 0.44);
          localTime = Math.pow(localP, 1.15) * Math.min(durSec * 0.72, 0.6);
          const fadeT = Math.max(0, Math.min(1, (localP - 0.46) / 0.52));
          alpha = 1 - fadeT * fadeT * (3 - 2 * fadeT);
        }
      } else {
        // Outgoing: 0-20% crack propagation, 20-85% tumble & fall, 85-100% clear viewport
        const breakStart = init.crackDelay * 0.85;
        const localP = Math.max(0, (p - breakStart) / (1 - breakStart));
        localTime = Math.pow(localP, 1.18) * Math.min(durSec * 0.62, 0.62);
        alpha = 1 - Math.max(0, (p - 0.78) / 0.22);
      }

      const dragFactor = (1 - Math.exp(-damping * localTime)) / damping;
      const tx = init.vx * dragFactor;
      const ty = init.vy * dragFactor - 0.5 * this.gravity * localTime * localTime;
      const tz = init.vz * dragFactor;
      const angle = init.spinSpeed * localTime;
      this.writeRotation(i, init, angle);

      const row0 = i * 4;
      this.texels[row0] = tx || 0;
      this.texels[row0 + 1] = ty || 0;
      this.texels[row0 + 2] = tz || 0;
      this.texels[row0 + 3] = Math.max(0, alpha);
    }
    return true;
  }
}
