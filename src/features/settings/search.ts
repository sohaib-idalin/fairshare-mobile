/** Every setting as one searchable line: its name, its hint, its section and other words people use. */
export interface SettingEntry {
  label: string;
  hint?: string;
  section: string;
  words?: string;
  /** A page to open instead of scrolling to the section. */
  route?: string;
}

export const SETTINGS_INDEX: SettingEntry[] = [
  {
    label: "Account and sync",
    hint: "Sign in with Google to sync and share",
    section: "Account",
    words: "login sign in google cloud backup",
    route: "/account",
  },
  {
    label: "Theme",
    hint: "Light, dark or follow your phone",
    section: "Appearance",
    words: "dark mode light night appearance",
  },
  {
    label: "Accent colour",
    hint: "Buttons, highlights and the active tab",
    section: "Appearance",
    words: "color colour accent purple blue",
  },
  {
    label: "List density",
    hint: "Compact fits more rows on screen",
    section: "Appearance",
    words: "density compact comfortable rows spacing",
  },
  {
    label: "Your name",
    hint: "Shown to people you share with",
    section: "Preferences",
    words: "name profile",
  },
  {
    label: "Default currency",
    hint: "Used for new friends and groups",
    section: "Preferences",
    words: "money dollar euro dirham mad usd",
  },
  {
    label: "Number format",
    hint: "How amounts look",
    section: "Preferences",
    words: "decimal comma separator locale",
  },
  {
    label: "Round balances",
    hint: "Show balances in whole units, without cents",
    section: "Preferences",
    words: "cents decimals round",
  },
  {
    label: "Week starts on",
    hint: "Monday, Saturday or Sunday",
    section: "Preferences",
    words: "calendar week monday sunday saturday",
  },
  {
    label: "Show converted totals",
    hint: "Rough totals in your default currency",
    section: "Preferences",
    words: "convert exchange",
  },
  {
    label: "Exchange rates",
    hint: "Rates used for those rough totals",
    section: "Preferences",
    words: "currency rate convert",
    route: "/rates",
  },
  {
    label: "Vibration",
    hint: "A light tap on buttons and saves",
    section: "Preferences",
    words: "haptics vibrate",
  },
  {
    label: "Sounds",
    hint: "Soft sounds when you save, settle or open Add",
    section: "Preferences",
    words: "sound audio sfx beep mute",
  },
  {
    label: "This month on Home",
    hint: "A spending summary you can open",
    section: "Preferences",
    words: "insights summary home",
  },
  {
    label: "Who owes on Home",
    hint: "Counts of people who owe you and whom you owe",
    section: "Preferences",
    words: "needs attention home",
  },
  {
    label: "Categories",
    hint: "Your own categories",
    section: "Categories",
    words: "category new custom tag",
  },
  {
    label: "Cloud backups",
    hint: "Back up now, set a schedule or restore",
    section: "Data",
    words: "backup restore cloud schedule automatic",
    route: "/backups",
  },
  {
    label: "Export all data",
    hint: "Save a backup file with everything",
    section: "Data",
    words: "backup export save json",
  },
  {
    label: "Import data",
    hint: "Merge or replace from a backup file",
    section: "Data",
    words: "restore import backup",
  },
  {
    label: "Add demo data",
    hint: "A sample friend and trip to explore",
    section: "Data",
    words: "demo sample example",
  },
  {
    label: "Trash",
    hint: "Deleted items are kept for 90 days",
    section: "Data",
    words: "deleted restore undo bin",
    route: "/trash",
  },
  {
    label: "Clear groups",
    hint: "Removes every group and its expenses",
    section: "Danger zone",
    words: "delete remove",
  },
  {
    label: "Clear friends",
    hint: "Removes every friend and payment with them",
    section: "Danger zone",
    words: "delete remove",
  },
  {
    label: "Reset app",
    hint: "Back to a fresh install, settings included",
    section: "Danger zone",
    words: "reset erase wipe factory",
  },
  { label: "How FairShare works", section: "About", words: "help guide" },
  {
    label: "Privacy and public links",
    hint: "What leaves this phone, and links anyone can open",
    section: "About",
    words: "privacy data tracking public link share revoke",
    route: "/privacy",
  },
  {
    label: "Open-source licenses",
    section: "About",
    words: "license licence credits",
  },
  {
    label: "Send feedback",
    hint: "Opens your share sheet",
    section: "About",
    words: "feedback contact bug report",
  },
  { label: "Version", section: "About", words: "version about app" },
  {
    label: "What's new",
    section: "About",
    words: "whats new changelog release notes update",
  },
  {
    label: "Diagnostics",
    hint: "Storage used, free space and item counts",
    section: "About",
    words: "diagnostics storage space size database debug",
    route: "/diagnostics",
  },
];

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** The settings whose name, hint, section or other words hold every word of the query. */
export function searchSettings(
  query: string,
  index: SettingEntry[] = SETTINGS_INDEX,
): SettingEntry[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return index.filter((e) => {
    const hay = norm(
      `${e.label} ${e.hint ?? ""} ${e.section} ${e.words ?? ""}`,
    );
    return words.every((w) => hay.includes(w));
  });
}
