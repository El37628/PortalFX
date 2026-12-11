import '@portalfx/ui/styles.css';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { effects, type ActiveTabStatus, type EffectId, type Quality } from '@portalfx/contracts';
import { Badge, Brand, Button, EffectThumbnail } from '@portalfx/ui';
import { LeftClickSettings } from '../../components/LeftClickSettings';
import { connectUiState, sendUiMessage, useExtensionState } from '../../browser/ui-state';

function describeActiveTab(
  enabled: boolean,
  activeTab: ActiveTabStatus | undefined,
): { badge: string; detail: string; playable: boolean } {
  if (!enabled) {
    return {
      badge: 'Paused',
      detail: 'Explicit effects are disabled globally.',
      playable: false,
    };
  }
  if (!activeTab) {
    return {
      badge: 'Ready',
      detail: 'Click Play on this page to animate the current tab.',
      playable: true,
    };
  }
  switch (activeTab.status) {
    case 'arrival-enabled':
      return {
        badge: 'Arrival + explicit',
        detail: activeTab.origin ?? 'Approved origin',
        playable: true,
      };
    case 'allowed':
      return {
        badge: 'Ready on tab',
        detail: activeTab.origin ?? 'Current page supports explicit playback.',
        playable: true,
      };
    case 'excluded':
      return {
        badge: 'Skipped site',
        detail: `${activeTab.origin ?? 'This site'} is on your skip list.`,
        playable: false,
      };
    case 'disabled':
      return {
        badge: 'Paused',
        detail: 'Explicit effects are disabled globally.',
        playable: false,
      };
    case 'unsupported':
      return {
        badge: 'Protected page',
        detail: 'Internal browser, incognito, or restricted tabs are untouched.',
        playable: false,
      };
  }
}

export function Popup() {
  const { preferences, activeTab, pending, error, update, setCurrentSiteExcluded, refresh } =
    useExtensionState();
  const [notice, setNotice] = useState('');
  const playButton = useRef<HTMLButtonElement>(null);
  const focused = useRef(false);

  useEffect(() => connectUiState(), []);
  useEffect(() => {
    if (pending || focused.current) return;
    focused.current = true;
    playButton.current?.focus();
  }, [pending]);

  const tabInfo = describeActiveTab(preferences.enabled, activeTab);
  const activeEffectMeta =
    effects.find((item) => item.id === preferences.defaultEffect) ?? effects[0]!;

  const playCurrent = async () => {
    try {
      const response = await sendUiMessage({ v: 1, type: 'play-current' });
      // Release native popup focus before the worker's queued source check.
      if (response.ok) window.close();
      setNotice(response.ok ? 'Playing on current tab.' : 'Unable to trigger on this tab.');
    } catch {
      setNotice('Unable to reach current tab.');
    }
  };

  return (
    <main className="pfx-studio-backdrop w-[372px] space-y-3.5 bg-background p-4 text-sm text-foreground">
      <header className="flex items-center justify-between gap-2">
        <Brand />
        <Badge variant={tabInfo.playable ? 'default' : 'outline'}>{tabInfo.badge}</Badge>
      </header>

      <section className="pfx-panel-surface rounded-2xl border border-border/90 p-3 space-y-3">
        <EffectThumbnail effectId={preferences.defaultEffect} className="h-[72px]" />
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight text-foreground">
              <span className="truncate">{activeEffectMeta.name}</span>
              {preferences.shuffleEffects ? (
                <span className="shrink-0 rounded-full border border-border/80 bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Shuffle
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {tabInfo.detail}
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-border/80 bg-background/70 px-2 py-0.5 font-mono text-[11px] capitalize text-muted-foreground">
            {preferences.quality}
          </span>
        </div>

        <Button
          ref={playButton}
          type="button"
          className="w-full"
          disabled={!preferences.enabled || pending || activeTab?.status === 'excluded'}
          onClick={() => void playCurrent()}
        >
          Play on this page
        </Button>
      </section>

      <div className="grid grid-cols-[1.4fr_1fr] gap-2.5">
        <div className="min-w-0 space-y-1">
          <label
            htmlFor="popup-effect"
            className="block text-[11px] font-medium text-muted-foreground"
          >
            Effect
          </label>
          <select
            id="popup-effect"
            aria-label="Default effect"
            value={preferences.defaultEffect}
            disabled={pending}
            onChange={(event) => void update({ defaultEffect: event.target.value as EffectId })}
            className="min-h-9 w-full rounded-lg border border-border bg-input px-2.5 py-1 text-xs"
          >
            {effects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0 space-y-1">
          <label
            htmlFor="popup-quality"
            className="block text-[11px] font-medium text-muted-foreground"
          >
            Quality
          </label>
          <select
            id="popup-quality"
            aria-label="Quality tier"
            value={preferences.quality}
            disabled={pending}
            onChange={(event) => void update({ quality: event.target.value as Quality })}
            className="min-h-9 w-full rounded-lg border border-border bg-input px-2.5 py-1 text-xs"
          >
            <option value="auto">Auto</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>

      <div className="pfx-inset-well space-y-2 rounded-xl border border-border/80 px-3 py-2.5">
        <label className="flex cursor-pointer items-center justify-between gap-3 text-xs font-medium">
          <span>Enable PortalFX</span>
          <input
            type="checkbox"
            checked={preferences.enabled}
            disabled={pending}
            onChange={(event) => void update({ enabled: event.target.checked })}
          />
        </label>

        <div className="h-px bg-border/60" />

        <label className="flex cursor-pointer items-center justify-between gap-3 text-xs">
          <span className="text-muted-foreground">Shuffle effects</span>
          <input
            type="checkbox"
            aria-label="Shuffle effects"
            checked={preferences.shuffleEffects}
            disabled={pending}
            onChange={(event) => void update({ shuffleEffects: event.target.checked })}
          />
        </label>

        <div className="h-px bg-border/60" />

        <label className="flex cursor-pointer items-center justify-between gap-3 text-xs">
          <span className="text-muted-foreground">Studio audio cues</span>
          <input
            type="checkbox"
            aria-label="Studio audio cues"
            checked={preferences.sound.enabled}
            disabled={pending}
            onChange={(event) =>
              void update({
                sound: { ...preferences.sound, enabled: event.target.checked },
              })
            }
          />
        </label>
      </div>

      {activeTab?.origin && (
        <LeftClickSettings
          preferences={preferences}
          pending={pending}
          origin={activeTab.origin}
          onUpdate={update}
          onRefresh={refresh}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {activeTab?.origin && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="flex-1"
            disabled={pending}
            onClick={() => void setCurrentSiteExcluded(activeTab.status !== 'excluded')}
          >
            {activeTab.status === 'excluded' ? 'Resume on this site' : 'Skip this site'}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="flex-1"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          Open Studio
        </Button>
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        When page pixels are enabled, Play processes one visible page frame locally in memory.
        Frames are never saved or uploaded.{' '}
        <a
          href="privacy.html"
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground underline decoration-border underline-offset-4 hover:text-primary"
        >
          Privacy policy
        </a>
      </p>

      {(error ?? notice) && (
        <p role="status" className="text-xs text-primary">
          {error ?? notice}
        </p>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
