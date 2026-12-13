import { describe, expect, it } from "vitest";
import { friendNetHistory, memberNetHistory } from "./history";
import type { Envelope, Expense, FriendTransaction } from "./types";

const env = (deleted = false): Envelope => ({
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: 1,
  serverUpdatedAt: null,
  deletedAt: deleted ? "2026-02-01T00:00:00.000Z" : null,
  rev: 1,
  lastEditedBy: { deviceId: "test", displayName: "You" },
  tier: "local",
});
const exp = (id: string, on: string, payer: string, amount: number, extra: Partial<Expense> = {}): Expense => ({
  id,
  groupId: "g",
  type: "expense",
  title: id,
  category: "food",
  occurredOn: on,
  currency: "MAD",
  amountMinor: amount,
  splitMethod: "equal",
  payers: [{ memberId: payer, amountMinor: amount }],
  splits: [
    { memberId: "a", shareMinor: amount / 2 },
    { memberId: "b", shareMinor: amount / 2 },
  ],
  ...env(),
  ...extra,
});

describe("memberNetHistory", () => {
  it("runs each member's net in date order and ends at their balance", () => {
    const h = memberNetHistory(
      [exp("late", "2026-03-05", "b", 400), exp("early", "2026-03-01", "a", 1000)],
      ["a", "b"],
      "MAD",
    );
    expect(h.get("a")).toEqual([0, 500, 300]);
    expect(h.get("b")).toEqual([0, -500, -300]);
  });

  it("skips deleted expenses and other currencies, and turns income around", () => {
    const h = memberNetHistory(
      [
        exp("gone", "2026-03-01", "a", 1000, env(true)),
        exp("eur", "2026-03-02", "a", 1000, { currency: "EUR" }),
        exp("refund", "2026-03-03", "a", 200, { type: "income" }),
      ],
      ["a", "b"],
      "MAD",
    );
    expect(h.get("a")).toEqual([0, -100]);
    expect(h.get("b")).toEqual([0, 100]);
  });
});

describe("friendNetHistory", () => {
  const t = (id: string, on: string, type: FriendTransaction["type"], amount: number): FriendTransaction => ({
    id,
    friendId: "k",
    type,
    amountMinor: amount,
    currency: "MAD",
    occurredOn: on,
    ...env(),
  });
  it("adds what you lent and takes away what you got back", () => {
    expect(friendNetHistory([t("2", "2026-03-04", "receive", 300), t("1", "2026-03-01", "give", 1000)], "MAD")).toEqual([0, 1000, 700]);
  });
});
