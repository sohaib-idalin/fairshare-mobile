import { describe, expect, it } from "vitest";
import { fillLastPercent, newSplitDraft, splitOutcome } from "./splitState";

const ids = ["a", "b", "c"];

describe("splitOutcome", () => {
  it("splits equally with the remainder in order", () => {
    expect(splitOutcome(newSplitDraft(), 1000, ids, "MAD").shares).toEqual({
      a: 334,
      b: 333,
      c: 333,
    });
  });
  it("asks for an amount first", () => {
    expect(splitOutcome(newSplitDraft(), 0, ids, "MAD").shares).toBeNull();
  });
  it("reports how much of an exact split is assigned", () => {
    const d = { ...newSplitDraft("exact"), exact: { a: "5", b: "3" } };
    const r = splitOutcome(d, 1000, ids, "MAD");
    expect(r.shares).toBeNull();
    expect(r.error).toContain("assigned");
    expect(
      splitOutcome(
        { ...d, exact: { a: "5", b: "3", c: "2" } },
        1000,
        ids,
        "MAD",
      ).shares,
    ).toEqual({ a: 500, b: 300, c: 200 });
  });
  it("needs percents to reach 100", () => {
    const d = { ...newSplitDraft("percent"), percent: { a: "50", b: "25" } };
    expect(splitOutcome(d, 1000, ids, "MAD").shares).toBeNull();
    const filled = fillLastPercent(d, ids);
    expect(filled.percent.c).toBe("25");
    expect(splitOutcome(filled, 1000, ids, "MAD").shares).toEqual({
      a: 500,
      b: 250,
      c: 250,
    });
  });
  it("uses default weights for shares", () => {
    const r = splitOutcome(newSplitDraft("shares"), 900, ids, "MAD", (id) =>
      id === "a" ? 2 : 1,
    );
    expect(r.shares).toEqual({ a: 450, b: 225, c: 225 });
  });
  it("applies adjustments before an equal split", () => {
    const d = { ...newSplitDraft("adjustment"), adjust: { a: "1" } };
    expect(splitOutcome(d, 1000, ids, "MAD").shares).toEqual({
      a: 400,
      b: 300,
      c: 300,
    });
  });
  it("seeds exact amounts from an edited expense", () => {
    expect(newSplitDraft("exact", { a: 1250 }, "MAD").exact.a).toBe("12.50");
  });
});
