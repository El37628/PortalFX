import type { Quality, QualityTier } from '@portalfx/contracts';
import { percentile } from './time';

export interface Capabilities {
  webgl2: boolean;
  maxTextureSize: number;
  floatTargets: boolean;
}
export interface QualityBudget {
  tier: QualityTier;
  maxDpr: number;
  maxPixels: number;
  textureSide: number;
  texturePixels: number;
  particles: number;
  shards: number;
  postPasses: number;
  bytes: number;
}
export const qualityBudgets: Readonly<Record<QualityTier, QualityBudget>> = {
  low: {
    tier: 'low',
    maxDpr: 1,
    maxPixels: 1280 * 720,
    textureSide: 2048,
    texturePixels: 4_194_304,
    particles: 800,
    shards: 48,
    postPasses: 0,
    bytes: 64 * 1024 * 1024,
  },
  medium: {
    tier: 'medium',
    maxDpr: 1.5,
    maxPixels: 1920 * 1080,
    textureSide: 4096,
    texturePixels: 4_194_304,
    particles: 3000,
    shards: 120,
    postPasses: 1,
    bytes: 128 * 1024 * 1024,
  },
  high: {
    tier: 'high',
    maxDpr: 2,
    maxPixels: 2560 * 1440,
    textureSide: 4096,
    texturePixels: 8_388_608,
    particles: 8000,
    shards: 220,
    postPasses: 1,
    bytes: 128 * 1024 * 1024,
  },
};
export function selectQuality(requested: Quality, capabilities: Capabilities): QualityTier {
  if (!capabilities.webgl2 || capabilities.maxTextureSize < 1024)
    throw new Error('WebGL 2 capabilities unavailable');
  if (capabilities.maxTextureSize < 4096) return 'low';
  // Auto stays conservative until reference-hardware data justifies a higher default.
  return requested === 'auto' ? 'low' : requested;
}

const TIER_ORDER: readonly QualityTier[] = ['high', 'medium', 'low'];

/** Memory footprint (bytes) of SelectiveBloom's full-res scene target + half/quarter Dual-Kawase pyramid. */
export function bloomMemoryBytes(width: number, height: number, floatTargets: boolean): number {
  const colorBpp = floatTargets ? 8 : 4;
  const full = width * height * (colorBpp + 4);
  const half = Math.max(1, width >> 1) * Math.max(1, height >> 1) * colorBpp;
  const quarter = Math.max(1, width >> 2) * Math.max(1, height >> 2) * colorBpp;
  return full + half + quarter + 360;
}

/** Estimate worst-case renderer allocation for a tier and step down transparently to fit caller caps. */
export function fitQualityToBudget(
  requested: QualityTier,
  width: number,
  height: number,
  dpr: number,
  limitBytes: number,
  floatTargets: boolean,
  hasSource: boolean,
): QualityTier {
  const startIndex = TIER_ORDER.indexOf(requested);
  const candidates = TIER_ORDER.slice(startIndex >= 0 ? startIndex : TIER_ORDER.length - 1);
  for (const tier of candidates) {
    if (tier === 'low') return 'low';
    const budget = qualityBudgets[tier];
    const render = renderDimensions(width, height, dpr, budget);
    const mainBytes = render.width * render.height * 8;
    const bloomBytes =
      budget.postPasses > 0 ? bloomMemoryBytes(render.width, render.height, floatTargets) : 0;
    const sourcePixels = Math.min(width * dpr * height * dpr, budget.texturePixels);
    const sourceBytes = hasSource ? Math.ceil(sourcePixels) * 4 : 0;
    const meshReserve = 2 * 1024 * 1024;
    if (mainBytes + bloomBytes + sourceBytes + meshReserve <= limitBytes) {
      return tier;
    }
  }
  return 'low';
}
export function renderDimensions(
  width: number,
  height: number,
  dpr: number,
  budget: QualityBudget,
): { width: number; height: number; dpr: number } {
  if (
    ![width, height, dpr].every((value) => Number.isFinite(value) && value > 0) ||
    width > 16384 ||
    height > 16384 ||
    dpr > 8
  )
    throw new RangeError('Invalid viewport');
  const ratio = Math.min(
    dpr,
    budget.maxDpr,
    Math.sqrt(budget.maxPixels / (width * height)),
    budget.textureSide / Math.max(width, height),
  );
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
    dpr: ratio,
  };
}
export function textureDimensions(
  width: number,
  height: number,
  budget: QualityBudget,
  maxSide: number,
): { width: number; height: number } {
  if (![width, height, maxSide].every((value) => Number.isFinite(value) && value > 0))
    throw new RangeError('Invalid texture');
  const ratio = Math.min(
    1,
    budget.textureSide / Math.max(width, height),
    maxSide / Math.max(width, height),
    Math.sqrt(budget.texturePixels / (width * height)),
  );
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
  };
}

export class AdaptiveQuality {
  private samples: number[] = [];
  private slowWindows = 0;
  constructor(public tier: QualityTier) {}
  sample(frameIntervalMs: number): QualityTier {
    if (!Number.isFinite(frameIntervalMs) || frameIntervalMs <= 0) return this.tier;
    this.samples.push(Math.min(frameIntervalMs, 1000));
    if (this.samples.length < 24) return this.tier;
    const slow = percentile(this.samples, 0.95) > (this.tier === 'high' ? 22 : 34);
    this.samples = [];
    this.slowWindows = slow ? this.slowWindows + 1 : 0;
    if (this.slowWindows >= 2) {
      this.tier = this.tier === 'high' ? 'medium' : 'low';
      this.slowWindows = 0;
    }
    return this.tier;
  }
}
