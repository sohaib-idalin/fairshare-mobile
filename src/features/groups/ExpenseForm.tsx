import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { Check, ChevronDown, ChevronUp, Star } from "lucide-react-native";
import { Sheet } from "@/ui/Sheet";
import { Chip, Segmented } from "@/ui/Controls";
import { Text } from "@/ui/Text";
import { Button } from "@/ui/Button";
import { TextField } from "@/ui/TextField";
import { AmountPad } from "@/ui/AmountPad";
import { CurrencySelect } from "@/ui/CurrencySelect";
import { DateField } from "@/ui/DateField";
import { CategorySelect } from "@/ui/CategorySelect";
import { ReceiptsField } from "@/ui/ReceiptsField";
import { EditHistory } from "@/ui/EditHistory";
import { Banner } from "@/ui/Banner";
import { Avatar } from "@/ui/Avatar";
import { Pressable } from "@/ui/Pressable";
import { useToast } from "@/ui/Toast";
import { useTheme } from "@/ui/theme/ThemeProvider";
import { cn } from "@/ui/cn";
import { addExpense, updateExpense, type ExpenseInput } from "@/data/repos";
import { saveTemplate } from "@/data/extras";
import {
  loadPendingForOwner,
  reconcileAttachments,
  type PendingAttachment,
} from "@/data/attachments";
import { db } from "@/data/db";
import { useAppData, useLiveRead } from "@/data/useData";
import { usedCurrencies } from "@/data/select";
import {
  convert,
  formatMinor,
  money,
  parseAmount,
  toDecimalString,
} from "@/domain/money";
import { getCurrency } from "@/domain/currency";
import { getCategory } from "@/domain/categories";
import { rateString } from "@/domain/rates";
import { humaneDate, todayISO } from "@/lib/dates";
import { useListPref, useSettings } from "@/features/settings/store";
import type {
  Expense,
  ExpenseTemplate,
  Group,
  GroupMember,
} from "@/domain/types";
import { SplitEditor } from "./SplitEditor";
import { newSplitDraft, splitOutcome, type SplitDraft } from "./splitState";
import { sfx } from "@/lib/sound";

function safeParse(v: string | undefined, currency: string): number {
  if (!v || v.trim() === "") return 0;
  try {
    return parseAmount(v, currency);
  } catch {
    return 0;
  }
}

/** Add or edit a group expense: amount, who paid, for whom and how it's split. Opens on mount. */
export function ExpenseForm({
  group,
  members,
  editing,
  initialReceipts,
  onClose,
}: {
  group: Group;
  members: GroupMember[];
  editing?: Expense | undefined;
  /** Receipt photos to start with, such as one shared from another app. */
  initialReceipts?: PendingAttachment[];
  onClose: () => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const { c } = useTheme();
  const data = useAppData();
  const defaultCurrency = useSettings((s) => s.defaultCurrency);
  const rates = useSettings((s) => s.rates);
  const haptics = useSettings((s) => s.haptics);
  const [lastCat, setLastCat] = useListPref<string>(
    `lastCat.${group.id}`,
    "restaurant",
  );
  const youId =
    members.find((m) => m.kind === "you")?.id ?? members[0]?.id ?? "";

  const [type, setType] = useState<Expense["type"]>(editing?.type ?? "expense");
  const [currency, setCurrency] = useState(editing?.currency ?? group.currency);
  const [total, setTotal] = useState<number | null>(
    editing?.amountMinor ?? null,
  );
  const [amountKey, setAmountKey] = useState(0);
  const [seed, setSeed] = useState<number | undefined>(editing?.amountMinor);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [category, setCategory] = useState(editing?.category ?? lastCat);
  const [date, setDate] = useState(editing?.occurredOn ?? todayISO());
  const [note, setNote] = useState(editing?.note ?? "");
  const [participants, setParticipants] = useState<Set<string>>(
    () =>
      new Set(
        editing
          ? editing.splits.map((s) => s.memberId)
          : members.map((m) => m.id),
      ),
  );
  const [payerMode, setPayerMode] = useState<"single" | "multiple">(
    editing && editing.payers.length > 1 ? "multiple" : "single",
  );
  const [singlePayer, setSinglePayer] = useState(
    editing && editing.payers.length === 1
      ? editing.payers[0]!.memberId
      : youId,
  );
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>(
    () =>
      editing
        ? Object.fromEntries(
            editing.payers.map((p) => [
              p.memberId,
              toDecimalString(p.amountMinor, editing.currency),
            ]),
          )
        : {},
  );
  const [draft, setDraft] = useState<SplitDraft>(() =>
    newSplitDraft(
      editing?.splitMethod ?? "equal",
      editing
        ? Object.fromEntries(
            editing.splits.map((s) => [s.memberId, s.shareMinor]),
          )
        : undefined,
      editing?.currency,
    ),
  );
  const [rateInput, setRateInput] = useState(editing?.rate?.rate ?? "");
  const [attachments, setAttachments] = useState<PendingAttachment[]>(
    () => initialReceipts ?? [],
  );
  const [details, setDetails] = useState(
    !!editing && !!(editing.title || editing.note),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sheet.current?.present();
  }, []);
  useEffect(() => {
    let alive = true;
    if (editing)
      void loadPendingForOwner("expense", editing.id).then(
        (a) => alive && setAttachments(a),
      );
    return () => {
      alive = false;
    };
  }, [editing]);

  const templates = useLiveRead(
    () =>
      db.expenseTemplates
        .where("groupId")
        .equals(group.id)
        .allSync() as ExpenseTemplate[],
    ["expenseTemplates"],
    group.id,
  );

  const meta = getCurrency(currency);
  const foreign = currency !== group.currency;
  const suggestedRate =
    rateString(currency, group.currency, defaultCurrency, rates) ?? "";
  const effectiveRate = rateInput.trim().replace(",", ".") || suggestedRate;
  const rateNum = Number(effectiveRate);
  const rateValid = !foreign || (Number.isFinite(rateNum) && rateNum > 0);
  const converted =
    foreign && rateValid && total != null
      ? convert(money(total, currency), group.currency, effectiveRate)
      : null;

  const participantMembers = members.filter((m) => participants.has(m.id));
  const outcome = splitOutcome(
    draft,
    total ?? 0,
    participantMembers.map((m) => m.id),
    currency,
    (id) => members.find((m) => m.id === id)?.defaultWeight ?? 1,
  );
  const shares = outcome.shares;

  const payers =
    total == null
      ? []
      : payerMode === "single"
        ? [{ memberId: singlePayer, amountMinor: total }]
        : members
            .map((m) => ({
              memberId: m.id,
              amountMinor: safeParse(payerAmounts[m.id], currency),
            }))
            .filter((p) => p.amountMinor > 0);
  const payerSum = payers.reduce((s, p) => s + p.amountMinor, 0);
  const payersValid = total != null && payerSum === total;
  const valid =
    total != null &&
    total > 0 &&
    participants.size > 0 &&
    payersValid &&
    shares != null &&
    rateValid;

  const duplicateOf =
    !editing && total != null && total > 0
      ? data.expenses.find(
          (x) =>
            !x.deletedAt &&
            x.groupId === group.id &&
            x.amountMinor === total &&
            x.currency === currency &&
            x.occurredOn === date &&
            x.type === type,
        )
      : undefined;

  const applyTemplate = (t: ExpenseTemplate) => {
    const ids = new Set(members.map((m) => m.id));
    if (t.amountMinor != null) {
      setSeed(t.amountMinor);
      setTotal(t.amountMinor);
      setAmountKey((k) => k + 1);
    }
    setTitle(t.title ?? "");
    if (t.category) setCategory(t.category);
    setDraft(
      newSplitDraft(
        t.splitMethod,
        Object.fromEntries(t.splits.map((s) => [s.memberId, s.shareMinor])),
        currency,
      ),
    );
    const parts = t.splits.map((s) => s.memberId).filter((id) => ids.has(id));
    setParticipants(new Set(parts.length ? parts : members.map((m) => m.id)));
    const valid = t.payers.filter((p) => ids.has(p.memberId));
    if (valid.length > 1) {
      setPayerMode("multiple");
      setPayerAmounts(
        Object.fromEntries(
          valid.map((p) => [
            p.memberId,
            toDecimalString(p.amountMinor, currency),
          ]),
        ),
      );
    } else {
      setPayerMode("single");
      if (valid[0]) setSinglePayer(valid[0].memberId);
    }
    toast(`Filled in from “${t.name}”`);
  };

  const asTemplate = async () => {
    if (total == null || !shares) return;
    await saveTemplate({
      groupId: group.id,
      name: title.trim() || getCategory(category).label,
      splitMethod: draft.method,
      payers,
      splits: participantMembers.map((m) => ({
        memberId: m.id,
        shareMinor: shares[m.id] ?? 0,
      })),
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(category ? { category } : {}),
      amountMinor: total,
    });
    toast("Saved as a template. It shows at the top next time.");
  };

  const save = async () => {
    if (!valid || total == null || !shares || saving) return;
    setSaving(true);
    setLastCat(category);
    const payload: ExpenseInput = {
      groupId: group.id,
      type,
      occurredOn: date,
      currency,
      amountMinor: total,
      splitMethod: draft.method,
      payers,
      splits: participantMembers.map((m) => ({
        memberId: m.id,
        shareMinor: shares[m.id] ?? 0,
      })),
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(category ? { category } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(foreign && rateValid
        ? {
            rate: {
              base: currency,
              quote: group.currency,
              rate: effectiveRate,
              source: rateInput.trim()
                ? ("manual" as const)
                : ("snapshot" as const),
              fetchedAt: new Date().toISOString(),
            },
          }
        : {}),
    } as ExpenseInput;
    try {
      if (editing) {
        await updateExpense(editing.id, payload);
        await reconcileAttachments("expense", editing.id, attachments);
        toast("Expense updated");
      } else {
        const created = await addExpense(payload);
        await reconcileAttachments("expense", created.id, attachments);
        toast("Expense added");
      }
      sfx.tap();
      if (haptics)
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      sheet.current?.dismiss();
    } finally {
      setSaving(false);
    }
  };

  const toggleParticipant = (id: string) =>
    setParticipants((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const isTransfer = type === "transfer";

  return (
    <Sheet
      ref={sheet}
      title={
        editing
          ? isTransfer
            ? "Edit settlement"
            : "Edit expense"
          : `Add to ${group.name}`
      }
      onDismiss={onClose}
    >
      <View className="gap-5">
        {duplicateOf ? (
          <Banner
            message={`${group.name} already has ${formatMinor(duplicateOf.amountMinor, duplicateOf.currency)} on ${humaneDate(duplicateOf.occurredOn)}${duplicateOf.title ? ` (“${duplicateOf.title}”)` : ""}. You can still add this one.`}
          />
        ) : null}

        {!isTransfer ? (
          <Segmented
            value={type}
            onChange={setType}
            options={[
              { value: "expense", label: "Expense" },
              { value: "income", label: "Income or refund" },
            ]}
          />
        ) : null}

        {!editing && templates.length > 0 ? (
          <View className="gap-2">
            <Text variant="label" tone="muted">
              Templates
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {templates.map((t) => (
                <Chip
                  key={t.id}
                  label={t.name}
                  icon={Star}
                  onPress={() => applyTemplate(t)}
                />
              ))}
            </View>
          </View>
        ) : null}

        <AmountPad
          key={amountKey}
          currency={currency}
          initialMinor={seed}
          onChange={setTotal}
        />

        <View className="gap-1.5">
          <CurrencySelect
            label="Currency"
            value={currency}
            onChange={setCurrency}
            recent={usedCurrencies(data)}
          />
          <Text variant="caption" tone="muted">
            {foreign
              ? `The group's currency is ${group.currency}.`
              : "Same as the group."}
          </Text>
        </View>

        {foreign ? (
          <View className="gap-2 rounded-md border border-border/50 bg-muted/40 p-3">
            <View className="flex-row items-center justify-between">
              <Text weight="semibold">Exchange rate</Text>
              {rateInput.trim() ? (
                <Pressable
                  onPress={() => setRateInput("")}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <Text variant="label" weight="semibold" tone="primary">
                    Use today&apos;s rate
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View className="flex-row items-center gap-2">
              <Text tone="muted">1 {currency} =</Text>
              <BottomSheetTextInput
                value={rateInput}
                onChangeText={setRateInput}
                placeholder={
                  suggestedRate
                    ? Number(suggestedRate)
                        .toPrecision(6)
                        .replace(/\.?0+$/, "")
                    : "0.0"
                }
                placeholderTextColor={c("muted-fg")}
                keyboardType="decimal-pad"
                accessibilityLabel={`Rate from ${currency} to ${group.currency}`}
                className="h-11 w-32 rounded-sm bg-surface px-2 text-right font-sans text-body text-fg"
                style={{ paddingVertical: 0, fontVariant: ["tabular-nums"] }}
              />
              <Text tone="muted">{group.currency}</Text>
            </View>
            <Text variant="caption" tone={rateValid ? "muted" : "debt"}>
              {rateValid
                ? `${converted ? `About ${formatMinor(converted.minor, group.currency)} in the group's currency. ` : ""}Balances stay in ${currency}; the rate is kept for rough totals.`
                : "Enter a rate greater than zero."}
            </Text>
          </View>
        ) : null}

        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text weight="semibold">Paid by</Text>
            <Pressable
              onPress={() =>
                setPayerMode((m) => (m === "single" ? "multiple" : "single"))
              }
              hitSlop={10}
              accessibilityRole="button"
              testID="expense-payer-mode"
            >
              <Text variant="label" weight="semibold" tone="primary">
                {payerMode === "single"
                  ? "Several people paid"
                  : "One person paid"}
              </Text>
            </Pressable>
          </View>
          {payerMode === "single" ? (
            <View className="flex-row flex-wrap gap-2">
              {members.map((m) => (
                <PersonChip
                  key={m.id}
                  name={m.displayName}
                  selected={singlePayer === m.id}
                  onPress={() => setSinglePayer(m.id)}
                  testID={`payer-${m.displayName}`}
                />
              ))}
            </View>
          ) : (
            <View className="gap-1.5">
              {members.map((m) => (
                <View
                  key={m.id}
                  className="min-h-[52px] flex-row items-center gap-3 rounded-md border border-border/50 bg-surface px-3"
                >
                  <Avatar name={m.displayName} size={28} />
                  <Text className="min-w-0 flex-1" numberOfLines={1}>
                    {m.displayName}
                  </Text>
                  <View className="h-11 w-32 flex-row items-center gap-1 rounded-sm bg-muted px-2">
                    <Text variant="caption" tone="muted">
                      {meta.symbol ?? meta.code}
                    </Text>
                    <BottomSheetTextInput
                      value={payerAmounts[m.id] ?? ""}
                      onChangeText={(t) =>
                        setPayerAmounts((s) => ({
                          ...s,
                          [m.id]: t.replace(/[^0-9.,]/g, ""),
                        }))
                      }
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={c("muted-fg")}
                      accessibilityLabel={`${m.displayName} paid`}
                      className="h-11 flex-1 text-right font-sans text-body text-fg"
                      style={{
                        paddingVertical: 0,
                        fontVariant: ["tabular-nums"],
                      }}
                    />
                  </View>
                </View>
              ))}
              <Text variant="caption" tone={payersValid ? "credit" : "debt"}>
                {`Paid ${formatMinor(payerSum, currency, undefined, { signDisplay: "never" })}${total != null ? ` of ${formatMinor(total, currency, undefined, { signDisplay: "never" })}` : ""}`}
              </Text>
            </View>
          )}
        </View>

        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text weight="semibold">For whom</Text>
            <View className="flex-row gap-4">
              <Pressable
                onPress={() =>
                  setParticipants(new Set(members.map((m) => m.id)))
                }
                hitSlop={10}
                accessibilityRole="button"
              >
                <Text variant="label" weight="semibold" tone="primary">
                  Everyone
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setParticipants(new Set())}
                hitSlop={10}
                accessibilityRole="button"
              >
                <Text variant="label" weight="semibold" tone="muted">
                  No one
                </Text>
              </Pressable>
            </View>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {members.map((m) => (
              <PersonChip
                key={m.id}
                name={m.displayName}
                selected={participants.has(m.id)}
                onPress={() => toggleParticipant(m.id)}
                check
                testID={`for-${m.displayName}`}
              />
            ))}
          </View>
        </View>

        {total != null && total > 0 && participantMembers.length > 0 ? (
          <View className="gap-2.5">
            <Text weight="semibold">Split</Text>
            <SplitEditor
              draft={draft}
              onChange={setDraft}
              participants={participantMembers}
              outcome={outcome}
              total={total}
              currency={currency}
            />
          </View>
        ) : null}

        <Pressable
          onPress={() => setDetails((v) => !v)}
          accessibilityRole="button"
          hitSlop={8}
          className="flex-row items-center gap-1.5 self-start"
          testID="expense-details"
        >
          <Text weight="semibold" tone="primary">
            {details ? "Hide details" : "Title, category, date and note"}
          </Text>
          {details ? (
            <ChevronUp size={18} color={c("primary")} />
          ) : (
            <ChevronDown size={18} color={c("primary")} />
          )}
        </Pressable>
        {details ? (
          <View className="gap-4">
            <TextField
              inSheet
              label="Title"
              value={title}
              onChangeText={(t) => setTitle(t.slice(0, 80))}
              placeholder="e.g. Dinner at Jemaa"
              testID="expense-title"
            />
            <CategorySelect value={category} onChange={setCategory} />
            <DateField value={date} onChange={setDate} />
            <TextField
              inSheet
              label="Note"
              hint="Optional"
              value={note}
              onChangeText={(t) => setNote(t.slice(0, 500))}
              placeholder="Anything to remember"
              multiline
            />
            <Pressable
              onPress={() => void asTemplate()}
              disabled={!valid}
              accessibilityRole="button"
              hitSlop={8}
              className={cn(
                "flex-row items-center gap-1.5 self-start",
                !valid && "opacity-40",
              )}
            >
              <Star size={16} color={c("primary")} />
              <Text variant="label" weight="semibold" tone="primary">
                Save as a template
              </Text>
            </Pressable>
          </View>
        ) : null}

        <ReceiptsField value={attachments} onChange={setAttachments} />
        {editing ? (
          <EditHistory entityType="expense" entityId={editing.id} />
        ) : null}

        <View className="flex-row gap-3 pt-1">
          <Button
            label="Cancel"
            variant="ghost"
            className="flex-1"
            onPress={() => sheet.current?.dismiss()}
          />
          <Button
            label={
              duplicateOf ? "Add anyway" : editing ? "Save" : "Add expense"
            }
            className="flex-1"
            loading={saving}
            disabled={!valid}
            onPress={() => void save()}
            testID="expense-save"
          />
        </View>
      </View>
    </Sheet>
  );
}

function PersonChip({
  name,
  selected,
  onPress,
  check,
  testID,
}: {
  name: string;
  selected: boolean;
  onPress: () => void;
  check?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={check ? "checkbox" : "radio"}
      accessibilityState={check ? { checked: selected } : { selected }}
      accessibilityLabel={name}
      hitSlop={4}
      testID={testID}
      className={cn(
        "h-10 flex-row items-center gap-1.5 rounded-full border pl-1 pr-3",
        selected
          ? "border-primary bg-primary-soft"
          : "border-border bg-surface",
      )}
    >
      <Avatar name={name} size={28} />
      <Text
        variant="label"
        weight="semibold"
        tone={selected ? "primary" : "fg"}
      >
        {name}
      </Text>
      {check && selected ? (
        <Check size={14} color={c("primary")} strokeWidth={3} />
      ) : null}
    </Pressable>
  );
}
