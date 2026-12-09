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
      <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-medium">
            {descriptor.label}
          </label>
          <span className="font-mono text-xs text-primary">{num}</span>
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
          className="w-full accent-primary"
        />
        <p className="text-[11px] text-muted-foreground">{descriptor.description}</p>
      </div>
    );
  }

  if (descriptor.type === 'enum') {
    const selected = typeof value === 'string' ? value : descriptor.defaultValue;
    return (
      <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-medium">
            {descriptor.label}
          </label>
        </div>
        <select
          id={inputId}
          value={selected}
          disabled={disabled}
          onChange={(event) => onUpdate(event.target.value)}
          className="h-9 w-full rounded-md border border-border bg-input px-2.5 text-xs text-foreground"
        >
          {descriptor.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-muted-foreground">{descriptor.description}</p>
      </div>
    );
  }

  const checked = typeof value === 'boolean' ? value : descriptor.defaultValue;
  return (
    <label
      htmlFor={inputId}
      className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-border/70 bg-background/40 p-3"
    >
      <div>
        <div className="text-xs font-medium">{descriptor.label}</div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{descriptor.description}</p>
      </div>
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onUpdate(event.target.checked)}
        className="mt-0.5 size-4 accent-primary"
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="studio-params-heading" className="text-lg font-semibold tracking-tight">
            {effectName} parameters
          </h2>
          <p className="text-xs text-muted-foreground">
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
