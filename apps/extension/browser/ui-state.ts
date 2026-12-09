import { create } from 'zustand';
import {
  applyPreferencesPatch,
  defaults,
  parseEffectParams,
  statusResponseSchema,
  workerMessageSchema,
  type ActiveTabStatus,
  type EffectId,
  type Preferences,
  type SettingsPatch,
  type WorkerMessage,
} from '@portalfx/contracts';

export async function sendUiMessage(message: WorkerMessage) {
  const request = workerMessageSchema.parse(message);
  const raw: unknown = await chrome.runtime.sendMessage(request);
  return statusResponseSchema.parse(raw);
}

interface UiState {
  preferences: Preferences;
  diagnostics: unknown;
  activeTab: ActiveTabStatus | undefined;
  pending: boolean;
  error: string | null;
  refresh(): Promise<void>;
  update(patch: SettingsPatch): Promise<void>;
  setCurrentSiteExcluded(excluded: boolean): Promise<void>;
  resetEffectParameters(effectId: EffectId): Promise<void>;
}
export const useExtensionState = create<UiState>((set, get) => ({
  preferences: structuredClone(defaults),
  diagnostics: { outcome: 'idle' },
  activeTab: undefined,
  pending: true,
  error: null,
  async refresh() {
    set({ pending: true });
    try {
      const response = await sendUiMessage({ v: 1, type: 'status' });
      set({
        preferences: response.preferences,
        diagnostics: response.lastResult,
        activeTab: response.activeTab,
        pending: false,
        error: null,
      });
    } catch {
      set({
        pending: false,
        error: 'Settings are unavailable. Reopen this page or check Chrome site access.',
      });
    }
  },
  async update(patch) {
    const previous = get().preferences;
    set({ preferences: applyPreferencesPatch(previous, patch), pending: true, error: null });
    try {
      const response = await sendUiMessage({ v: 1, type: 'settings', patch });
      set({
        preferences: response.preferences,
        diagnostics: response.lastResult,
        activeTab: response.activeTab ?? get().activeTab,
        pending: false,
      });
    } catch {
      set({
        preferences: previous,
        pending: false,
        error: 'The change could not be saved. Refresh and try again.',
      });
    }
  },
  async setCurrentSiteExcluded(excluded) {
    set({ pending: true, error: null });
    try {
      const response = await sendUiMessage({
        v: 1,
        type: 'set-current-site-excluded',
        excluded,
      });
      set({
        preferences: response.preferences,
        diagnostics: response.lastResult,
        activeTab: response.activeTab,
        pending: false,
      });
    } catch {
      set({
        pending: false,
        error: 'Could not update exclusion for the active site.',
      });
    }
  },
  async resetEffectParameters(effectId) {
    await get().update({
      effectParameters: { [effectId]: parseEffectParams(effectId, {}) },
    });
  },
}));

// Called only by extension UI entrypoints; the worker remains the write authority.
export function connectUiState(): () => void {
  void useExtensionState.getState().refresh();
  const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
    if (area === 'local' && changes.preferences) void useExtensionState.getState().refresh();
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
