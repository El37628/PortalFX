import {
  defaultEffectParams,
  effectParameterDescriptors,
  parseEffectParams,
  starterPresets,
  type EffectId,
  type ParameterDescriptor,
} from '@portalfx/contracts';
import { Button, Card } from '@portalfx/ui';

export interface StudioParameterInspectorProps {
  effectId: EffectId;
  effectName: string;
  rawParams: Record<string, number | boolean | string> | undefined;
  disabled?: boolean;
  onChange(nextParams: Record<string, number | boolean | string>, changedLabel?: string): void;
  onReset(): void;
  onPlayPreview?(): void;
}

function ParameterRow({
  descriptor,
  value,
  disabled,
  onUpdate,
}: {
  descriptor: ParameterDescriptor;
  value: number | boolean | string;
  disabled?: boolean | undefined;
  onUpdate(next: number | boolean | string): void;
}) {
  const inputId = `param-${descriptor.key}`;

  if (descriptor.type === 'number') {
    const num = typeof value === 'number' ? value : descriptor.defaultValue;
    const pct = Math.round(
      ((num - descriptor.min) / Math.max(descriptor.max - descriptor.min, 0.0001)) * 100,
    );
    return (
      <div className="pfx-inset-well flex flex-col justify-between gap-2 rounded-xl border border-border/80 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-medium text-foreground">
            {descriptor.label}
          </label>
          <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-[11px] tabular-nums text-primary">
            {pct}%
          </span>
        </div>
        <input
          id={inputId}
          type="range"
          min={descriptor.min}
          max={descriptor.max}
          step={descriptor.step}
          value={num}
          disabled={disabled}
          onChange={(event) => onUpdate(Number(event.target.value))}
          className="w-full"
        />
        <div className="flex items-center justify-between text-[10px] text-muted-foreground/75">
          <span>Subtle</span>
          <span>Strong</span>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {descriptor.description}
        </p>
      </div>
    );
  }

  if (descriptor.type === 'enum') {
    const selected = typeof value === 'string' ? value : descriptor.defaultValue;
    return (
      <div className="pfx-inset-well flex flex-col justify-between gap-2 rounded-xl border border-border/80 p-3.5">
        <label htmlFor={inputId} className="text-xs font-medium text-foreground">
          {descriptor.label}
        </label>
        <select
          id={inputId}
          value={selected}
          disabled={disabled}
          onChange={(event) => onUpdate(event.target.value)}
          className="min-h-9 w-full rounded-lg border border-border bg-input px-2.5 text-xs text-foreground"
        >
          {descriptor.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {descriptor.description}
        </p>
      </div>
    );
  }

  const checked = typeof value === 'boolean' ? value : descriptor.defaultValue;
  return (
    <label
      htmlFor={inputId}
      className="pfx-inset-well flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-border/80 p-3.5 transition-colors duration-150 hover:border-[#344763]"
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-foreground">{descriptor.label}</div>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {descriptor.description}
        </p>
      </div>
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onUpdate(event.target.checked)}
        className="mt-0.5"
      />
    </label>
  );
}

export function StudioParameterInspector({
  effectId,
  effectName,
  rawParams,
  disabled,
  onChange,
  onReset,
  onPlayPreview,
}: StudioParameterInspectorProps) {
  const descriptors = effectParameterDescriptors[effectId];
  const resolved = parseEffectParams(effectId, rawParams ?? {}) as Record<
    string,
    number | boolean | string
  >;
  const defaultsForEffect = defaultEffectParams(effectId) as Record<
    string,
    number | boolean | string
  >;
  const effectStarters = starterPresets.filter((preset) => preset.effectId === effectId);

  return (
    <Card aria-labelledby="studio-params-heading" className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="studio-params-heading" className="text-lg font-semibold tracking-[-0.015em]">
            {effectName} parameters
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Pick a quick style or move any slider — the preview above updates automatically so you
            see what changed right away.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {onPlayPreview && (
            <Button type="button" size="sm" variant="outline" onClick={onPlayPreview}>
              Play animation
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={onReset}>
            Reset defaults
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">Quick styles:</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange(defaultsForEffect, `${effectName}: Balanced default`)}
        >
          Balanced
        </Button>
        {effectStarters.map((preset) => (
          <Button
            key={preset.label}
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() =>
              onChange(
                parseEffectParams(effectId, preset.params) as Record<
                  string,
                  number | boolean | string
                >,
                preset.label,
              )
            }
          >
            {preset.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {descriptors.map((descriptor) => (
          <ParameterRow
            key={`${effectId}:${descriptor.key}`}
            descriptor={descriptor}
            value={resolved[descriptor.key] ?? descriptor.defaultValue}
            disabled={disabled}
            onUpdate={(next) => {
              const updated = parseEffectParams(effectId, {
                ...resolved,
                [descriptor.key]: next,
              }) as Record<string, number | boolean | string>;
              onChange(updated, `Updated ${descriptor.label}`);
            }}
          />
        ))}
      </div>
    </Card>
  );
}
