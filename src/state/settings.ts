import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import Storage from 'expo-sqlite/kv-store';
import { detectDefaultCurrency } from '@/domain/currency';
import { setLocaleOverride } from '@/domain/money';

export type ThemePref = 'light' | 'dark' | 'system';
/** Row height for long lists. Compact fits about 30% more rows on a phone. */
export type DensityPref = 'comfortable' | 'compact';
export type BackupSchedule = 'hourly' | 'daily' | 'weekly' | 'manual';

/** Brand accent. Every hue stays clear of the red/green used for money. */
export type AccentPref = 'indigo' | 'ocean' | 'violet' | 'magenta' | 'graphite';

export const ACCENTS: { value: AccentPref; label: string }[] = [
  { value: 'indigo', label: 'Indigo' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'violet', label: 'Violet' },
  { value: 'magenta', label: 'Magenta' },
  { value: 'graphite', label: 'Graphite' },
];

export type NumberFormatPref = 'auto' | (string & {});

export const NUMBER_FORMATS: { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto (device)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'fr-FR', label: 'French' },
  { value: 'de-DE', label: 'German' },
  { value: 'es-ES', label: 'Spanish' },
  { value: 'ar-MA', label: 'Arabic (Morocco)' },
];

export function resolveNumberFormat(pref: NumberFormatPref): string | null {
  return pref === 'auto' ? null : pref;
}

export interface SettingsState {
  defaultCurrency: string;
  theme: ThemePref;
  accent: AccentPref;
  displayName: string;
  onboarded: boolean;
  roundBalances: boolean;
  convertTotals: boolean;
  numberFormat: NumberFormatPref;
  haptics: boolean;
  /** Soft sounds when something is saved or settled. */
  sounds: boolean;
  density: DensityPref;
  /** Fewer, shorter animations (on top of the system "remove animations"). */
  reduceMotion: boolean;
  weekStart: 0 | 1 | 6;
  /** Sync after every change while signed in (off: only "Sync now"). */
  autoSync: boolean;
  /** Push notifications on this phone (the server also needs its device row). */
  pushEnabled: boolean;
  /** How this device is named in the account's device list. */
  deviceName: string;
  rates: Record<string, string>;
  /** Currencies picked lately, newest first (for the currency picker). */
  recentCurrencies: string[];
  /** Last category used per group, so the next expense starts there. */
  lastCategory: Record<string, string>;
  /** Hidden tips and banners (by key). */
  dismissed: Record<string, boolean>;
  /** When the Activity tab was last opened (epoch ms), for the unread badge. */
  activitySeenAt: number;
  /** What "Try a demo" added, so Settings can remove just that. */
  demo: { friends: string[]; groups: string[] } | null;
  /** How the Friends and Groups lists are ordered and filtered. */
  backupSchedule: BackupSchedule;
  backupIncludeAttachments: boolean;
  showInsights: boolean;
  showNeedsAttention: boolean;
  friendsSort: ListSort;
  friendsFilter: ListFilter;
  groupsSort: ListSort;
  groupsFilter: ListFilter;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export type ListSort = 'balance' | 'name' | 'recent';
export type ListFilter = 'all' | 'owesMe' | 'iOwe';

/** Same field names and defaults as the web app's settings, where they overlap. */
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      defaultCurrency: detectDefaultCurrency(),
      theme: 'system',
      accent: 'indigo',
      displayName: 'You',
      onboarded: false,
      roundBalances: false,
      convertTotals: true,
      numberFormat: 'auto',
      haptics: true,
      sounds: true,
      density: 'comfortable',
      reduceMotion: false,
      weekStart: 1,
      autoSync: true,
      pushEnabled: false,
      deviceName: '',
      rates: {},
      recentCurrencies: [],
      lastCategory: {},
      dismissed: {},
      activitySeenAt: 0,
      demo: null,
      backupSchedule: 'daily',
      backupIncludeAttachments: false,
      showInsights: true,
      showNeedsAttention: true,
      friendsSort: 'balance',
      friendsFilter: 'all',
      groupsSort: 'recent',
      groupsFilter: 'all',
      set: (patch) => {
        if (patch.numberFormat !== undefined) setLocaleOverride(resolveNumberFormat(patch.numberFormat));
        set(patch);
      },
    }),
    {
      name: 'fairshare.settings',
      storage: createJSONStorage(() => Storage),
      partialize: ({ set: _set, ...rest }) => rest,
      onRehydrateStorage: () => (state) => {
        if (state) setLocaleOverride(resolveNumberFormat(state.numberFormat));
      },
    },
  ),
);
