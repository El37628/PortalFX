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
import { StudioPreviewPanel, type LivePreviewSignal } from '../../components/StudioPreviewPanel';
import { StudioSettingsPanel } from '../../components/StudioSettingsPanel';

type NavTarget = { id: string; label: string };
const studioSections: readonly NavTarget[] = [
  { id: 'studio-gallery-section', label: 'Effects' },
  { id: 'studio-preview-section', label: 'Preview' },
  { id: 'studio-parameters-section', label: 'Customize' },
  { id: 'studio-presets-section', label: 'Presets' },
  { id: 'studio-settings-section', label: 'Browsing & Sites' },
];

export function Studio() {
  const { preferences, diagnostics, pending, error, refresh, update, resetEffectParameters } =
    useExtensionState();
  const [theme, setTheme] = useState<FixtureTheme>('light');
  const [liveSignal, setLiveSignal] = useState<LivePreviewSignal | null>(null);
  const [previewOverride, setPreviewOverride] = useState<{
    effectId: EffectId;
    params: Record<string, number | boolean | string>;
    label: string;
  } | null>(null);

  const pulsePreview = (mode: 'replay' | 'peak', note?: string) => {
    setLiveSignal((prev) => ({ nonce: (prev?.nonce ?? 0) + 1, mode, ...(note ? { note } : {}) }));
  };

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
    pulsePreview('replay', `Trying "${preset.label}"`);
    jumpTo('studio-preview-section');
  };

  return (
    <div className="pfx-studio-backdrop min-h-screen bg-background text-foreground">
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Skip to Studio workspace
      </a>

      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/88 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-3.5">
            <Brand />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold tracking-[-0.02em] sm:text-lg">
                  PortalFX Studio
                </h1>
                <Badge variant={preferences.enabled ? 'default' : 'outline'}>
                  {preferences.enabled ? 'Enabled' : 'Paused'}
                </Badge>
              </div>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Customize page transitions · 100% local on your device
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <nav
              aria-label="Studio sections"
              className="hidden items-center gap-1 rounded-xl border border-border/80 bg-card/75 p-1 md:flex"
            >
              {studioSections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className={cn(
                    'rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted/80 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                  )}
                >
                  {section.label}
                </a>
              ))}
            </nav>

            {preferences.onboardingDismissed && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => void update({ onboardingDismissed: false })}
              >
                Quick tour
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant={preferences.enabled ? 'outline' : 'default'}
              disabled={pending}
              onClick={() => void update({ enabled: !preferences.enabled })}
            >
              {preferences.enabled ? 'Disable extension' : 'Enable extension'}
            </Button>
          </div>
        </div>
      </header>

      <main id="studio-main" className="mx-auto max-w-7xl space-y-7 px-5 py-7 sm:px-8">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-destructive/50 bg-destructive/10 px-4 py-3 text-xs text-destructive"
          >
            {error}
          </p>
        )}

        <StudioOnboarding
          dismissed={preferences.onboardingDismissed}
          onDismiss={() => void update({ onboardingDismissed: true })}
          onJumpTo={jumpTo}
          onTryPreview={() => pulsePreview('replay', `Playing ${activeEffectMeta.name}`)}
        />

        {/* Asymmetric Workbench Stage: effect selector rail + live WebGL preview */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div id="studio-gallery-section" className="min-w-0 lg:col-span-4">
            <StudioEffectGallery
              selectedEffect={activeEffect}
              disabled={pending}
              onSelect={(effectId) => {
                setPreviewOverride(null);
                void update({ defaultEffect: effectId });
              }}
            />
          </div>

          <div className="min-w-0 lg:col-span-8">
            <StudioPreviewPanel
              preferences={preferences}
              activeEffect={activeEffect}
              activeParams={activeParams}
              theme={theme}
              onChangeTheme={setTheme}
              previewOverride={previewOverride}
              onClearOverride={() => setPreviewOverride(null)}
              liveSignal={liveSignal}
            />
          </div>
        </div>

        <div id="studio-parameters-section" className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="min-w-0 lg:col-span-7">
            <StudioParameterInspector
              effectId={activeEffect}
              effectName={activeEffectMeta.name}
              rawParams={activeParams}
              disabled={pending}
              onChange={(nextParams, changedLabel) => {
                setPreviewOverride(null);
                void update({ effectParameters: { [activeEffect]: nextParams } });
                pulsePreview('peak', changedLabel);
              }}
              onReset={() => {
                setPreviewOverride(null);
                void resetEffectParameters(activeEffect);
                pulsePreview('peak', 'Reset to balanced defaults');
              }}
              onPlayPreview={() => {
                pulsePreview('replay', `Playing ${activeEffectMeta.name}`);
                jumpTo('studio-preview-section');
              }}
            />
          </div>

          <div id="studio-presets-section" className="min-w-0 lg:col-span-5">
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

        <div id="studio-settings-section" className="min-w-0">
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
