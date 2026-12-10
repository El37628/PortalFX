import {
  effectParameterDescriptors,
  parseEffectParams,
  type EffectId,
  type ParameterDescriptor,
} from '@portalfx/contracts';
import { Button, Card } from '@portalfx/ui';

export interface StudioParameterInspectorProps {
  effectId: EffectId;
  effectName: string;
  rawParams: Record<string, number | boolean | string> | undefined;
  disabled?: boolean;
  onChange(nextParams: Record<string, number | boolean | string>): void;
  onReset(): void;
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
    return (
      <div className="pfx-inset-well flex flex-col justify-between gap-2.5 rounded-xl border border-border/80 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-medium text-foreground">
            {descriptor.label}
          </label>
          <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-xs tabular-nums text-primary">
            {num}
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
}: StudioParameterInspectorProps) {
  const descriptors = effectParameterDescriptors[effectId];
  const resolved = parseEffectParams(effectId, rawParams ?? {}) as Record<
    string,
    number | boolean | string
  >;

  return (
    <Card aria-labelledby="studio-params-heading" className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="studio-params-heading" className="text-lg font-semibold tracking-[-0.015em]">
            {effectName} parameters
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Generated from strict effect schemas. Changes save immediately and sync to preview.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onReset}>
          Reset defaults
        </Button>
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
              onChange(updated);
            }}
          />
        ))}
      </div>
    </Card>
  );
}
