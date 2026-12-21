import { useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, View, type ScrollViewInstance } from "react-native";
import { shareText } from "@/platform/shareText";
import { router, type Href } from "expo-router";
import Constants from "expo-constants";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import {
  ArrowRightLeft,
  Bell,
  CalendarDays,
  Search,
  ChevronRight,
  Cloud,
  Coins,
  Download,
  Hash,
  HelpCircle,
  Languages,
  MessageSquare,
  Palette,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  User,
  Vibrate,
  Gauge,
  Volume2,
  Rows3,
  type LucideIcon,
} from "lucide-react-native";
import { TopBar } from "@/ui/TopBar";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { Pressable } from "@/ui/Pressable";
import { Segmented, Switch } from "@/ui/Controls";
import { Button } from "@/ui/Button";
import { TextField } from "@/ui/TextField";
import { CurrencySelect } from "@/ui/CurrencySelect";
import { PickerSheet } from "@/ui/PickerSheet";
import { Sheet } from "@/ui/Sheet";
import { ConfirmDialog } from "@/ui/Dialog";
import { useToast } from "@/ui/Toast";
import { useTheme } from "@/ui/theme/ThemeProvider";
import { color, palette } from "@/ui/theme/tokens";
import { categoryIcon } from "@/ui/categoryIcons";
import { cn } from "@/ui/cn";
import {
  ACCENTS,
  NUMBER_FORMATS,
  useSettings,
  type ThemePref,
} from "@/features/settings/store";
import {
  pickBackup,
  shareBackup,
  type PickedBackup,
} from "@/features/settings/backup";
import { NavRow, Row, Section, SectionLayout } from "@/ui/SettingsRows";
import { SearchField } from "@/ui/SearchField";
import { ListGroup } from "@/ui/Card";
import { searchSettings, type SettingEntry } from "@/features/settings/search";
import { isCloudConfigured } from "@/cloud/config";
import { useAuth } from "@/cloud/auth";
import { useSync } from "@/sync/status";
import { useAppData, useLiveRead } from "@/data/useData";
import { trashCount } from "@/data/select";
import { db } from "@/data/db";
import {
  clearFriends,
  clearGroups,
  importBundle,
  seedDemo,
} from "@/data/dataio";
import { NewCategorySheet } from "@/features/settings/NewCategorySheet";
import { addCustomCategory, deleteCustomCategory } from "@/data/extras";
import { resetApp } from "@/data/reset";
import { useProgressive } from "@/ui/useProgressive";
import { heldWhenHidden } from "@/ui/Freeze";

const VERSION = Constants.expoConfig?.version ?? "2.0.0";

function SettingsTab() {
  const s = useSettings();
  const data = useAppData();
  const toast = useToast();
  const [picked, setPicked] = useState<PickedBackup | null>(null);
  const [clearWhat, setClearWhat] = useState<
    null | "friends" | "groups" | "all"
  >(null);
  const [busy, setBusy] = useState<null | "export" | "import" | "demo">(null);
  const [query, setQuery] = useState("");
  const rest = useProgressive(1, 0) === 1;
  const scroll = useRef<ScrollViewInstance>(null);
  const jumpTo = useRef<string | null>(null);
  const results = searchSettings(query);

  // A section reports where it sits once it is drawn again after a search, and the page scrolls there.
  const onSectionLayout = (title: string, y: number) => {
    if (jumpTo.current !== title) return;
    jumpTo.current = null;
    scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  };
  const openResult = (e: SettingEntry) => {
    setQuery("");
    if (e.route) router.push(e.route as Href);
    else jumpTo.current = e.section;
  };

  const hasGroups = data.groups.some((g) => !g.deletedAt);
  const hasFriends = data.friends.some((f) => !f.deletedAt);
  const trashN = trashCount(data);

  const doExport = async () => {
    setBusy("export");
    try {
      await shareBackup();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not export");
    } finally {
      setBusy(null);
    }
  };

  const doPick = async () => {
    setBusy("import");
    try {
      const got = await pickBackup();
      if (got) setPicked(got);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not read that file");
    } finally {
      setBusy(null);
    }
  };

  const runImport = async (mode: "merge" | "replace") => {
    if (!picked) return;
    const { renamed } = await importBundle(picked.bundle, mode);
    setPicked(null);
    const base = mode === "merge" ? "Backup merged" : "Data replaced";
    toast(
      renamed > 0 ? `${base}. ${renamed} renamed to keep names unique` : base,
    );
  };

  return (
    <View className="flex-1 bg-bg" testID="settings-screen">
      <TopBar large title="Settings" />
      <Screen className="px-5 pt-1" scrollRef={scroll}>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search settings"
          testID="settings-search"
        />
        {query.trim() ? (
          <View className="mt-4" testID="settings-results">
            {results.length ? (
              <ListGroup>
                {results.map((e) => (
                  <NavRow
                    key={e.label}
                    icon={Search}
                    label={e.label}
                    hint={e.hint ? `${e.section} · ${e.hint}` : e.section}
                    onPress={() => openResult(e)}
                    testID={`settings-result-${e.label}`}
                  />
                ))}
              </ListGroup>
            ) : (
              <Text tone="muted" className="py-8 text-center">
                No setting matches that.
              </Text>
            )}
          </View>
        ) : (
          <SectionLayout.Provider value={onSectionLayout}>
            <View className="mt-4">
              <AccountEntry />
            </View>

            <Section title="Appearance">
              <Row
                icon={Palette}
                label="Theme"
                hint="System follows your phone"
                stack
              >
                <Segmented<ThemePref>
                  value={s.theme}
                  onChange={(theme) => s.set({ theme })}
                  options={[
                    { value: "system", label: "System" },
                    { value: "light", label: "Light" },
                    { value: "dark", label: "Dark" },
                  ]}
                />
              </Row>
              <Row
                icon={Sparkles}
                label="Accent colour"
                hint="Buttons, highlights and the active tab"
                stack
              >
                <AccentSwatches />
              </Row>
              <Row
                icon={Rows3}
                label="List density"
                hint="Compact fits more rows on screen"
                stack
              >
                <Segmented<"comfortable" | "compact">
                  value={s.density}
                  onChange={(density) => s.set({ density })}
                  options={[
                    { value: "comfortable", label: "Comfortable" },
                    { value: "compact", label: "Compact" },
                  ]}
                />
              </Row>
            </Section>

            <Section title="Preferences">
              <NameRow />
              <Row
                icon={Coins}
                label="Default currency"
                hint="Used for new friends and groups"
                stack
              >
                <CurrencySelect
                  value={s.defaultCurrency}
                  onChange={(defaultCurrency) => s.set({ defaultCurrency })}
                  testID="settings-currency"
                />
              </Row>
              <NumberFormatRow />
              <Row
                icon={Hash}
                label="Round balances"
                hint="Show balances in whole units, without cents"
              >
                <Switch
                  value={s.roundBalances}
                  onChange={(roundBalances) => s.set({ roundBalances })}
                  label="Round balances"
                />
              </Row>
              <Row icon={CalendarDays} label="Week starts on" stack>
                <Segmented<"1" | "0" | "6">
                  value={String(s.weekStart) as "1" | "0" | "6"}
                  onChange={(v) => s.set({ weekStart: Number(v) as 0 | 1 | 6 })}
                  options={[
                    { value: "1", label: "Monday" },
                    { value: "0", label: "Sunday" },
                    { value: "6", label: "Saturday" },
                  ]}
                />
              </Row>
              <Row
                icon={ArrowRightLeft}
                label="Show converted totals"
                hint="Rough totals in your default currency"
              >
                <Switch
                  value={s.convertTotals}
                  onChange={(convertTotals) => s.set({ convertTotals })}
                  label="Show converted totals"
                />
              </Row>
              <NavRow
                icon={Coins}
                label="Exchange rates"
                hint="Rates used for those rough totals"
                onPress={() => router.push("/rates")}
                testID="settings-rates"
              />
              <Row
                icon={Vibrate}
                label="Vibration"
                hint="A light tap on buttons and saves"
              >
                <Switch
                  value={s.haptics}
                  onChange={(haptics) => s.set({ haptics })}
                  label="Vibration"
                />
              </Row>
              <Row
                icon={Volume2}
                label="Sounds"
                hint="Soft sounds when you save, settle or open Add"
              >
                <Switch
                  value={s.sounds}
                  onChange={(sounds) => s.set({ sounds })}
                  label="Sounds"
                />
              </Row>
              <Row
                icon={TrendingUp}
                label="This month on Home"
                hint="A spending summary you can open"
              >
                <Switch
                  value={s.showInsights}
                  onChange={(showInsights) => s.set({ showInsights })}
                  label="This month on Home"
                />
              </Row>
              <Row
                icon={Bell}
                label="Who owes on Home"
                hint="Counts of people who owe you and whom you owe"
              >
                <Switch
                  value={s.showNeedsAttention}
                  onChange={(showNeedsAttention) =>
                    s.set({ showNeedsAttention })
                  }
                  label="Who owes on Home"
                />
              </Row>
            </Section>

            {/* The sections below the first screenful are drawn a moment later,
                so the tab opens without waiting for all of them. */}
            {rest ? (
            <>
            <Section title="Categories">
              <CustomCategories />
            </Section>

            <Section title="Data">
              {isCloudConfigured() ? (
                <NavRow
                  icon={Cloud}
                  label="Cloud backups"
                  hint="Back up now, set a schedule or restore"
                  onPress={() => router.push("/backups")}
                  testID="settings-backups"
                />
              ) : null}
              <NavRow
                icon={Download}
                label="Export all data"
                hint="Save a backup file with everything"
                onPress={doExport}
                busy={busy === "export"}
                testID="settings-export"
              />
              <NavRow
                icon={Upload}
                label="Import data"
                hint="Merge or replace from a backup file"
                onPress={doPick}
                busy={busy === "import"}
                testID="settings-import"
              />
              <NavRow
                icon={Sparkles}
                label="Add demo data"
                hint="A sample friend and trip to explore"
                busy={busy === "demo"}
                testID="settings-demo"
                onPress={async () => {
                  setBusy("demo");
                  try {
                    await seedDemo(s.displayName, s.defaultCurrency);
                    toast("Demo data added");
                  } finally {
                    setBusy(null);
                  }
                }}
              />
              <NavRow
                icon={Trash2}
                label="Trash"
                hint="Deleted items are kept for 90 days"
                badge={trashN > 0 ? String(trashN) : undefined}
                onPress={() => router.push("/trash")}
                testID="settings-trash"
              />
            </Section>

            <Section title="Danger zone" danger>
              <NavRow
                icon={Trash2}
                label="Clear groups"
                hint="Removes every group and its expenses"
                disabled={!hasGroups}
                onPress={() => setClearWhat("groups")}
                testID="settings-clear-groups"
              />
              <NavRow
                icon={Trash2}
                label="Clear friends"
                hint="Removes every friend and payment with them"
                disabled={!hasFriends}
                onPress={() => setClearWhat("friends")}
                testID="settings-clear-friends"
              />
              <NavRow
                icon={Trash2}
                label="Reset app"
                hint="Back to a fresh install, settings included"
                danger
                onPress={() => setClearWhat("all")}
                testID="settings-reset"
              />
            </Section>

            <Section title="About">
              <View className="px-4 py-3.5">
                <Text weight="semibold" tone="primary">
                  FairShare {VERSION}
                </Text>
                <Text variant="caption" tone="muted" className="mt-0.5">
                  {isCloudConfigured()
                    ? "Works offline. Your data stays on this phone unless you sign in to sync it."
                    : "Works offline. Your data never leaves this phone."}
                </Text>
              </View>
              <AboutItem icon={HelpCircle} title="How FairShare works">
                Friends are for money between you and one person: lending,
                borrowing and paying back. Groups are for shared costs, like a
                trip or a flat, split however you like. Balances add both up, so
                you always see who owes whom. Export a backup now and then and
                keep it somewhere safe.
              </AboutItem>
              <NavRow
                icon={ShieldCheck}
                label="Privacy and public links"
                hint="What leaves this phone, and links anyone can open"
                onPress={() => router.push("/privacy")}
                testID="settings-privacy"
              />
              <AboutItem icon={Scale} title="Open-source licenses">
                React Native, Expo, React, Zustand, Drizzle ORM, big.js,
                date-fns and NativeWind (MIT); lucide-react-native (ISC); Bricolage Grotesque and
                Instrument Sans (SIL Open Font License). Each stays under its own license.
              </AboutItem>
              <AboutItem icon={Sparkles} title="What's new">
                {`FairShare ${VERSION} is rebuilt as a real Android app. Lists, sheets and swipes run at your phone's full speed, and everything still works offline. New in this version: sounds you can turn on, a compact list setting, a balance history line for friends and group members, picking friends from your contacts, cloud backups, public read-only links, and receipts shared straight from your gallery or other apps.`}
              </AboutItem>
              <NavRow
                icon={Gauge}
                label="Diagnostics"
                hint="Storage used, free space and item counts"
                onPress={() => router.push("/diagnostics")}
                testID="settings-diagnostics"
              />
              <NavRow
                icon={MessageSquare}
                label="Send feedback"
                hint="Opens your share sheet"
                onPress={() => {
                  void shareText(
                    `\n\n---\nFairShare ${VERSION} for ${Platform.OS === "web" ? "the web" : "Android"}`,
                    { title: "FairShare feedback" },
                  ).then((r) => {
                    if (r === "copied") toast("Copied. Paste it into an email to us.");
                  });
                }}
              />
            </Section>
            </>
            ) : null}
          </SectionLayout.Provider>
        )}
      </Screen>

      {picked ? (
        <ImportSheet
          picked={picked}
          onMerge={() => runImport("merge")}
          onReplace={() => runImport("replace")}
          onClose={() => setPicked(null)}
        />
      ) : null}

      <ConfirmDialog
        open={clearWhat !== null}
        title={
          clearWhat === "all"
            ? "Reset FairShare?"
            : clearWhat === "friends"
              ? "Clear all friends?"
              : "Clear all groups?"
        }
        body={
          clearWhat === "all"
            ? "Every friend, group, expense and receipt is deleted, and your name, currency, theme and rates go back to their defaults. The app starts again from the welcome screen."
            : "This removes the data from this phone for good. Export a backup first if you are not sure."
        }
        confirmLabel={clearWhat === "all" ? "Reset app" : "Clear"}
        danger
        typeToConfirm={clearWhat === "all" ? "DELETE" : undefined}
        onCancel={() => setClearWhat(null)}
        onConfirm={async () => {
          const what = clearWhat;
          setClearWhat(null);
          if (what === "friends") {
            await clearFriends();
            toast("Friends cleared");
          } else if (what === "groups") {
            await clearGroups();
            toast("Groups cleared");
          } else if (what === "all") {
            await resetApp();
            useSettings.getState().reload();
            router.replace("/welcome");
          }
        }}
      >
        <Button
          variant="secondary"
          size="sm"
          icon={Download}
          label="Export a backup first"
          onPress={doExport}
        />
      </ConfirmDialog>
    </View>
  );
}

function AboutItem({
  icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="min-h-14 flex-row items-center gap-3 px-4 py-3"
      >
        <Icon icon={icon} size={19} tone="muted-fg" />
        <Text weight="medium" className="flex-1">
          {title}
        </Text>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <Icon icon={ChevronRight} size={18} tone="muted-fg" />
        </View>
      </Pressable>
      {open ? (
        <Text
          variant="label"
          weight="normal"
          tone="muted"
          className="px-4 pb-4 pl-12 leading-5"
        >
          {children}
        </Text>
      ) : null}
    </View>
  );
}

function AccentSwatches() {
  const { scheme } = useTheme();
  const accent = useSettings((st) => st.accent);
  const set = useSettings((st) => st.set);
  return (
    // One row always: on a narrow screen or with large text the swatches
    // shrink and their gaps close up rather than wrap to a second line.
    <View className="flex-row items-center gap-2" accessibilityRole="radiogroup">
      {ACCENTS.map((a) => {
        const p = palette(scheme, a.value);
        const on = a.value === accent;
        return (
          <Pressable
            key={a.value}
            onPress={() => set({ accent: a.value })}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={a.label}
            testID={`accent-${a.value}`}
            className={cn(
              "aspect-square max-w-11 flex-1 items-center justify-center rounded-full border-2",
              on ? "border-fg" : "border-transparent",
            )}
          >
            <View
              className="rounded-full"
              style={{ width: "74%", height: "74%", backgroundColor: color(p, "primary") }}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

function NameRow() {
  const displayName = useSettings((st) => st.displayName);
  const set = useSettings((st) => st.set);
  const [draft, setDraft] = useState(displayName);
  const [seen, setSeen] = useState(displayName);
  if (seen !== displayName) {
    setSeen(displayName);
    setDraft(displayName);
  }
  const commit = () => {
    const next = draft.trim().slice(0, 40) || "You";
    if (next !== displayName) set({ displayName: next });
    else setDraft(next);
  };
  return (
    <Row
      icon={User}
      label="Your name"
      hint="Shown to people you share with. Here you are “You”."
      stack
    >
      <TextField
        value={draft}
        onChangeText={setDraft}
        onBlur={commit}
        onSubmitEditing={commit}
        returnKeyType="done"
        maxLength={40}
        testID="settings-name"
      />
    </Row>
  );
}

function NumberFormatRow() {
  const numberFormat = useSettings((st) => st.numberFormat);
  const set = useSettings((st) => st.set);
  const sheet = useRef<BottomSheetModal>(null);
  const label =
    NUMBER_FORMATS.find((f) => f.value === numberFormat)?.label ??
    "Auto (device)";
  const sample = (1234.5).toLocaleString(
    numberFormat === "auto" ? undefined : numberFormat,
    { minimumFractionDigits: 2 },
  );
  return (
    <>
      <Pressable
        onPress={() => sheet.current?.present()}
        accessibilityRole="button"
        accessibilityLabel={`Number format: ${label}`}
        testID="settings-number-format"
        className="min-h-16 flex-row items-center gap-3 px-4 py-3"
      >
        <Icon icon={Languages} size={19} tone="muted-fg" />
        <View className="min-w-0 flex-1">
          <Text weight="medium">Number format</Text>
          <Text variant="caption" tone="muted" className="mt-0.5">
            {label}: {sample}
          </Text>
        </View>
        <Icon icon={ChevronRight} size={18} tone="muted-fg" />
      </Pressable>
      <PickerSheet
        ref={sheet}
        title="Number format"
        value={numberFormat}
        items={NUMBER_FORMATS.map((f) => ({
          value: f.value,
          label: f.label,
          sub: (1234.5).toLocaleString(
            f.value === "auto" ? undefined : f.value,
            { minimumFractionDigits: 2 },
          ),
        }))}
        onPick={(v) => {
          set({ numberFormat: v });
          sheet.current?.dismiss();
        }}
      />
    </>
  );
}

function CustomCategories() {
  const data = useAppData();
  const toast = useToast();
  const customs = useLiveRead(
    () => db.customCategories.allSync(),
    ["customCategories"],
    "custom-categories",
  );
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<{ key: string; label: string } | null>(
    null,
  );
  const usage = (key: string) =>
    data.expenses.filter((e) => !e.deletedAt && e.category === key).length +
    data.transactions.filter((t) => !t.deletedAt && t.category === key).length;
  const uses = pending ? usage(pending.key) : 0;
  return (
    <>
      {customs.length === 0 ? (
        <Text
          variant="label"
          weight="normal"
          tone="muted"
          className="px-4 py-3.5"
        >
          No categories of your own yet. The built-in ones cover the usual
          costs.
        </Text>
      ) : null}
      {customs.map((c) => (
        <View
          key={c.key}
          className="min-h-14 flex-row items-center gap-3 px-4 py-2"
        >
          <Icon icon={categoryIcon(c.key)} size={19} tone="muted-fg" />
          <Text weight="medium" numberOfLines={1} className="flex-1">
            {c.label}
          </Text>
          <Text variant="caption" tone="muted">
            {usage(c.key)} used
          </Text>
          <Pressable
            onPress={() => setPending({ key: c.key, label: c.label })}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${c.label}`}
            testID={`category-delete-${c.label}`}
            className="h-11 w-11 items-center justify-center rounded-full"
          >
            <Icon icon={Trash2} size={17} tone="muted-fg" />
          </Pressable>
        </View>
      ))}
      <Pressable
        onPress={() => setAdding(true)}
        accessibilityRole="button"
        testID="category-new"
        className="min-h-14 flex-row items-center gap-3 px-4 py-3"
      >
        <Icon icon={Plus} size={19} tone="primary" />
        <Text weight="medium" tone="primary">
          New category
        </Text>
      </Pressable>

      {adding ? (
        <NewCategorySheet
          onClose={() => setAdding(false)}
          onSave={async (label) => {
            await addCustomCategory(label);
            toast(`Added ${label}`);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={pending !== null}
        title={`Delete ${pending?.label ?? "category"}?`}
        body={
          uses > 0
            ? `${uses} ${uses === 1 ? "entry uses" : "entries use"} it. They keep their amounts and show as Other from now on.`
            : "Nothing uses this category, so no entries change."
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (pending) await deleteCustomCategory(pending.key);
          setPending(null);
        }}
      />
    </>
  );
}

function ImportSheet({
  picked,
  onMerge,
  onReplace,
  onClose,
}: {
  picked: PickedBackup;
  onMerge: () => void;
  onReplace: () => void;
  onClose: () => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  useEffect(() => {
    sheet.current?.present();
  }, []);
  const p = picked.preview;
  const stats: [string, number][] = [
    ["Friends", p.friends],
    ["Payments", p.transactions],
    ["Groups", p.groups],
    ["Expenses", p.expenses],
  ];
  return (
    <Sheet ref={sheet} title="Import backup" onDismiss={onClose}>
      <View className="gap-4 pb-2" testID="import-sheet">
        <Text variant="label" weight="normal" tone="muted" numberOfLines={1}>
          {picked.name}
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {stats.map(([k, v]) => (
            <View
              key={k}
              className="min-w-[46%] flex-1 rounded-md bg-muted/60 px-3 py-2.5"
            >
              <Text variant="title-lg" tabular>
                {v}
              </Text>
              <Text variant="caption" tone="muted">
                {k}
              </Text>
            </View>
          ))}
        </View>
        {p.conflicts > 0 ? (
          <View className="rounded-md bg-warn-soft px-3 py-2.5">
            <Text variant="label" weight="normal" tone="warn">
              {p.conflicts} {p.conflicts === 1 ? "item is" : "items are"}{" "}
              already here. Merge keeps the newer copy of each. Replace deletes
              what is on this phone first.
            </Text>
          </View>
        ) : (
          <Text variant="label" weight="normal" tone="muted">
            Merge adds these to what you have. Replace deletes what is on this
            phone first.
          </Text>
        )}
        <View className="flex-row gap-2">
          <Button
            label="Merge"
            variant="tonal"
            className="flex-1"
            onPress={onMerge}
            testID="import-merge"
          />
          <Button
            label="Replace all"
            variant="danger"
            className="flex-1"
            onPress={onReplace}
            testID="import-replace"
          />
        </View>
      </View>
    </Sheet>
  );
}

/** The top of Settings: who is signed in, or that everything is kept on this phone. */
function AccountEntry() {
  const user = useAuth((st) => st.user);
  const syncState = useSync((st) => st.state);
  if (!isCloudConfigured()) {
    return (
      <View className="flex-row items-start gap-3 rounded-lg bg-primary-soft/40 p-4">
        <Icon icon={ShieldCheck} size={18} tone="primary" />
        <View className="min-w-0 flex-1">
          <Text weight="medium">Kept on this phone</Text>
          <Text variant="caption" tone="muted" className="mt-0.5">
            Everything is stored privately here, with no account. Export under
            Data is your backup.
          </Text>
        </View>
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => router.push("/account" as Href)}
      accessibilityRole="button"
      accessibilityLabel={user ? `Account, ${user.email}` : "Sign in to sync"}
      testID="settings-account"
      className="flex-row items-center gap-3 rounded-lg bg-primary-soft/40 p-4"
    >
      <Icon icon={user ? Cloud : ShieldCheck} size={20} tone="primary" />
      <View className="min-w-0 flex-1">
        <Text weight="medium" numberOfLines={1}>
          {user ? user.name || user.email : "Kept on this phone"}
        </Text>
        <Text
          variant="caption"
          tone="muted"
          className="mt-0.5"
          numberOfLines={2}
        >
          {user
            ? syncState === "error"
              ? "Some changes need attention"
              : syncState === "offline"
                ? "Offline. Changes sync later"
                : "Signed in. Account and sync"
            : "No account needed. Sign in with Google to sync and share"}
        </Text>
      </View>
      <Icon icon={ChevronRight} size={18} tone="muted-fg" />
    </Pressable>
  );
}

// Held as it is while another tab is open (see ui/Freeze).
export default heldWhenHidden(SettingsTab);
