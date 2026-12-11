import { z } from 'zod';

export const effectIdSchema = z.enum([
  'black-hole',
  'dimensional-rift',
  'reality-shatter',
  'cyber-glitch',
  'ember-burn',
  'liquid-mercury',
]);
export type EffectId = z.infer<typeof effectIdSchema>;
export const qualitySchema = z.enum(['auto', 'low', 'medium', 'high']);
export type Quality = z.infer<typeof qualitySchema>;
export const stageSchema = z.enum(['outgoing', 'arrival', 'in-place']);
export type EffectStage = z.infer<typeof stageSchema>;

export const effects: readonly {
  id: EffectId;
  name: string;
  description: string;
  color: string;
}[] = [
  {
    id: 'black-hole',
    name: 'Black Hole',
    description: 'Gravitational lensing and a luminous accretion disk.',
    color: '#efbc79',
  },
  {
    id: 'dimensional-rift',
    name: 'Dimensional Rift',
    description: 'An irregular spatial tear with a refracted energy rim.',
    color: '#9eabff',
  },
  {
    id: 'reality-shatter',
    name: 'Reality Shatter',
    description: 'Image-mapped fragments with depth and outward motion.',
    color: '#80d9c5',
  },
  {
    id: 'cyber-glitch',
    name: 'Cyber Glitch',
    description: 'Chromatic signal tear, horizontal slice shear and CRT scanlines.',
    color: '#38bdf8',
  },
  {
    id: 'ember-burn',
    name: 'Ember Burn',
    description: 'Thermal burn front with glowing molten rim and rising embers.',
    color: '#fb923c',
  },
  {
    id: 'liquid-mercury',
    name: 'Liquid Mercury',
    description: 'Refractive liquid-metal ripples with chrome caustics.',
    color: '#a5f3fc',
  },
];

export const blackHolePaletteSchema = z.enum(['amber', 'solar', 'violet']);
export type BlackHolePalette = z.infer<typeof blackHolePaletteSchema>;
export const blackHoleParamsSchema = z.strictObject({
  radius: z.number().finite().min(0.08).max(0.45).default(0.22),
  distortion: z.number().finite().min(0).max(1).default(0.75),
  swirl: z.number().finite().min(0).max(2).default(1.15),
  palette: blackHolePaletteSchema.default('amber'),
  particles: z.boolean().default(true),
  bloom: z.boolean().default(true),
});
export type BlackHoleParams = z.infer<typeof blackHoleParamsSchema>;

export const riftShapeSchema = z.enum(['diagonal', 'vertical', 'jagged']);
export type RiftShape = z.infer<typeof riftShapeSchema>;
export const riftColorSchema = z.enum(['violet', 'cyan', 'amber']);
export type RiftColor = z.infer<typeof riftColorSchema>;
export const dimensionalRiftParamsSchema = z.strictObject({
  shape: riftShapeSchema.default('diagonal'),
  color: riftColorSchema.default('violet'),
  roughness: z.number().finite().min(0.05).max(1).default(0.55),
  warp: z.number().finite().min(0).max(1).default(0.7),
  sparks: z.boolean().default(true),
  cameraIntensity: z.number().finite().min(0).max(1).default(0.5),
  bloom: z.boolean().default(true),
});
export type DimensionalRiftParams = z.infer<typeof dimensionalRiftParamsSchema>;

export const shatterPhysicsModeSchema = z.enum(['analytic', 'impulse']);
export type ShatterPhysicsMode = z.infer<typeof shatterPhysicsModeSchema>;
export const realityShatterParamsSchema = z.strictObject({
  density: z.number().int().min(12).max(220).default(72),
  impact: z.number().finite().min(0.1).max(1.5).default(0.85),
  gravity: z.number().finite().min(0).max(2).default(0.95),
  shardDepth: z.number().finite().min(0).max(0.06).default(0.022),
  glints: z.number().finite().min(0).max(1).default(0.8),
  physicsMode: shatterPhysicsModeSchema.default('analytic'),
  bloom: z.boolean().default(false),
});
export type RealityShatterParams = z.infer<typeof realityShatterParamsSchema>;

export const cyberPaletteSchema = z.enum(['cyber', 'phosphor', 'amber']);
export type CyberPalette = z.infer<typeof cyberPaletteSchema>;
export const cyberGlitchParamsSchema = z.strictObject({
  intensity: z.number().finite().min(0.1).max(1.5).default(0.85),
  sliceDensity: z.number().int().min(4).max(32).default(14),
  chromaShift: z.number().finite().min(0).max(1).default(0.75),
  scanlines: z.number().finite().min(0).max(1).default(0.65),
  palette: cyberPaletteSchema.default('cyber'),
  bloom: z.boolean().default(true),
});
export type CyberGlitchParams = z.infer<typeof cyberGlitchParamsSchema>;

export const emberPaletteSchema = z.enum(['molten', 'cobalt', 'emerald']);
export type EmberPalette = z.infer<typeof emberPaletteSchema>;
export const emberBurnParamsSchema = z.strictObject({
  spread: z.number().finite().min(0.2).max(1.2).default(0.75),
  charWidth: z.number().finite().min(0.04).max(0.24).default(0.11),
  heat: z.number().finite().min(0.3).max(1.5).default(1.0),
  palette: emberPaletteSchema.default('molten'),
  embers: z.boolean().default(true),
  bloom: z.boolean().default(true),
});
export type EmberBurnParams = z.infer<typeof emberBurnParamsSchema>;

export const mercuryPaletteSchema = z.enum(['chrome', 'gold', 'iridescent']);
export type MercuryPalette = z.infer<typeof mercuryPaletteSchema>;
export const liquidMercuryParamsSchema = z.strictObject({
  amplitude: z.number().finite().min(0.1).max(1.2).default(0.7),
  frequency: z.number().finite().min(4).max(18).default(10),
  metallic: z.number().finite().min(0).max(1).default(0.72),
  palette: mercuryPaletteSchema.default('chrome'),
  caustics: z.boolean().default(true),
  bloom: z.boolean().default(true),
});
export type LiquidMercuryParams = z.infer<typeof liquidMercuryParamsSchema>;

export type EffectParamsMap = {
  'black-hole': BlackHoleParams;
  'dimensional-rift': DimensionalRiftParams;
  'reality-shatter': RealityShatterParams;
  'cyber-glitch': CyberGlitchParams;
  'ember-burn': EmberBurnParams;
  'liquid-mercury': LiquidMercuryParams;
};
export type AnyEffectParams = EffectParamsMap[EffectId];

export const effectParameterSchemas = {
  'black-hole': blackHoleParamsSchema,
  'dimensional-rift': dimensionalRiftParamsSchema,
  'reality-shatter': realityShatterParamsSchema,
  'cyber-glitch': cyberGlitchParamsSchema,
  'ember-burn': emberBurnParamsSchema,
  'liquid-mercury': liquidMercuryParamsSchema,
} as const;

export function parseEffectParams<K extends EffectId>(id: K, raw: unknown): EffectParamsMap[K] {
  return effectParameterSchemas[id].parse(raw) as EffectParamsMap[K];
}

export function defaultEffectParams<K extends EffectId>(id: K): EffectParamsMap[K] {
  return parseEffectParams(id, {});
}

export type ParameterDescriptor =
  | {
      key: string;
      label: string;
      description: string;
      type: 'number';
      min: number;
      max: number;
      step: number;
      defaultValue: number;
    }
  | {
      key: string;
      label: string;
      description: string;
      type: 'boolean';
      defaultValue: boolean;
    }
  | {
      key: string;
      label: string;
      description: string;
      type: 'enum';
      options: readonly { value: string; label: string }[];
      defaultValue: string;
    };

export const effectParameterDescriptors: Readonly<
  Record<EffectId, readonly ParameterDescriptor[]>
> = {
  'black-hole': [
    {
      key: 'radius',
      label: 'Horizon radius',
      description: 'Normalized core shadow and photon ring scale.',
      type: 'number',
      min: 0.08,
      max: 0.45,
      step: 0.01,
      defaultValue: 0.22,
    },
    {
      key: 'distortion',
      label: 'Gravitational lensing',
      description: 'Radial and tangential geodesic pull on page textures.',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.75,
    },
    {
      key: 'swirl',
      label: 'Accretion swirl',
      description: 'Angular frame-dragging twist around the singularity.',
      type: 'number',
      min: 0,
      max: 2,
      step: 0.05,
      defaultValue: 1.15,
    },
    {
      key: 'palette',
      label: 'Disk palette',
      description: 'Curated accretion plasma and edge highlight spectrum.',
      type: 'enum',
      options: [
        { value: 'amber', label: 'Warm Amber' },
        { value: 'solar', label: 'Solar White' },
        { value: 'violet', label: 'Deep Violet' },
      ],
      defaultValue: 'amber',
    },
    {
      key: 'particles',
      label: 'Spiral dust particles',
      description: 'Seeded instanced orbital light streaks.',
      type: 'boolean',
      defaultValue: true,
    },
    {
      key: 'bloom',
      label: 'Selective bloom',
      description: 'Half-intensity emissive disk glow on medium/high tiers.',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  'dimensional-rift': [
    {
      key: 'shape',
      label: 'Rift morphology',
      description: 'Spatial tear orientation and spine geometry.',
      type: 'enum',
      options: [
        { value: 'diagonal', label: 'Diagonal Slash' },
        { value: 'vertical', label: 'Vertical Tear' },
        { value: 'jagged', label: 'Jagged Fracture' },
      ],
      defaultValue: 'diagonal',
    },
    {
      key: 'color',
      label: 'Rim spectrum',
      description: 'Luminous boundary ionization and tunnel tone.',
      type: 'enum',
      options: [
        { value: 'violet', label: 'Blue / Violet' },
        { value: 'cyan', label: 'Ice Cyan' },
        { value: 'amber', label: 'Amber Arc' },
      ],
      defaultValue: 'violet',
    },
    {
      key: 'roughness',
      label: 'Edge roughness',
      description: 'Procedural fBm irregularity along the tear contour.',
      type: 'number',
      min: 0.05,
      max: 1,
      step: 0.05,
      defaultValue: 0.55,
    },
    {
      key: 'warp',
      label: 'Boundary refraction',
      description: 'Lens distortion and chromatic split near the rim.',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.7,
    },
    {
      key: 'cameraIntensity',
      label: 'Camera drift',
      description: 'Perspective tunnel parallax and subtle camera push.',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.5,
    },
    {
      key: 'sparks',
      label: 'Contour sparks',
      description: 'Seeded embers emitted along the irregular rift boundary.',
      type: 'boolean',
      defaultValue: true,
    },
    {
      key: 'bloom',
      label: 'Selective bloom',
      description: 'Emissive rim halo on medium/high tiers.',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  'reality-shatter': [
    {
      key: 'density',
      label: 'Fracture density',
      description: 'Target Voronoi shard count (bounded by active quality tier).',
      type: 'number',
      min: 12,
      max: 220,
      step: 4,
      defaultValue: 72,
    },
    {
      key: 'impact',
      label: 'Impact impulse',
      description: 'Outward radial impulse and initial crack flash.',
      type: 'number',
      min: 0.1,
      max: 1.5,
      step: 0.05,
      defaultValue: 0.85,
    },
    {
      key: 'gravity',
      label: 'Gravity',
      description: 'Downward acceleration on tumbling shards.',
      type: 'number',
      min: 0,
      max: 2,
      step: 0.05,
      defaultValue: 0.95,
    },
    {
      key: 'shardDepth',
      label: 'Shard thickness',
      description: 'Extruded 3D bevel depth per glass fragment.',
      type: 'number',
      min: 0,
      max: 0.06,
      step: 0.002,
      defaultValue: 0.022,
    },
    {
      key: 'glints',
      label: 'Specular glints',
      description: 'Fresnel edge highlights and directional bevel reflections.',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.8,
    },
    {
      key: 'physicsMode',
      label: 'Motion solver',
      description: 'Analytic ballistic motion or deterministic fixed-step neighbor impulses.',
      type: 'enum',
      options: [
        { value: 'analytic', label: 'Analytic Ballistic' },
        { value: 'impulse', label: 'Deterministic Impulse' },
      ],
      defaultValue: 'analytic',
    },
    {
      key: 'bloom',
      label: 'Selective bloom',
      description: 'Highlight glint bloom on medium/high tiers.',
      type: 'boolean',
      defaultValue: false,
    },
  ],
  'cyber-glitch': [
    {
      key: 'intensity',
      label: 'Glitch shear',
      description: 'Horizontal slice offset and signal burst strength.',
      type: 'number',
      min: 0.1,
      max: 1.5,
      step: 0.05,
      defaultValue: 0.85,
    },
    {
      key: 'sliceDensity',
      label: 'Slice bands',
      description: 'Vertical signal slice segmentation count.',
      type: 'number',
      min: 4,
      max: 32,
      step: 2,
      defaultValue: 14,
    },
    {
      key: 'chromaShift',
      label: 'Chromatic split',
      description: 'RGB channel separation across active shear bands.',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.75,
    },
    {
      key: 'scanlines',
      label: 'CRT scanlines',
      description: 'Subtle phosphor scanline modulation depth.',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.65,
    },
    {
      key: 'palette',
      label: 'Signal phosphor',
      description: 'Accent phosphor tint for signal arcs and noise bars.',
      type: 'enum',
      options: [
        { value: 'cyber', label: 'Cyan / Magenta' },
        { value: 'phosphor', label: 'Terminal Green' },
        { value: 'amber', label: 'Amber Cathode' },
      ],
      defaultValue: 'cyber',
    },
    {
      key: 'bloom',
      label: 'Selective bloom',
      description: 'Phosphor arc glow on medium/high tiers.',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  'ember-burn': [
    {
      key: 'spread',
      label: 'Ignition speed',
      description: 'Organic wave irregularity along the thermal burn front.',
      type: 'number',
      min: 0.2,
      max: 1.2,
      step: 0.05,
      defaultValue: 0.75,
    },
    {
      key: 'charWidth',
      label: 'Charred rim width',
      description: 'Carbonized edge transition band before full ember glow.',
      type: 'number',
      min: 0.04,
      max: 0.24,
      step: 0.01,
      defaultValue: 0.11,
    },
    {
      key: 'heat',
      label: 'Thermal radiance',
      description: 'Incandescent molten rim brightness and spark intensity.',
      type: 'number',
      min: 0.3,
      max: 1.5,
      step: 0.05,
      defaultValue: 1.0,
    },
    {
      key: 'palette',
      label: 'Flame spectrum',
      description: 'Ignition core and ember plasma color temperature.',
      type: 'enum',
      options: [
        { value: 'molten', label: 'Molten Amber' },
        { value: 'cobalt', label: 'Cobalt Torch' },
        { value: 'emerald', label: 'Wildfire Emerald' },
      ],
      defaultValue: 'molten',
    },
    {
      key: 'embers',
      label: 'Rising embers',
      description: 'Seeded instanced glowing ash sparks drifting upward.',
      type: 'boolean',
      defaultValue: true,
    },
    {
      key: 'bloom',
      label: 'Selective bloom',
      description: 'Molten front glow on medium/high tiers.',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  'liquid-mercury': [
    {
      key: 'amplitude',
      label: 'Wave amplitude',
      description: 'Concentric surface ripple displacement depth.',
      type: 'number',
      min: 0.1,
      max: 1.2,
      step: 0.05,
      defaultValue: 0.7,
    },
    {
      key: 'frequency',
      label: 'Ripple density',
      description: 'Spatial wave frequency expanding from the touch origin.',
      type: 'number',
      min: 4,
      max: 18,
      step: 1,
      defaultValue: 10,
    },
    {
      key: 'metallic',
      label: 'Chrome sheen',
      description: 'Blend between refracted page and specular liquid metal.',
      type: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.72,
    },
    {
      key: 'palette',
      label: 'Alloy reflection',
      description: 'Specular liquid-metal reflection spectrum.',
      type: 'enum',
      options: [
        { value: 'chrome', label: 'Liquid Chrome' },
        { value: 'gold', label: 'Molten Gold' },
        { value: 'iridescent', label: 'Iridescent Bismuth' },
      ],
      defaultValue: 'chrome',
    },
    {
      key: 'caustics',
      label: 'Specular caustics',
      description: 'Crisp refractive light ribbons along wave crests.',
      type: 'boolean',
      defaultValue: true,
    },
    {
      key: 'bloom',
      label: 'Selective bloom',
      description: 'Specular highlight bloom on medium/high tiers.',
      type: 'boolean',
      defaultValue: true,
    },
  ],
};

const baseRequestFields = {
  stage: stageSchema,
  seed: z.number().int().min(0).max(0xffff_ffff),
  durationMs: z.number().int().min(100).max(3000),
  originUv: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
  direction: z.union([z.literal(1), z.literal(-1)]).default(1),
  quality: z.enum(['low', 'medium', 'high']),
};

export const blackHoleRequestSchema = z.strictObject({
  id: z.literal('black-hole'),
  ...baseRequestFields,
  params: blackHoleParamsSchema,
});
export const dimensionalRiftRequestSchema = z.strictObject({
  id: z.literal('dimensional-rift'),
  ...baseRequestFields,
  params: dimensionalRiftParamsSchema,
});
export const realityShatterRequestSchema = z.strictObject({
  id: z.literal('reality-shatter'),
  ...baseRequestFields,
  params: realityShatterParamsSchema,
});
export const cyberGlitchRequestSchema = z.strictObject({
  id: z.literal('cyber-glitch'),
  ...baseRequestFields,
  params: cyberGlitchParamsSchema,
});
export const emberBurnRequestSchema = z.strictObject({
  id: z.literal('ember-burn'),
  ...baseRequestFields,
  params: emberBurnParamsSchema,
});
export const liquidMercuryRequestSchema = z.strictObject({
  id: z.literal('liquid-mercury'),
  ...baseRequestFields,
  params: liquidMercuryParamsSchema,
});
export const effectRequestSchema = z.discriminatedUnion('id', [
  blackHoleRequestSchema,
  dimensionalRiftRequestSchema,
  realityShatterRequestSchema,
  cyberGlitchRequestSchema,
  emberBurnRequestSchema,
  liquidMercuryRequestSchema,
]);
export type EffectRequest = z.infer<typeof effectRequestSchema>;

// Engine study only: never accepted as a flagship preset or marketed effect.
export const probeRequestSchema = z.strictObject({
  id: z.literal('texture-probe'),
  ...baseRequestFields,
  params: z.strictObject({
    strength: z.number().min(0).max(1).default(0.35),
    particles: z.boolean().default(true),
    bloom: z.boolean().default(false),
  }),
});
export const runtimeRequestSchema = z.discriminatedUnion('id', [
  probeRequestSchema,
  blackHoleRequestSchema,
  dimensionalRiftRequestSchema,
  realityShatterRequestSchema,
  cyberGlitchRequestSchema,
  emberBurnRequestSchema,
  liquidMercuryRequestSchema,
]);
export type RuntimeRequest = z.infer<typeof runtimeRequestSchema>;
export type QualityTier = EffectRequest['quality'];

const labelSchema = z.string().trim().min(1).max(80);
export const presetSchema = z.discriminatedUnion('effectId', [
  z.strictObject({
    schemaVersion: z.literal(1),
    effectId: z.literal('black-hole'),
    label: labelSchema,
    params: blackHoleParamsSchema,
  }),
  z.strictObject({
    schemaVersion: z.literal(1),
    effectId: z.literal('dimensional-rift'),
    label: labelSchema,
    params: dimensionalRiftParamsSchema,
  }),
  z.strictObject({
    schemaVersion: z.literal(1),
    effectId: z.literal('reality-shatter'),
    label: labelSchema,
    params: realityShatterParamsSchema,
  }),
  z.strictObject({
    schemaVersion: z.literal(1),
    effectId: z.literal('cyber-glitch'),
    label: labelSchema,
    params: cyberGlitchParamsSchema,
  }),
  z.strictObject({
    schemaVersion: z.literal(1),
    effectId: z.literal('ember-burn'),
    label: labelSchema,
    params: emberBurnParamsSchema,
  }),
  z.strictObject({
    schemaVersion: z.literal(1),
    effectId: z.literal('liquid-mercury'),
    label: labelSchema,
    params: liquidMercuryParamsSchema,
  }),
]);
export type Preset = z.infer<typeof presetSchema>;

export const MAX_PRESET_BYTES = 64 * 1024;

export const starterPresets: readonly Preset[] = [
  {
    schemaVersion: 1,
    effectId: 'black-hole',
    label: 'Amber Singularity',
    params: parseEffectParams('black-hole', {
      radius: 0.22,
      distortion: 0.75,
      swirl: 1.15,
      palette: 'amber',
      particles: true,
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'black-hole',
    label: 'Violet Event Horizon',
    params: parseEffectParams('black-hole', {
      radius: 0.28,
      distortion: 0.9,
      swirl: 1.5,
      palette: 'violet',
      particles: true,
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'dimensional-rift',
    label: 'Violet Spatial Tear',
    params: parseEffectParams('dimensional-rift', {
      shape: 'diagonal',
      color: 'violet',
      roughness: 0.55,
      warp: 0.7,
      sparks: true,
      cameraIntensity: 0.5,
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'dimensional-rift',
    label: 'Amber Jagged Fracture',
    params: parseEffectParams('dimensional-rift', {
      shape: 'jagged',
      color: 'amber',
      roughness: 0.8,
      warp: 0.85,
      sparks: true,
      cameraIntensity: 0.65,
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'reality-shatter',
    label: 'Crisp Glass Break',
    params: parseEffectParams('reality-shatter', {
      density: 72,
      impact: 0.85,
      gravity: 0.95,
      shardDepth: 0.022,
      glints: 0.8,
      physicsMode: 'analytic',
      bloom: false,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'reality-shatter',
    label: 'Heavy Impulse Shatter',
    params: parseEffectParams('reality-shatter', {
      density: 112,
      impact: 1.2,
      gravity: 1.35,
      shardDepth: 0.032,
      glints: 0.95,
      physicsMode: 'impulse',
      bloom: false,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'cyber-glitch',
    label: 'Signal Shear Burst',
    params: parseEffectParams('cyber-glitch', {
      intensity: 0.9,
      sliceDensity: 16,
      chromaShift: 0.8,
      scanlines: 0.65,
      palette: 'cyber',
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'cyber-glitch',
    label: 'Phosphor Terminal',
    params: parseEffectParams('cyber-glitch', {
      intensity: 0.75,
      sliceDensity: 20,
      chromaShift: 0.55,
      scanlines: 0.85,
      palette: 'phosphor',
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'ember-burn',
    label: 'Molten Ignition',
    params: parseEffectParams('ember-burn', {
      spread: 0.8,
      charWidth: 0.11,
      heat: 1.05,
      palette: 'molten',
      embers: true,
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'ember-burn',
    label: 'Cobalt Plasma Burn',
    params: parseEffectParams('ember-burn', {
      spread: 0.95,
      charWidth: 0.13,
      heat: 1.2,
      palette: 'cobalt',
      embers: true,
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'liquid-mercury',
    label: 'Mirror Ripple',
    params: parseEffectParams('liquid-mercury', {
      amplitude: 0.72,
      frequency: 10,
      metallic: 0.78,
      palette: 'chrome',
      caustics: true,
      bloom: true,
    }),
  },
  {
    schemaVersion: 1,
    effectId: 'liquid-mercury',
    label: 'Bismuth Wave',
    params: parseEffectParams('liquid-mercury', {
      amplitude: 0.9,
      frequency: 13,
      metallic: 0.85,
      palette: 'iridescent',
      caustics: true,
      bloom: true,
    }),
  },
];

export function exportPresetJson(
  effectId: EffectId,
  label: string,
  params: Readonly<Record<string, number | boolean | string>>,
): string {
  const validated = presetSchema.parse({
    schemaVersion: 1,
    effectId,
    label,
    params: parseEffectParams(effectId, params),
  });
  return JSON.stringify(validated, null, 2);
}

export function parseImportedPreset(
  rawText: string,
): { ok: true; preset: Preset } | { ok: false; error: string } {
  const bytes = new TextEncoder().encode(rawText).byteLength;
  if (bytes === 0) return { ok: false, error: 'Preset input is empty.' };
  if (bytes > MAX_PRESET_BYTES)
    return { ok: false, error: 'Preset exceeds the 64 KiB size limit.' };
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Preset is not valid JSON.' };
  }
  const checked = presetSchema.safeParse(parsedJson);
  if (!checked.success) {
    return {
      ok: false,
      error:
        'Preset rejected: check schemaVersion (1), bundled effectId, label (1–80 chars), and safe parameter bounds.',
    };
  }
  return { ok: true, preset: checked.data };
}
