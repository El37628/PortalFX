import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  effects,
  exportPresetJson,
  parseImportedPreset,
  starterPresets,
  type EffectId,
  type Preset,
} from '@portalfx/contracts';
import { Badge, Button, Card, Input } from '@portalfx/ui';

export interface StudioPresetLibraryProps {
  activeEffect: EffectId;
  activeParams: Record<string, number | boolean | string>;
  savedPresets: readonly Preset[];
  disabled?: boolean;
  onApplyPreset(preset: Preset): void;
  onPreviewPreset(preset: Preset): void;
  onSavePresets(nextSaved: Preset[]): void;
}

export function StudioPresetLibrary({
  activeEffect,
  activeParams,
  savedPresets,
  disabled,
  onApplyPreset,
  onPreviewPreset,
  onSavePresets,
}: StudioPresetLibraryProps) {
  const [presetName, setPresetName] = useState('');
  const [exportedJson, setExportedJson] = useState('');
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [stagedImport, setStagedImport] = useState<Preset | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showAllStarter, setShowAllStarter] = useState(false);

  const handleSaveCurrent = (event: FormEvent) => {
    event.preventDefault();
    const label = presetName.trim();
    if (!label || label.length > 80) {
      setFeedback('Enter a preset name between 1 and 80 characters.');
      return;
    }
    const serialized = exportPresetJson(activeEffect, label, activeParams);
    const parsed = parseImportedPreset(serialized);
    if (!parsed.ok) {
      setFeedback(parsed.error);
      return;
    }
    const next = [
      ...savedPresets.filter((item) => item.label !== parsed.preset.label),
      parsed.preset,
    ].slice(0, 32);
    onSavePresets(next);
    setPresetName('');
    setFeedback(`Saved preset "${parsed.preset.label}".`);
  };

  const handleExport = () => {
    const baseName = presetName.trim() || `${activeEffect}-preset`;
    const json = exportPresetJson(activeEffect, baseName.slice(0, 80), activeParams);
    setExportedJson(json);
    setFeedback(`Exported "${baseName.slice(0, 80)}" to JSON.`);
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `portalfx-${activeEffect}.json`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      /* Textarea still holds the full export JSON cleanly. */
    }
  };

  const inspectRawImport = (raw: string) => {
    const result = parseImportedPreset(raw);
    if (!result.ok) {
      setStagedImport(null);
      setImportError(result.error);
      return;
    }
    setImportError(null);
    setStagedImport(result.preset);
  };

  const handleFileImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 65536) {
      setStagedImport(null);
      setImportError('Preset file exceeds the 64 KiB size limit.');
      return;
    }
    const text = await file.text();
    setImportDraft(text);
    inspectRawImport(text);
  };

  const effectNameFor = (id: EffectId) => effects.find((e) => e.id === id)?.name ?? id;
  const visibleStarters = showAllStarter
    ? starterPresets
    : starterPresets.filter((preset) => preset.effectId === activeEffect);

  return (
    <Card aria-labelledby="studio-presets-heading" className="space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="studio-presets-heading" className="text-lg font-semibold tracking-[-0.015em]">
            Saved looks &amp; presets
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Save your favorite custom settings or switch between built-in looks in one click.
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveCurrent} className="flex flex-wrap items-end gap-2.5">
        <div className="min-w-[190px] flex-1 space-y-1.5">
          <label htmlFor="preset-label" className="block text-xs font-medium text-foreground">
            Save active configuration
          </label>
          <Input
            id="preset-label"
            value={presetName}
            maxLength={80}
            onChange={(event) => setPresetName(event.target.value)}
            placeholder="My custom preset"
          />
        </div>
        <Button type="submit" size="sm" disabled={disabled} className="min-h-10">
          Save preset
        </Button>
      </form>

      {feedback && (
        <p role="status" className="text-xs text-primary">
          {feedback}
        </p>
      )}

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-muted-foreground">Starter looks</h3>
            <button
              type="button"
              onClick={() => setShowAllStarter((prev) => !prev)}
              className="text-[11px] font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
            >
              {showAllStarter ? 'Show this effect only' : `Show all (${starterPresets.length})`}
            </button>
          </div>
          <ul className="space-y-2">
            {visibleStarters.map((preset) => (
              <li
                key={`starter:${preset.effectId}:${preset.label}`}
                className="pfx-inset-well flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-foreground">{preset.label}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {effectNameFor(preset.effectId)}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onPreviewPreset(preset)}
                  >
                    Preview
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => onApplyPreset(preset)}
                  >
                    Apply
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold tabular-nums text-muted-foreground">
            Saved presets ({savedPresets.length}/32)
          </h3>
          {savedPresets.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border/80 bg-background/30 px-3.5 py-4 text-xs text-muted-foreground">
              No custom presets saved yet. Name your current tuning above and choose Save preset.
            </p>
          ) : (
            <ul className="space-y-2">
              {savedPresets.map((preset) => (
                <li
                  key={`saved:${preset.label}`}
                  className="pfx-inset-well flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-foreground">
                      {preset.label}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {effectNameFor(preset.effectId)}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={disabled}
                      onClick={() => onApplyPreset(preset)}
                    >
                      Apply
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={disabled}
                      onClick={() =>
                        onSavePresets(savedPresets.filter((item) => item.label !== preset.label))
                      }
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <details
        data-testid="preset-json-details"
        className="pfx-inset-well rounded-xl border border-border/80 p-3.5"
      >
        <summary className="cursor-pointer select-none text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground">
          Share or import JSON file (advanced)
        </summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">
              Export your active tuning or validate an imported JSON file (max 64 KiB).
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={handleExport}
            >
              Export JSON
            </Button>
          </div>
          {exportedJson && (
            <div className="space-y-1.5">
              <label
                htmlFor="exported-preset-json"
                className="block text-xs font-medium text-muted-foreground"
              >
                Exported preset JSON
              </label>
              <textarea
                id="exported-preset-json"
                aria-label="Exported preset JSON"
                readOnly
                rows={5}
                value={exportedJson}
                className="w-full rounded-xl border border-border bg-input p-3 font-mono text-xs text-foreground"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="import-preset-json" className="text-xs font-semibold text-foreground">
              Import preset JSON (validated &amp; previewed before applying)
            </label>
            <input
              type="file"
              aria-label="Choose preset JSON file"
              accept=".json,application/json"
              onChange={(event) => void handleFileImport(event)}
              className="max-w-full text-xs text-muted-foreground file:mr-2 file:rounded-md file:border file:border-border file:bg-card file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted"
            />
          </div>
          <textarea
            id="import-preset-json"
            aria-label="Import preset JSON"
            rows={4}
            value={importDraft}
            onChange={(event) => setImportDraft(event.target.value)}
            placeholder='{"schemaVersion":1,"effectId":"black-hole","label":"Example","params":{...}}'
            className="w-full rounded-lg border border-border bg-input p-2.5 font-mono text-xs text-foreground placeholder:text-muted-foreground/70"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => inspectRawImport(importDraft)}
            >
              Inspect JSON
            </Button>
            {importDraft && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setImportDraft('');
                  setImportError(null);
                  setStagedImport(null);
                }}
              >
                Clear
              </Button>
            )}
          </div>

          {importError && (
            <p role="alert" className="text-xs text-destructive">
              {importError}
            </p>
          )}

          {stagedImport && (
            <div
              aria-label="Staged preset preview"
              className="space-y-3 rounded-xl border border-primary/45 bg-primary/10 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <Badge variant="default">Validated import ready</Badge>
                  <div className="mt-1.5 truncate text-sm font-semibold text-foreground">
                    {stagedImport.label}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Effect: {effectNameFor(stagedImport.effectId)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onPreviewPreset(stagedImport)}
                  >
                    Preview staged preset
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={disabled}
                    onClick={() => {
                      onApplyPreset(stagedImport);
                      const nextSaved = [
                        ...savedPresets.filter((item) => item.label !== stagedImport.label),
                        stagedImport,
                      ].slice(0, 32);
                      onSavePresets(nextSaved);
                      setFeedback(`Imported and applied "${stagedImport.label}".`);
                      setStagedImport(null);
                      setImportDraft('');
                    }}
                  >
                    Apply imported preset
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setStagedImport(null)}
                  >
                    Discard
                  </Button>
                </div>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-border/75 bg-background/70 p-2.5 font-mono text-[11px]">
                {JSON.stringify(stagedImport.params, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </details>
    </Card>
  );
}
