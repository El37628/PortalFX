import { useState } from 'react';
import type { Preferences, SettingsPatch } from '@portalfx/contracts';
import { Button, Input } from '@portalfx/ui';
import { allowedUrl, exactOriginPattern } from '../browser/policy';
import { sendUiMessage } from '../browser/ui-state';

export function LeftClickSettings({
  preferences,
  pending,
  origin,
  onUpdate,
  onRefresh,
}: {
  preferences: Preferences;
  pending: boolean;
  origin?: string;
  onUpdate(patch: SettingsPatch): Promise<void>;
  onRefresh(): Promise<void>;
}) {
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const updateOrigin = async (raw: string, enabled: boolean) => {
    const url = allowedUrl(raw.trim());
    const pattern = url && exactOriginPattern(url.origin);
    if (!url || !pattern) {
      setNotice('Enter an HTTP(S) site origin.');
      return;
    }
    setBusy(true);
    try {
      if (enabled && !(await chrome.permissions.request({ origins: [pattern] }))) {
        setNotice('Permission declined. Left-click effects remain off for this site.');
        return;
      }
      await sendUiMessage({ v: 1, type: 'left-click-rule', origin: url.origin, enabled });
      if (!enabled && !preferences.arrivalOrigins.includes(url.origin))
        await chrome.permissions.remove({ origins: [pattern] });
      await onRefresh();
      setInput('');
      setNotice(
        enabled
          ? `Left-click site approved: ${url.origin}.`
          : `Left-click site removed: ${url.origin}.`,
      );
    } catch {
      setNotice('Could not update site access. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const approved = origin && preferences.leftClickOrigins.includes(origin);
  return (
    <section
      className="space-y-3 rounded-lg border border-border/70 bg-card/40 p-3"
      aria-label="Left-click transitions"
    >
      <label className="flex items-center justify-between gap-3 text-xs font-medium">
        <span>Left-click effects (experimental)</span>
        <input
          type="checkbox"
          aria-label="Enable left-click effects"
          checked={preferences.leftClickEnabled}
          disabled={pending || busy}
          onChange={(event) => void onUpdate({ leftClickEnabled: event.target.checked })}
          className="size-4 accent-primary"
        />
      </label>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        On approved sites, animate ordinary same-tab links before opening them. No screenshots.
        Modified clicks, downloads and page-handled links keep native behavior. Escape cancels.
      </p>
      {origin ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          disabled={pending || busy}
          onClick={() => void updateOrigin(origin, !approved)}
        >
          {approved ? 'Remove left-click site' : 'Allow left-click on this site'}
        </Button>
      ) : (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void updateOrigin(input, true);
          }}
        >
          <Input
            aria-label="Left-click origin"
            placeholder="https://example.com"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Button type="submit" size="sm" variant="outline" disabled={pending || busy}>
            Allow left-click site
          </Button>
        </form>
      )}
      {!origin && (
        <ul aria-label="Left-click approved origins" className="space-y-2">
          {preferences.leftClickOrigins.map((site) => (
            <li key={site} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-mono">{site}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending || busy}
                onClick={() => void updateOrigin(site, false)}
              >
                Remove left-click site
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!preferences.enabled && (
        <p className="text-xs text-muted-foreground">
          The master switch is paused. Left-click effects are inactive.
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs text-muted-foreground">
          {notice}
        </p>
      )}
    </section>
  );
}
