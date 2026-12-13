import { describe, expect, it } from "vitest";
import { searchSettings } from "./search";

describe("searchSettings", () => {
  it("finds nothing for an empty query", () => {
    expect(searchSettings("  ")).toEqual([]);
  });
  it("matches names, hints and other words, ignoring case and accents", () => {
    expect(searchSettings("DARK").map((e) => e.label)).toContain("Theme");
    expect(searchSettings("cents").map((e) => e.label)).toContain(
      "Round balances",
    );
    expect(searchSettings("haptics").map((e) => e.label)).toEqual([
      "Vibration",
    ]);
    expect(searchSettings("thème").map((e) => e.label)).toContain("Theme");
  });
  it("needs every word to match", () => {
    expect(searchSettings("clear friends").map((e) => e.label)).toEqual([
      "Clear friends",
    ]);
  });
});
