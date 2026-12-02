"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  DEFAULT_CHUNK_SIZE_BYTES,
  type TransferHistoryEntry,
  type UserSettings,
} from "@swiftdrop/shared";

interface PreferencesState {
  settings: UserSettings;
  history: TransferHistoryEntry[];
  updateSettings: (patch: Partial<UserSettings>) => void;
  addHistoryEntry: (entry: TransferHistoryEntry) => void;
  clearHistory: () => void;
}

const DEFAULT_SETTINGS: UserSettings = {
  deviceName: "",
  chunkSizeBytes: DEFAULT_CHUNK_SIZE_BYTES,
  iceTransportPolicy: "all",
  preferFileSystemAccess: true,
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      history: [],
      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
        })),
      addHistoryEntry: (entry) =>
        set((state) => ({
          history: [entry, ...state.history].slice(0, 100),
        })),
      clearHistory: () => set({ history: [] }),
    }),
    {
      name: "swiftdrop-preferences-v1",
      // Persist only user settings and metadata-only history (never file contents).
      partialize: (state) => ({
        settings: state.settings,
        history: state.history,
      }),
    }
  )
);
