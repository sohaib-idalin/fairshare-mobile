import { create } from 'zustand';
import { detectDefaultCurrency } from '@/domain/currency';
import { setLocaleOverride } from '@/domain/money';
import { setDisplayNameProvider } from '@/data/envelope';
import { db } from '@/data/db';
import type { Accent } from '@/ui/theme/tokens';

export type ThemePref = 'light' | 'dark' | 'system';
export type DensityPref = 'comfortable' | 'compact';
export type BackupSchedule = 'hourly' | 'daily' | 'weekly' | 'manual';

export const ACCENTS: { value: Accent; label: string }[] = [
  { value: 'indigo', label: 'Majorelle' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'violet', label: 'Violet' },
  { value: 'magenta', label: 'Magenta' },
  { value: 'graphite', label: 'Graphite' },
];

export const NUMBER_FORMATS: { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto (device)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'fr-FR', label: 'French' },
  { value: 'de-DE', label: 'German' },
  { value: 'es-ES', label: 'Spanish' },
  { value: 'ar-MA', label: 'Arabic (Morocco)' },
];

/** The web app's settings, minus the desktop-only ones. */
export interface Settings {
  defaultCurrency: string;
  theme: ThemePref;
  accent: Accent;
  density: DensityPref;
  displayName: string;
  onboarded: boolean;
  roundBalances: boolean;
  convertTotals: boolean;
  numberFormat: string;
  sounds: boolean;
  haptics: boolean;
  showInsights: boolean;
  showNeedsAttention: boolean;
  weekStart: 0 | 1 | 6;
  rates: Record<string, string>;
  autoSync: boolean;
  deviceName: string;
  /** Sort and filter choices on list screens, by key ("friends.sort"). */
  lists: Record<string, string>;
  /** How often a cloud backup runs on its own, after a sync, when something changed. */
  backupSchedule: BackupSchedule;
  backupIncludeAttachments: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  defaultCurrency: 'USD',
  theme: 'system',
  accent: 'indigo',
  density: 'comfortable',
  displayName: 'You',
  onboarded: false,
  roundBalances: false,
  convertTotals: true,
  numberFormat: 'auto',
  sounds: false,
  haptics: true,
  showInsights: true,
  showNeedsAttention: true,
  weekStart: 1,
  rates: {},
  autoSync: true,
  deviceName: '',
  lists: {},
  backupSchedule: 'daily',
  backupIncludeAttachments: false,
};

const KEY = 'settings';

type SettingsState = Settings & { set: (patch: Partial<Settings>) => void; reload: () => void };

function load(): Settings {
  let saved: Partial<Settings> = {};
  try {
    const row = db.meta.getSync(KEY);
    if (row && typeof row.value === 'object' && row.value) saved = row.value as Partial<Settings>;
  } catch {
    /* database not open (tests): defaults */
  }
  return { ...DEFAULT_SETTINGS, defaultCurrency: detectDefaultCurrency(), ...saved };
}

function apply(s: Settings) {
  setLocaleOverride(s.numberFormat === 'auto' ? null : s.numberFormat);
}

function pick(s: SettingsState): Settings {
  const out = {} as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_SETTINGS)) out[k] = (s as unknown as Record<string, unknown>)[k];
  return out as unknown as Settings;
}

/**
 * Settings, saved in the database's meta table so they live and die with the
 * data (a reset clears both). Read once at start, written on every change.
 */
export const useSettings = create<SettingsState>()((set, get) => ({
  ...DEFAULT_SETTINGS,
  set: (patch) => {
    set(patch);
    const next = pick(get());
    apply(next);
    db.meta.putSync({ key: KEY, value: next });
  },
  reload: () => {
    const s = load();
    apply(s);
    set(s);
  },
}));

/** Call once after the database opens. */
export function initSettings(): void {
  useSettings.getState().reload();
  setDisplayNameProvider(() => useSettings.getState().displayName || 'You');
}

/** A list screen's remembered choice, such as its sort order. */
export function useListPref<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const value = useSettings((s) => s.lists[key]) as T | undefined;
  const set = useSettings((s) => s.set);
  return [value ?? fallback, (v: T) => set({ lists: { ...useSettings.getState().lists, [key]: v } })];
}
