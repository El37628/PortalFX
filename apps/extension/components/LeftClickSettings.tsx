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
          const snap = stored['leftClickSnapshots'] === true;
          setSnapshotPreference(snap);
          setAllSitesPreference(
            stored['leftClickAllSites'] !== undefined ? stored['leftClickAllSites'] === true : snap,
          );
        })
        .catch(() => {
          setSnapshotPreference(false);
          setAllSitesPreference(false);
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
      setNotice('Could not revoke all-sites permission. Check Chrome site access.');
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
        {snapshotAllowed
          ? 'On approved sites, captures a visible snapshot of ordinary same-tab links before opening them. Escape cancels.'
          : 'On approved sites, animate ordinary same-tab links before opening them. Uses procedural mode unless left-click snapshots are allowed. Escape cancels.'}
      </p>
      <label className="flex items-center justify-between gap-3 text-xs font-medium">
        <span>All websites &amp; URL path changes</span>
        <input
          type="checkbox"
          aria-label="Enable left-click on all websites"
          checked={allSitesAllowed}
          disabled={pending || busy}
          onChange={(event) => void toggleAllSites(event.target.checked)}
          className="size-4 accent-primary"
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
