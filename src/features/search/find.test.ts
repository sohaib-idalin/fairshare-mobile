import { describe, expect, it } from "vitest";
import { fold, search } from "./find";
import type { AppData } from "@/data/useData";
import type {
  Envelope,
  Expense,
  Friend,
  FriendTransaction,
  Group,
} from "@/domain/types";

const env = (deleted = false): Envelope => ({
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: 1,
  serverUpdatedAt: null,
  deletedAt: deleted ? "2026-02-01T00:00:00.000Z" : null,
  rev: 1,
  lastEditedBy: { deviceId: "test", displayName: "You" },
  tier: "local",
});
const friend = (id: string, name: string, deleted = false): Friend => ({
  id,
  name,
  archived: false,
  pinned: false,
  ...env(deleted),
});
const group: Group = {
  id: "g",
  name: "Marrakech Trip",
  currency: "MAD",
  archived: false,
  pinned: false,
  ...env(),
};
const expense = (
  id: string,
  title: string,
  amountMinor: number,
  occurredOn = "2026-03-01",
): Expense => ({
  id,
  groupId: "g",
  type: "expense",
  title,
  category: "food",
  occurredOn,
  currency: "MAD",
  amountMinor,
  splitMethod: "equal",
  payers: [],
  splits: [],
  ...env(),
});
const txn: FriendTransaction = {
  id: "t",
  friendId: "k",
  type: "give",
  amountMinor: 2000,
  currency: "MAD",
  occurredOn: "2026-03-02",
  note: "Taxi to the airport",
  ...env(),
};

const data: AppData = {
  friends: [
    friend("k", "Karim"),
    friend("z", "Zineb", true),
    friend("c", "Céline"),
  ],
  transactions: [txn],
  groups: [group],
  members: [],
  expenses: [
    expense("e1", "Dinner at the café", 45000),
    expense("e2", "Fuel", 30000, "2026-03-05"),
  ],
};

describe("search", () => {
  it("folds accents both ways", () => {
    expect(fold("Céline")).toBe("celine");
    expect(search(data, "celine").friends.map((f) => f.name)).toEqual([
      "Céline",
    ]);
    expect(search(data, "cafe").expenses.map((e) => e.expense.id)).toEqual([
      "e1",
    ]);
  });
  it("needs every word to match", () => {
    expect(search(data, "taxi airport").transactions).toHaveLength(1);
    expect(search(data, "taxi train").transactions).toHaveLength(0);
  });
  it("finds expenses by their group and by amount, newest first", () => {
    expect(search(data, "marrakech").expenses.map((e) => e.expense.id)).toEqual(
      ["e2", "e1"],
    );
    expect(search(data, "450").expenses.map((e) => e.expense.id)).toEqual([
      "e1",
    ]);
  });
  it("leaves deleted rows out and returns nothing for a blank query", () => {
    expect(search(data, "zineb").friends).toHaveLength(0);
    expect(search(data, "   ")).toEqual({
      friends: [],
      groups: [],
      expenses: [],
      transactions: [],
    });
  });
});
