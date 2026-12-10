import { useState, type FormEvent } from 'react';
import type { Preferences, Quality, SettingsPatch } from '@portalfx/contracts';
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
    const rest = preferences.siteRules.filter((rule) => rule.origin !== url.origin);
    await onUpdate({ siteRules: [...rest, { origin: url.origin, excluded: true }] });
    setSkipInput('');
    setSkipStatus(`Skipping ${url.origin}.`);
  };

  return (
    <div className="space-y-6">
      <Card aria-labelledby="studio-global-heading" className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="studio-global-heading" className="text-lg font-semibold tracking-tight">
              Playback, accessibility &amp; audio
            </h2>
            <p className="text-xs text-muted-foreground">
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

        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 p-3.5">
            <div>
              <div className="text-sm font-medium">
                {preferences.enabled ? 'Explicit playback enabled' : 'Extension paused'}
              </div>
              <p className="text-xs text-muted-foreground">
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
              className="size-4 accent-primary"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 p-3.5">
            <div>
              <div className="text-sm font-medium">Use page pixels</div>
              <p className="text-xs text-muted-foreground">
                Process one visible page frame locally in memory during explicit playback. Never
                saved or uploaded. Sensitive-page checks cannot identify every private page.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.captureEnabled}
              disabled={pending}
              onChange={(event) => void onUpdate({ captureEnabled: event.target.checked })}
              className="size-4 accent-primary"
            />
          </label>

          <a
            href="privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-primary underline underline-offset-2"
          >
            Read the privacy policy
          </a>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 p-3.5">
            <div>
              <div className="text-sm font-medium">Respect reduced motion</div>
              <p className="text-xs text-muted-foreground">
                Skip browser animations automatically when prefers-reduced-motion is enabled.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.respectReducedMotion}
              disabled={pending}
              onChange={(event) => void onUpdate({ respectReducedMotion: event.target.checked })}
              className="size-4 accent-primary"
            />
          </label>

          <div className="space-y-2 rounded-lg border border-border/70 bg-background/40 p-3.5">
            <label htmlFor="quality-tier" className="text-sm font-medium">
              Quality tier
            </label>
            <select
              id="quality-tier"
              value={preferences.quality}
              disabled={pending}
              onChange={(event) => void onUpdate({ quality: event.target.value as Quality })}
              className="h-9 w-full rounded-md border border-border bg-input px-2.5 text-xs"
            >
              <option value="auto">Auto (adapt to GPU)</option>
              <option value="low">Low (minimal shaders)</option>
              <option value="medium">Medium (selective glow)</option>
              <option value="high">High (full detail)</option>
            </select>
          </div>

          <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/40 p-3.5">
            <div className="flex items-center justify-between">
              <label htmlFor="duration-ms" className="text-sm font-medium">
                Studio / base duration
              </label>
              <span className="font-mono text-xs text-primary">{preferences.durationMs} ms</span>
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
              className="w-full accent-primary"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-border/70 bg-background/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sound-enabled" className="text-sm font-medium">
                Local sound cues (muted by default)
              </label>
              <input
                id="sound-enabled"
                type="checkbox"
                checked={preferences.sound.enabled}
                disabled={pending}
                onChange={(event) =>
                  void onUpdate({ sound: { ...preferences.sound, enabled: event.target.checked } })
                }
                className="size-4 accent-primary"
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
                value={Math.round(preferences.sound.volume * 100)}
                disabled={pending || !preferences.sound.enabled}
                onChange={(event) =>
                  void onUpdate({
                    sound: { ...preferences.sound, volume: Number(event.target.value) / 100 },
                  })
                }
                className="flex-1 accent-primary"
              />
              <span className="w-10 text-right font-mono text-xs">
                {Math.round(preferences.sound.volume * 100)}%
              </span>
            </div>
          </div>
        </div>
      </Card>

      <LeftClickSettings
        preferences={preferences}
        pending={pending}
        onUpdate={onUpdate}
        onRefresh={onRefresh}
      />

      <Card aria-labelledby="studio-actions-heading" className="space-y-3 p-5">
        <h2 id="studio-actions-heading" className="text-lg font-semibold tracking-tight">
          Action map &amp; browser guarantees
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-border/70 bg-background/40 p-3 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>Toolbar popup / Play shortcut</span>
              <Badge variant="default">In-place</Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
              Plays directly on the active normal HTTP(S) tab using activeTab without persistent
              site permissions.
            </p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/40 p-3 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>Link context menu</span>
              <Badge variant="default">Outgoing</Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
              Use the separate PortalFX action on a supported, focused link to request one same-tab
              navigation after the outgoing effect.
            </p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/40 p-3 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>Approved origin arrivals</span>
              <Badge variant="outline">Opt-in</Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
              Runs the arrival settle stage only on exact origins you explicitly authorize below.
            </p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/40 p-3 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>Sensitive &amp; internal pages</span>
              <Badge variant="outline">Skipped cleanly</Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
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
          <h2 id="studio-permissions-heading" className="text-lg font-semibold tracking-tight">
            Site permissions &amp; exclusions
          </h2>
          <p className="text-xs text-muted-foreground">
            Arrival permissions are requested strictly for the exact origin you submit. Exclusions
            override all browser effects on listed origins.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <form onSubmit={(e) => void addOrigin(e)} className="flex flex-wrap items-end gap-2">
              <div className="min-w-[180px] flex-1 space-y-1">
                <label htmlFor="origin" className="text-xs font-medium">
                  Arrival origin
                </label>
                <Input
                  id="origin"
                  value={originInput}
                  onChange={(event) => setOriginInput(event.target.value)}
                  placeholder="https://example.com"
                />
              </div>
              <Button type="submit" size="sm">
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
                  className="flex items-center justify-between gap-2 rounded border border-border/70 bg-background/40 px-3 py-2 text-xs"
                >
                  <span className="truncate font-mono">{origin}</span>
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
              <p className="rounded border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                No optional site origins approved.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <form onSubmit={(e) => void addSkip(e)} className="flex flex-wrap items-end gap-2">
              <div className="min-w-[180px] flex-1 space-y-1">
                <label htmlFor="skip-origin" className="text-xs font-medium">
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
              <Button type="submit" size="sm" variant="outline">
                Skip this site
              </Button>
            </form>
            {skipStatus && (
              <p role="status" className="text-xs text-muted-foreground">
                {skipStatus}
              </p>
            )}
            <ul aria-label="Excluded origins" className="space-y-2">
              {preferences.siteRules
                .filter((rule) => rule.excluded)
                .map((rule) => (
                  <li
                    key={rule.origin}
                    className="flex items-center justify-between gap-2 rounded border border-border/70 bg-background/40 px-3 py-2 text-xs"
                  >
                    <span className="truncate font-mono">{rule.origin}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void onUpdate({
                          siteRules: preferences.siteRules.filter(
                            (item) => item.origin !== rule.origin,
                          ),
                        })
                      }
                    >
                      Stop skipping
                    </Button>
                  </li>
                ))}
            </ul>
            {preferences.siteRules.filter((rule) => rule.excluded).length === 0 && (
              <p className="rounded border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                No excluded sites.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card aria-labelledby="studio-diagnostics-heading" className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="studio-diagnostics-heading" className="text-lg font-semibold tracking-tight">
              Runtime diagnostics
            </h2>
            <p className="text-xs text-muted-foreground">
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
          className="max-h-72 overflow-auto rounded-lg border border-border bg-background/80 p-3 font-mono text-xs leading-relaxed text-foreground"
        >
          {JSON.stringify(diagnostics, null, 2)}
        </pre>
      </Card>
    </div>
  );
}
