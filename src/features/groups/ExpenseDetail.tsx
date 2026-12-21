import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { Copy, Pencil, Trash2 } from "lucide-react-native";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { Button } from "@/ui/Button";
import { Avatar } from "@/ui/Avatar";
import { Money } from "@/ui/Money";
import { Icon } from "@/ui/Icon";
import { Badge } from "@/ui/Controls";
import { ReceiptsField } from "@/ui/ReceiptsField";
import { EditHistory } from "@/ui/EditHistory";
import { ExpenseComments } from "@/features/cloud/ExpenseComments";
import { useToast } from "@/ui/Toast";
import { categoryIcon } from "@/ui/categoryIcons";
import { addExpense, deleteExpense, restoreExpense } from "@/data/repos";
import {
  loadPendingForOwner,
  type PendingAttachment,
} from "@/data/attachments";
import { convert, formatMinor, money } from "@/domain/money";
import { getCategory } from "@/domain/categories";
import { exactDate, todayISO } from "@/lib/dates";
import type { Expense, GroupMember } from "@/domain/types";

const METHOD_LABEL: Record<Expense["splitMethod"], string> = {
  equal: "split equally",
  exact: "split by exact amounts",
  percent: "split by percent",
  shares: "split by shares",
  adjustment: "split with adjustments",
};

/** One expense in full: amount, who paid, each person's share, note, receipts and edits. Opens on mount. */
export function ExpenseDetail({
  expense: e,
  members,
  onEdit,
  onClose,
}: {
  expense: Expense;
  members: GroupMember[];
  onEdit: () => void;
  onClose: () => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const toast = useToast();
  const [receipts, setReceipts] = useState<PendingAttachment[]>([]);
  const after = useRef<(() => void) | null>(null);

  useEffect(() => {
    sheet.current?.present();
    let alive = true;
    void loadPendingForOwner("expense", e.id).then(
      (a) => alive && setReceipts(a),
    );
    return () => {
      alive = false;
    };
  }, [e.id]);

  const name = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? "Someone who left";
  const label = e.title || getCategory(e.category).label;
  const involved = members.filter(
    (m) =>
      e.payers.some((p) => p.memberId === m.id) ||
      e.splits.some((s) => s.memberId === m.id),
  );
  const close = (then?: () => void) => {
    after.current = then ?? null;
    sheet.current?.dismiss();
  };

  const duplicate = async () => {
    await addExpense({
      groupId: e.groupId,
      type: e.type,
      occurredOn: todayISO(),
      currency: e.currency,
      amountMinor: e.amountMinor,
      splitMethod: e.splitMethod,
      payers: e.payers,
      splits: e.splits,
      ...(e.title ? { title: e.title } : {}),
      ...(e.category ? { category: e.category } : {}),
      ...(e.note ? { note: e.note } : {}),
      ...(e.rate ? { rate: e.rate } : {}),
    });
    toast("Expense copied to today");
    close();
  };

  const remove = async () => {
    await deleteExpense(e.id);
    toast(e.type === "transfer" ? "Settlement deleted" : "Expense deleted", {
      undo: () => void restoreExpense(e.id),
    });
    close();
  };

  return (
    <Sheet
      ref={sheet}
      onDismiss={() => {
        onClose();
        after.current?.();
      }}
    >
      <View className="gap-5">
        <View className="items-center gap-1.5 pt-1">
          <View className="mb-1 h-14 w-14 items-center justify-center rounded-lg bg-muted">
            <Icon icon={categoryIcon(e.category)} size={26} tone="muted-fg" />
          </View>
          <Text
            variant="title"
            weight="semibold"
            className="text-center"
            accessibilityRole="header"
          >
            {label}
          </Text>
          <Money
            minor={e.amountMinor}
            currency={e.currency}
            variant="display"
            weight="bold"
          />
          <Text variant="label" tone="muted" weight="normal">
            {getCategory(e.category).label} · {exactDate(e.occurredOn)}
          </Text>
          {e.rate ? (
            <Text variant="caption" tone="muted">
              About{" "}
              {formatMinor(
                convert(
                  money(e.amountMinor, e.rate.base),
                  e.rate.quote,
                  e.rate.rate,
                ).minor,
                e.rate.quote,
              )}{" "}
              · 1 {e.rate.base} = {e.rate.rate} {e.rate.quote}
              {e.rate.source === "manual" ? " (rate you entered)" : ""}
            </Text>
          ) : null}
          {e.type !== "expense" ? (
            <Badge
              label={e.type === "transfer" ? "Settlement" : "Income or refund"}
              tone={e.type === "transfer" ? "primary" : "credit"}
            />
          ) : null}
        </View>

        <View className="rounded-md bg-muted/50 px-4 py-3">
          <Text>
            <Text tone="muted">Paid by </Text>
            <Text weight="semibold">
              {e.payers.map((p) => name(p.memberId)).join(", ")}
            </Text>
            {e.type !== "transfer" ? (
              <Text tone="muted">, {METHOD_LABEL[e.splitMethod]}</Text>
            ) : null}
          </Text>
        </View>

        <View className="gap-2">
          <Text variant="label" tone="muted">
            Who paid and who owes
          </Text>
          <View className="overflow-hidden rounded-md border border-border/50">
            {involved.map((m, i) => {
              const paid =
                e.payers.find((p) => p.memberId === m.id)?.amountMinor ?? 0;
              const share =
                e.splits.find((s) => s.memberId === m.id)?.shareMinor ?? 0;
              return (
                <View
                  key={m.id}
                  className={`min-h-[56px] flex-row items-center gap-3 px-3 py-2 ${i ? "border-t border-border/50" : ""}`}
                >
                  <Avatar name={m.displayName} size={32} />
                  <View className="min-w-0 flex-1">
                    <Text weight="medium" numberOfLines={1}>
                      {m.displayName}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {[
                        paid > 0 ? `paid ${formatMinor(paid, e.currency)}` : "",
                        share > 0
                          ? `share ${formatMinor(share, e.currency)}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  <Money
                    minor={paid - share}
                    currency={e.currency}
                    tone="signed"
                    showPlus
                    variant="label"
                    weight="semibold"
                  />
                </View>
              );
            })}
          </View>
        </View>

        {e.note ? (
          <View className="gap-1">
            <Text variant="label" tone="muted">
              Note
            </Text>
            <Text>{e.note}</Text>
          </View>
        ) : null}

        <ReceiptsField value={receipts} readOnly />
        {e.tier === "shared" ? <ExpenseComments expenseId={e.id} /> : null}
        <EditHistory entityType="expense" entityId={e.id} />

        <View className="flex-row gap-2">
          <Button
            label="Copy"
            icon={Copy}
            variant="ghost"
            className="flex-1"
            onPress={() => void duplicate()}
            testID="expense-copy"
          />
          <Button
            label="Edit"
            icon={Pencil}
            variant="secondary"
            className="flex-1"
            onPress={() => close(onEdit)}
            testID="expense-edit"
          />
          <Button
            label="Delete"
            icon={Trash2}
            variant="danger"
            className="flex-1"
            onPress={() => void remove()}
            testID="expense-delete"
          />
        </View>
      </View>
    </Sheet>
  );
}
