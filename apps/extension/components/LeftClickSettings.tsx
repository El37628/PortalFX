import { useEffect, useState } from 'react';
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
  const [snapshotPermission, setSnapshotPermission] = useState(false);
  const [snapshotPreference, setSnapshotPreference] = useState(false);
  const [allSitesPreference, setAllSitesPreference] = useState(false);
  useEffect(() => {
    const syncSnapshotState = () => {
      void chrome.permissions
        .contains({ origins: ['<all_urls>'] })
        .then((allowed) => setSnapshotPermission(allowed))
        .catch(() => setSnapshotPermission(false));
      void chrome.storage.local
        .get(['leftClickSnapshots', 'leftClickAllSites'])
        .then((stored) => {
          setSnapshotPreference(stored['leftClickSnapshots'] === true);
          setAllSitesPreference(stored['leftClickAllSites'] !== false);
        })
        .catch(() => {
          setSnapshotPreference(false);
          setAllSitesPreference(true);
        });
    };
    syncSnapshotState();
    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== 'local') return;
      if (changes['leftClickSnapshots'])
        setSnapshotPreference(changes['leftClickSnapshots'].newValue === true);
      if (changes['leftClickAllSites'])
        setAllSitesPreference(changes['leftClickAllSites'].newValue === true);
    };
    chrome.permissions.onAdded.addListener(syncSnapshotState);
    chrome.permissions.onRemoved.addListener(syncSnapshotState);
    chrome.storage.onChanged.addListener(onStorageChange);
    return () => {
      chrome.permissions.onAdded.removeListener(syncSnapshotState);
      chrome.permissions.onRemoved.removeListener(syncSnapshotState);
      chrome.storage.onChanged.removeListener(onStorageChange);
    };
  }, []);
  const snapshotAllowed = snapshotPermission && snapshotPreference;
  const allSitesAllowed = snapshotPermission && allSitesPreference;
  const toggleAllSites = async (enabled: boolean) => {
    setBusy(true);
    try {
      if (!enabled) {
        await chrome.storage.local.set({ leftClickAllSites: false });
        setAllSitesPreference(false);
        await sendUiMessage({ v: 1, type: 'reconcile' });
        setNotice('All-websites left-click disabled. Approved site rules still apply.');
      } else {
        const granted =
          snapshotPermission || (await chrome.permissions.request({ origins: ['<all_urls>'] }));
        setSnapshotPermission(granted);
        if (granted) {
          await chrome.storage.local.set({ leftClickAllSites: true });
          setAllSitesPreference(true);
          if (!preferences.leftClickEnabled) await onUpdate({ leftClickEnabled: true });
          await sendUiMessage({ v: 1, type: 'reconcile' });
        }
        setNotice(
          granted
            ? 'Left-click & URL-path transitions active on all non-excluded websites.'
            : 'All-sites permission declined. Site-by-site rules still apply.',
        );
      }
    } catch {
      setNotice('Could not update all-websites setting. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const toggleSnapshots = async () => {
    setBusy(true);
    try {
      if (snapshotAllowed) {
        await chrome.storage.local.set({ leftClickSnapshots: false });
        setSnapshotPreference(false);
        if (
          !allSitesPreference &&
          preferences.leftClickOrigins.length === 0 &&
          preferences.arrivalOrigins.length === 0
        ) {
          await chrome.permissions.remove({ origins: ['<all_urls>'] });
          setSnapshotPermission(false);
        }
        await sendUiMessage({ v: 1, type: 'reconcile' });
        setNotice('Left-click snapshots disabled. Procedural transitions remain active.');
      } else {
        const granted =
          snapshotPermission || (await chrome.permissions.request({ origins: ['<all_urls>'] }));
        setSnapshotPermission(granted);
        if (granted) {
          await chrome.storage.local.set({
            leftClickSnapshots: true,
            leftClickAllSites: true,
          });
          setSnapshotPreference(true);
          setAllSitesPreference(true);
          if (!preferences.leftClickEnabled) await onUpdate({ leftClickEnabled: true });
          await sendUiMessage({ v: 1, type: 'reconcile' });
        }
        setNotice(
          granted
            ? 'Left-click page snapshots enabled.'
            : 'Snapshot permission declined. Left-click transitions will use procedural mode.',
        );
      }
    } catch {
      setNotice('Could not update left-click snapshot permission. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const revokeAllUrls = async () => {
    setBusy(true);
    try {
      await chrome.storage.local.set({ leftClickSnapshots: false, leftClickAllSites: false });
      await chrome.permissions.remove({ origins: ['<all_urls>'] });
      setSnapshotPreference(false);
      setAllSitesPreference(false);
      setSnapshotPermission(false);
      await sendUiMessage({ v: 1, type: 'reconcile' });
      setNotice('All-sites permission removed. Re-approve individual sites as needed.');
    } catch {
      setNotice('Could not revoke all-sites permission. Check your browser site access.');
    } finally {
      setBusy(false);
    }
  };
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
  return (
    <section
      className="pfx-inset-well space-y-3 rounded-xl border border-border/80 p-3.5"
      aria-label="Left-click transitions"
    >
      <label className="flex cursor-pointer items-center justify-between gap-3 text-xs font-medium text-foreground">
        <span>Animate links automatically</span>
        <input
          type="checkbox"
          aria-label="Enable left-click effects"
          checked={preferences.leftClickEnabled}
          disabled={pending || busy}
          onChange={(event) => void onUpdate({ leftClickEnabled: event.target.checked })}
        />
      </label>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {allSitesAllowed
          ? 'Active automatically across websites (use Disable on a site if you want a page left untouched). Press Esc to cancel.'
          : 'Turn on "Work on all websites" below to play transitions when clicking links or moving forward and back. Press Esc to cancel.'}
      </p>
      <label className="flex cursor-pointer items-center justify-between gap-3 text-xs font-medium text-foreground">
        <span>Work on all websites</span>
        <input
          type="checkbox"
          aria-label="Enable left-click on all websites"
          checked={allSitesAllowed}
          disabled={pending || busy}
          onChange={(event) => void toggleAllSites(event.target.checked)}
        />
      </label>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-full"
        disabled={pending || busy}
        onClick={() => void toggleSnapshots()}
      >
        {snapshotAllowed ? 'Disable left-click snapshots' : 'Allow left-click snapshots'}
      </Button>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Optional: blends the clicked page frame smoothly into the outgoing transition (kept in
        memory only).
      </p>
      {snapshotPermission && !snapshotPreference && !allSitesPreference && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="w-full text-[11px]"
          disabled={pending || busy}
          onClick={() => void revokeAllUrls()}
        >
          Revoke all-sites permission
        </Button>
      )}
      {!origin && (
        <details
          data-testid="left-click-origins-details"
          open={preferences.leftClickOrigins.length > 0 ? true : undefined}
          className="rounded-lg border border-border/70 bg-background/30 p-2.5"
        >
          <summary className="cursor-pointer select-none text-[11px] font-medium text-muted-foreground hover:text-foreground">
            Or allow specific websites one by one ({preferences.leftClickOrigins.length})
          </summary>
          <div className="mt-2.5 space-y-2.5">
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
                className="min-w-[160px] flex-1"
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={pending || busy}
                className="min-h-10"
              >
                Allow left-click site
              </Button>
            </form>
            <ul aria-label="Left-click approved origins" className="space-y-2">
              {preferences.leftClickOrigins.map((site) => (
                <li
                  key={site}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/45 px-2.5 py-1.5 text-xs"
                >
                  <span className="min-w-0 truncate font-mono text-foreground">{site}</span>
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
          </div>
        </details>
      )}
      {!preferences.enabled && (
        <p className="text-xs text-muted-foreground">
          PortalFX is currently paused. Turn it back on to play link transitions.
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs text-primary">
          {notice}
        </p>
      )}
    </section>
  );
}
