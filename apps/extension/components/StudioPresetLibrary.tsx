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

  return (
    <Card aria-labelledby="studio-presets-heading" className="space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="studio-presets-heading" className="text-lg font-semibold tracking-tight">
            Presets &amp; JSON import / export
          </h2>
          <p className="text-xs text-muted-foreground">
            Starter presets, local library, and schema-checked JSON sharing (max 64 KiB, previewed
            before applying).
          </p>
        </div>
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

      <form onSubmit={handleSaveCurrent} className="flex flex-wrap items-end gap-2">
        <div className="min-w-[220px] flex-1 space-y-1">
          <label htmlFor="preset-label" className="text-xs font-medium">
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
        <Button type="submit" size="sm" disabled={disabled}>
          Save preset
        </Button>
      </form>

      {feedback && (
        <p role="status" className="text-xs text-primary">
          {feedback}
        </p>
      )}

      {exportedJson && (
        <div className="space-y-1.5">
          <label
            htmlFor="exported-preset-json"
            className="text-xs font-medium text-muted-foreground"
          >
            Exported preset JSON
          </label>
          <textarea
            id="exported-preset-json"
            aria-label="Exported preset JSON"
            readOnly
            rows={5}
            value={exportedJson}
            className="w-full rounded-lg border border-border bg-background/70 p-2.5 font-mono text-xs text-foreground"
          />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Starter presets
          </h3>
          <ul className="space-y-2">
            {starterPresets.map((preset) => (
              <li
                key={`starter:${preset.effectId}:${preset.label}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/40 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium">{preset.label}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {effectNameFor(preset.effectId)}
                  </div>
                </div>
                <div className="flex gap-1.5">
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
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Saved presets ({savedPresets.length}/32)
          </h3>
          {savedPresets.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
              No custom presets saved yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {savedPresets.map((preset) => (
                <li
                  key={`saved:${preset.label}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/40 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium">{preset.label}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {effectNameFor(preset.effectId)}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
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

      <div className="space-y-3 rounded-xl border border-border/80 bg-background/35 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="import-preset-json" className="text-xs font-semibold">
            Import preset JSON (validated &amp; previewed before applying)
          </label>
          <input
            type="file"
            aria-label="Choose preset JSON file"
            accept=".json,application/json"
            onChange={(event) => void handleFileImport(event)}
            className="text-xs text-muted-foreground"
          />
        </div>
        <textarea
          id="import-preset-json"
          aria-label="Import preset JSON"
          rows={4}
          value={importDraft}
          onChange={(event) => setImportDraft(event.target.value)}
          placeholder='{"schemaVersion":1,"effectId":"black-hole","label":"Example","params":{...}}'
          className="w-full rounded-lg border border-border bg-background/70 p-2.5 font-mono text-xs text-foreground"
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
            className="space-y-3 rounded-lg border border-primary/50 bg-primary/10 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge variant="default">Validated import ready</Badge>
                <div className="mt-1 text-sm font-semibold">{stagedImport.label}</div>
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
            <pre className="overflow-x-auto rounded border border-border/70 bg-background/60 p-2 font-mono text-[11px]">
              {JSON.stringify(stagedImport.params, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </Card>
  );
}
