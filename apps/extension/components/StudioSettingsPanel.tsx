import { useState, type FormEvent } from 'react';
import {
  effects,
  type EffectId,
  type Preferences,
  type Quality,
  type SettingsPatch,
} from '@portalfx/contracts';
import { Badge, Button, Card, Input } from '@portalfx/ui';
import { LeftClickSettings } from './LeftClickSettings';
import { allowedUrl, exactOriginPattern } from '../browser/policy';

export interface StudioSettingsPanelProps {
  preferences: Preferences;
  diagnostics: unknown;
  pending: boolean;
  onUpdate(patch: SettingsPatch): Promise<void>;
  onRefresh(): Promise<void>;
  onAllowArrivalOrigin(origin: string, enabled: boolean): Promise<{ ok: boolean; error?: string }>;
}

export function StudioSettingsPanel({
  preferences,
  diagnostics,
  pending,
  onUpdate,
  onRefresh,
  onAllowArrivalOrigin,
}: StudioSettingsPanelProps) {
  const [originInput, setOriginInput] = useState('');
  const [originStatus, setOriginStatus] = useState('');
  const [skipInput, setSkipInput] = useState('');
  const [skipStatus, setSkipStatus] = useState('');
  const [pinOriginInput, setPinOriginInput] = useState('');
  const [pinEffect, setPinEffect] = useState<EffectId>(preferences.defaultEffect);
  const [pinStatus, setPinStatus] = useState('');

  const addOrigin = async (event: FormEvent) => {
    event.preventDefault();
    const url = allowedUrl(originInput.trim());
    const pattern = url ? exactOriginPattern(url.origin) : undefined;
    if (!url || !pattern) {
      setOriginStatus('Enter a clean http:// or https:// origin.');
      return;
    }
    try {
      const granted = await chrome.permissions.request({ origins: [pattern] });
      if (!granted) {
        setOriginStatus(
          'Chrome permission was declined. Arrival effects remain disabled for that site.',
        );
        return;
      }
      const res = await onAllowArrivalOrigin(url.origin, true);
      if (!res.ok) {
        setOriginStatus(res.error ?? 'Origin update failed.');
        return;
      }
      setOriginInput('');
      setOriginStatus(`Arrival enabled for ${url.origin}.`);
    } catch {
      setOriginStatus('Chrome denied or could not prompt for this origin permission.');
    }
  };

  const removeOrigin = async (origin: string) => {
    const pattern = exactOriginPattern(origin);
    await onAllowArrivalOrigin(origin, false);
    if (pattern && !preferences.leftClickOrigins.includes(origin))
      await chrome.permissions.remove({ origins: [pattern] }).catch(() => undefined);
    setOriginStatus(`Removed arrival access for ${origin}.`);
  };

  const addSkip = async (event: FormEvent) => {
    event.preventDefault();
    const url = allowedUrl(skipInput.trim());
    if (!url) {
      setSkipStatus('Enter a clean http:// or https:// origin.');
      return;
    }
    const existing = preferences.siteRules.find((rule) => rule.origin === url.origin);
    const rest = preferences.siteRules.filter((rule) => rule.origin !== url.origin);
    await onUpdate({
      siteRules: [
        ...rest,
        {
          origin: url.origin,
          excluded: true,
          ...(existing?.effectId ? { effectId: existing.effectId } : {}),
        },
      ],
    });
    setSkipInput('');
    setSkipStatus(`Skipping ${url.origin}.`);
  };

  const effectName = (id: EffectId) => effects.find((item) => item.id === id)?.name ?? id;

  const pinSiteEffect = async (event: FormEvent) => {
    event.preventDefault();
    const url = allowedUrl(pinOriginInput.trim());
    if (!url) {
      setPinStatus('Enter a clean http:// or https:// origin.');
      return;
    }
    const existing = preferences.siteRules.find((rule) => rule.origin === url.origin);
    const rest = preferences.siteRules.filter((rule) => rule.origin !== url.origin);
    await onUpdate({
      siteRules: [
        ...rest,
        {
          origin: url.origin,
          excluded: existing?.excluded ?? false,
          effectId: pinEffect,
        },
      ],
    });
    setPinOriginInput('');
    setPinStatus(`Pinned ${effectName(pinEffect)} for ${url.origin}.`);
  };

  const unpinSiteEffect = async (origin: string) => {
    const updated = preferences.siteRules.flatMap((item) => {
      if (item.origin !== origin) return [item];
      return item.excluded ? [{ origin: item.origin, excluded: true }] : [];
    });
    await onUpdate({ siteRules: updated });
    setPinStatus(`Removed pinned effect for ${origin}.`);
  };

  const volumePct = Math.round(preferences.sound.volume * 100);
  const excludedRules = preferences.siteRules.filter((rule) => rule.excluded);
  const pinnedRules = preferences.siteRules.filter((rule) => rule.effectId !== undefined);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <Card aria-labelledby="studio-global-heading" className="space-y-4 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="studio-global-heading" className="text-lg font-semibold tracking-[-0.015em]">
                Playback, accessibility &amp; audio
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Safe defaults remain in control: explicit triggers, reduced motion respected, and
                local audio muted until you opt in.
              </p>
            </div>
            {preferences.onboardingDismissed && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void onUpdate({ onboardingDismissed: false })}
              >
                Show quick start
              </Button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="pfx-inset-well flex items-center justify-between gap-3 rounded-xl border border-border/80 p-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">
                  {preferences.enabled ? 'Explicit playback enabled' : 'Extension paused'}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Master switch for explicit playback, approved arrivals and left-click effects.
                </p>
              </div>
              <input
                id="enabled"
                type="checkbox"
                aria-label="Enable explicit playback"
                checked={preferences.enabled}
                disabled={pending}
                onChange={(event) => void onUpdate({ enabled: event.target.checked })}
              />
            </div>

            <label className="pfx-inset-well flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/80 p-3.5 transition-colors duration-150 hover:border-[#344763]">
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">Use page pixels</div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Process one visible page frame locally in memory during explicit playback. Never
                  saved or uploaded. Sensitive-page checks cannot identify every private page.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.captureEnabled}
                disabled={pending}
                onChange={(event) => void onUpdate({ captureEnabled: event.target.checked })}
              />
            </label>

            <label className="pfx-inset-well flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/80 p-3.5 transition-colors duration-150 hover:border-[#344763]">
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">Respect reduced motion</div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Skip browser animations automatically when prefers-reduced-motion is enabled.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.respectReducedMotion}
                disabled={pending}
                onChange={(event) => void onUpdate({ respectReducedMotion: event.target.checked })}
              />
            </label>

            <label className="pfx-inset-well flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/80 p-3.5 transition-colors duration-150 hover:border-[#344763]">
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">Shuffle effects</div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Rotate across available effects automatically unless an origin has a pinned
                  favorite.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Shuffle effects"
                checked={preferences.shuffleEffects}
                disabled={pending}
                onChange={(event) => void onUpdate({ shuffleEffects: event.target.checked })}
              />
            </label>

            <div className="pfx-inset-well space-y-2 rounded-xl border border-border/80 p-3.5">
              <label htmlFor="quality-tier" className="block text-sm font-medium text-foreground">
                Quality tier
              </label>
              <select
                id="quality-tier"
                value={preferences.quality}
                disabled={pending}
                onChange={(event) => void onUpdate({ quality: event.target.value as Quality })}
                className="min-h-9 w-full rounded-lg border border-border bg-input px-2.5 text-xs"
              >
                <option value="auto">Auto (adapt to GPU)</option>
                <option value="low">Low (minimal shaders)</option>
                <option value="medium">Medium (selective glow)</option>
                <option value="high">High (full detail)</option>
              </select>
            </div>

            <div className="pfx-inset-well space-y-2 rounded-xl border border-border/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="duration-ms" className="text-sm font-medium text-foreground">
                  Studio / base duration
                </label>
                <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-xs tabular-nums text-primary">
                  {preferences.durationMs} ms
                </span>
              </div>
              <input
                id="duration-ms"
                type="range"
                min={400}
                max={800}
                step={25}
                value={preferences.durationMs}
                disabled={pending}
                onChange={(event) => void onUpdate({ durationMs: Number(event.target.value) })}
                className="w-full"
              />
            </div>

            <div className="pfx-inset-well space-y-2.5 rounded-xl border border-border/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sound-enabled" className="text-sm font-medium text-foreground">
                  Local sound cues (muted by default)
                </label>
                <input
                  id="sound-enabled"
                  type="checkbox"
                  checked={preferences.sound.enabled}
                  disabled={pending}
                  onChange={(event) =>
                    void onUpdate({
                      sound: { ...preferences.sound, enabled: event.target.checked },
                    })
                  }
                />
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="sound-volume" className="text-xs text-muted-foreground">
                  Volume
                </label>
                <input
                  id="sound-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={volumePct}
                  disabled={pending || !preferences.sound.enabled}
                  onChange={(event) =>
                    void onUpdate({
                      sound: { ...preferences.sound, volume: Number(event.target.value) / 100 },
                    })
                  }
                  className="flex-1"
                />
                <span className="w-10 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {volumePct}%
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
            <span className="text-xs text-muted-foreground">
              All textures and preferences remain strictly local to this browser profile.
            </span>
            <a
              href="privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Read the privacy policy
            </a>
          </div>
        </Card>

        <div className="min-w-0 lg:col-span-5">
          <Card className="space-y-4 p-5">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.015em]">
                Left-click &amp; automatic routes
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Control automatic left-click captures and URL pathname route transitions across
                websites.
              </p>
            </div>
            <LeftClickSettings
              preferences={preferences}
              pending={pending}
              onUpdate={onUpdate}
              onRefresh={onRefresh}
            />
          </Card>
        </div>
      </div>

      <Card aria-labelledby="studio-actions-heading" className="space-y-4 p-5">
        <div>
          <h2 id="studio-actions-heading" className="text-lg font-semibold tracking-[-0.015em]">
            Action map &amp; browser guarantees
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Clear capability boundaries keep ordinary browsing responsive and protect restricted
            contexts.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="pfx-inset-well rounded-xl border border-border/80 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>Toolbar popup / Play shortcut</span>
              <Badge variant="default">In-place</Badge>
            </div>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Plays directly on the active normal HTTP(S) tab using activeTab without persistent
              site permissions.
            </p>
          </div>
          <div className="pfx-inset-well rounded-xl border border-border/80 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>Left-click &amp; URL routes</span>
              <Badge variant="outline">Opt-in</Badge>
            </div>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Opt in via the popup or Studio to animate eligible left-click links and origin +
              pathname route or Back-button transitions.
            </p>
          </div>
          <div className="pfx-inset-well rounded-xl border border-border/80 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>Approved origin arrivals</span>
              <Badge variant="outline">Opt-in</Badge>
            </div>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Runs the arrival settle stage only on exact origins you explicitly authorize below.
            </p>
          </div>
          <div className="pfx-inset-well rounded-xl border border-border/80 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>Sensitive &amp; internal pages</span>
              <Badge variant="outline">Skipped cleanly</Badge>
            </div>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Without left-click opt-in, ordinary clicks keep native behavior. Restricted pages and
              known sensitive contexts are skipped; safety checks cannot identify every private
              page.
            </p>
          </div>
        </div>
      </Card>

      <Card
        id="studio-permissions-section"
        aria-labelledby="studio-permissions-heading"
        className="space-y-4 p-5"
      >
        <div>
          <h2 id="studio-permissions-heading" className="text-lg font-semibold tracking-[-0.015em]">
            Site permissions &amp; exclusions
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Arrival permissions are requested strictly for the exact origin you submit. Exclusions
            override all browser effects on listed origins.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <form onSubmit={(e) => void addOrigin(e)} className="flex flex-wrap items-end gap-2">
              <div className="min-w-[180px] flex-1 space-y-1.5">
                <label htmlFor="origin" className="block text-xs font-medium text-foreground">
                  Arrival origin
                </label>
                <Input
                  id="origin"
                  value={originInput}
                  onChange={(event) => setOriginInput(event.target.value)}
                  placeholder="https://example.com"
                />
              </div>
              <Button type="submit" size="sm" className="min-h-10">
                Allow arrival
              </Button>
            </form>
            <p id="status" role="status" className="text-xs text-muted-foreground">
              {originStatus ||
                (preferences.enabled
                  ? 'Explicit playback is enabled.'
                  : 'Extension playback is paused.')}
            </p>
            <ul id="origins" className="space-y-2">
              {preferences.arrivalOrigins.map((origin) => (
                <li
                  key={origin}
                  className="pfx-inset-well flex items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-xs"
                >
                  <span className="min-w-0 truncate font-mono text-foreground">{origin}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void removeOrigin(origin)}
                  >
                    Remove access
                  </Button>
                </li>
              ))}
            </ul>
            {preferences.arrivalOrigins.length === 0 && (
              <p className="rounded-xl border border-dashed border-border/80 bg-background/30 px-3.5 py-3 text-xs text-muted-foreground">
                No optional site origins approved.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <form onSubmit={(e) => void addSkip(e)} className="flex flex-wrap items-end gap-2">
              <div className="min-w-[180px] flex-1 space-y-1.5">
                <label htmlFor="skip-origin" className="block text-xs font-medium text-foreground">
                  Origin to skip
                </label>
                <Input
                  id="skip-origin"
                  aria-label="Origin to skip"
                  value={skipInput}
                  onChange={(event) => setSkipInput(event.target.value)}
                  placeholder="https://example.com"
                />
              </div>
              <Button type="submit" size="sm" variant="outline" className="min-h-10">
                Skip this site
              </Button>
            </form>
            {skipStatus && (
              <p role="status" className="text-xs text-muted-foreground">
                {skipStatus}
              </p>
            )}
            <ul aria-label="Excluded origins" className="space-y-2">
              {excludedRules.map((rule) => (
                <li
                  key={rule.origin}
                  className="pfx-inset-well flex items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-xs"
                >
                  <span className="min-w-0 truncate font-mono text-foreground">{rule.origin}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void onUpdate({
                        siteRules: preferences.siteRules.flatMap((item) => {
                          if (item.origin !== rule.origin) return [item];
                          return item.effectId
                            ? [{ origin: item.origin, excluded: false, effectId: item.effectId }]
                            : [];
                        }),
                      })
                    }
                  >
                    Stop skipping
                  </Button>
                </li>
              ))}
            </ul>
            {excludedRules.length === 0 && (
              <p className="rounded-xl border border-dashed border-border/80 bg-background/30 px-3.5 py-3 text-xs text-muted-foreground">
                No excluded sites.
              </p>
            )}
          </div>
        </div>

        <div className="h-px bg-border/60" />

        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-medium text-foreground">Per-site favorite effect</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Pin a preferred effect to a specific site origin. Pinned sites override Shuffle and
              your global default effect.
            </p>
          </div>
          <form onSubmit={(e) => void pinSiteEffect(e)} className="flex flex-wrap items-end gap-2">
            <div className="min-w-[180px] flex-1 space-y-1.5">
              <label htmlFor="pin-origin" className="block text-xs font-medium text-foreground">
                Origin to pin
              </label>
              <Input
                id="pin-origin"
                aria-label="Origin to pin"
                value={pinOriginInput}
                onChange={(event) => setPinOriginInput(event.target.value)}
                placeholder="https://example.com"
              />
            </div>
            <div className="min-w-[170px] space-y-1.5">
              <label htmlFor="pin-effect" className="block text-xs font-medium text-foreground">
                Favorite effect
              </label>
              <select
                id="pin-effect"
                aria-label="Favorite effect"
                value={pinEffect}
                disabled={pending}
                onChange={(event) => setPinEffect(event.target.value as EffectId)}
                className="pfx-control-surface h-10 w-full rounded-lg border border-input px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {effects.map((effect) => (
                  <option key={effect.id} value={effect.id}>
                    {effect.name}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="min-h-10"
              disabled={pending}
            >
              Pin site effect
            </Button>
          </form>
          {pinStatus && (
            <p role="status" className="text-xs text-muted-foreground">
              {pinStatus}
            </p>
          )}
          <ul aria-label="Pinned site effects" className="space-y-2">
            {pinnedRules.map((rule) => (
              <li
                key={rule.origin}
                className="pfx-inset-well flex items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 truncate font-mono text-foreground">{rule.origin}</span>
                  {rule.effectId && (
                    <Badge variant="outline" className="shrink-0">
                      {effectName(rule.effectId)}
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void unpinSiteEffect(rule.origin)}
                >
                  Unpin effect
                </Button>
              </li>
            ))}
          </ul>
          {pinnedRules.length === 0 && (
            <p className="rounded-xl border border-dashed border-border/80 bg-background/30 px-3.5 py-3 text-xs text-muted-foreground">
              No per-site favorite effects pinned.
            </p>
          )}
        </div>
      </Card>

      <Card aria-labelledby="studio-diagnostics-heading" className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="studio-diagnostics-heading"
              className="text-lg font-semibold tracking-[-0.015em]"
            >
              Runtime diagnostics
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Validated state stored locally in chrome.storage.local (schema v
              {preferences.schemaVersion}).
            </p>
          </div>
          <Button
            id="refresh"
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void onRefresh()}
          >
            Refresh diagnostics
          </Button>
        </div>
        <pre
          id="diagnostics"
          tabIndex={0}
          role="region"
          aria-label="Runtime diagnostics JSON"
          className="pfx-inset-well max-h-72 overflow-auto rounded-xl border border-border/85 p-3.5 font-mono text-xs leading-relaxed text-foreground"
        >
          {JSON.stringify(diagnostics, null, 2)}
        </pre>
      </Card>
    </div>
  );
}
