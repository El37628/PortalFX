import '@portalfx/ui/styles.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { effects, parseEffectParams, type EffectId, type Preset } from '@portalfx/contracts';
import type { FixtureTheme } from '@portalfx/fixtures';
import { Badge, Brand, Button, cn } from '@portalfx/ui';
import { connectUiState, sendUiMessage, useExtensionState } from '../../browser/ui-state';
import { StudioEffectGallery } from '../../components/StudioEffectGallery';
import { StudioOnboarding } from '../../components/StudioOnboarding';
import { StudioParameterInspector } from '../../components/StudioParameterInspector';
import { StudioPresetLibrary } from '../../components/StudioPresetLibrary';
import { StudioPreviewPanel } from '../../components/StudioPreviewPanel';
import { StudioSettingsPanel } from '../../components/StudioSettingsPanel';

type NavTarget = { id: string; label: string };
const studioSections: readonly NavTarget[] = [
  { id: 'studio-gallery-section', label: 'Gallery' },
  { id: 'studio-preview-section', label: 'Preview' },
  { id: 'studio-parameters-section', label: 'Parameters' },
  { id: 'studio-presets-section', label: 'Presets' },
  { id: 'studio-settings-section', label: 'Settings & Permissions' },
];

export function Studio() {
  const { preferences, diagnostics, pending, error, refresh, update, resetEffectParameters } =
    useExtensionState();
  const [theme, setTheme] = useState<FixtureTheme>('light');
  const [previewOverride, setPreviewOverride] = useState<{
    effectId: EffectId;
    params: Record<string, number | boolean | string>;
    label: string;
  } | null>(null);

  useEffect(() => connectUiState(), []);

  const activeEffect = preferences.defaultEffect;
  const activeEffectMeta = effects.find((entry) => entry.id === activeEffect) ?? effects[0]!;
  const activeParams = parseEffectParams(
    activeEffect,
    preferences.effectParameters[activeEffect] ?? {},
  ) as Record<string, number | boolean | string>;

  const jumpTo = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'auto', block: 'start' });
  };

  const handleAllowArrivalOrigin = async (
    origin: string,
    enabled: boolean,
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const response = await sendUiMessage({ v: 1, type: 'arrival-rule', origin, enabled });
      if (!response.ok) return { ok: false, error: 'Could not update arrival rule.' };
      await refresh();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Arrival origin update failed.' };
    }
  };

  const handleApplyPreset = (preset: Preset) => {
    setPreviewOverride(null);
    void update({
      defaultEffect: preset.effectId,
      effectParameters: {
        [preset.effectId]: parseEffectParams(preset.effectId, preset.params),
      },
    });
  };

  const handlePreviewPreset = (preset: Preset) => {
    setPreviewOverride({
      effectId: preset.effectId,
      params: parseEffectParams(preset.effectId, preset.params) as Record<
        string,
        number | boolean | string
      >,
      label: preset.label,
    });
    jumpTo('studio-preview-section');
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Skip to Studio workspace
      </a>

      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <Brand />
            <div>
              <h1 className="text-base font-semibold tracking-tight sm:text-lg">PortalFX Studio</h1>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Local GPU transition studio · schema v{preferences.schemaVersion}
              </p>
            </div>
            <Badge variant={preferences.enabled ? 'default' : 'outline'}>
              {preferences.enabled ? 'Enabled' : 'Paused'}
            </Badge>
          </div>

          <nav aria-label="Studio sections" className="flex flex-wrap items-center gap-1.5">
            {studioSections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                )}
              >
                {section.label}
              </a>
            ))}
            <Button
              type="button"
              size="sm"
              variant={preferences.enabled ? 'outline' : 'default'}
              disabled={pending}
              onClick={() => void update({ enabled: !preferences.enabled })}
            >
              {preferences.enabled ? 'Disable extension' : 'Enable extension'}
            </Button>
          </nav>
        </div>
      </header>

      <main id="studio-main" className="mx-auto max-w-6xl space-y-6 px-5 py-7 sm:px-8">
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-2.5 text-xs text-destructive"
          >
            {error}
          </p>
        )}

        <StudioOnboarding
          dismissed={preferences.onboardingDismissed}
          onDismiss={() => void update({ onboardingDismissed: true })}
          onJumpTo={jumpTo}
        />

        <div id="studio-gallery-section">
          <StudioEffectGallery
            selectedEffect={activeEffect}
            disabled={pending}
            onSelect={(effectId) => {
              setPreviewOverride(null);
              void update({ defaultEffect: effectId });
            }}
          />
        </div>

        <StudioPreviewPanel
          preferences={preferences}
          activeEffect={activeEffect}
          activeParams={activeParams}
          theme={theme}
          onChangeTheme={setTheme}
          previewOverride={previewOverride}
          onClearOverride={() => setPreviewOverride(null)}
        />

        <div id="studio-parameters-section" className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <StudioParameterInspector
              effectId={activeEffect}
              effectName={activeEffectMeta.name}
              rawParams={activeParams}
              disabled={pending}
              onChange={(nextParams) => {
                setPreviewOverride(null);
                void update({ effectParameters: { [activeEffect]: nextParams } });
              }}
              onReset={() => {
                setPreviewOverride(null);
                void resetEffectParameters(activeEffect);
              }}
            />
          </div>

          <div id="studio-presets-section" className="lg:col-span-6">
            <StudioPresetLibrary
              activeEffect={activeEffect}
              activeParams={activeParams}
              savedPresets={preferences.savedPresets}
              disabled={pending}
              onApplyPreset={handleApplyPreset}
              onPreviewPreset={handlePreviewPreset}
              onSavePresets={(savedPresets) => void update({ savedPresets })}
            />
          </div>
        </div>

        <div id="studio-settings-section">
          <StudioSettingsPanel
            preferences={preferences}
            diagnostics={diagnostics}
            pending={pending}
            onUpdate={update}
            onRefresh={refresh}
            onAllowArrivalOrigin={handleAllowArrivalOrigin}
          />
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Studio />
  </StrictMode>,
);
