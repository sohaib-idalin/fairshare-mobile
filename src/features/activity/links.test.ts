import { describe, expect, it } from "vitest";
import { activityHref } from "./links";

describe("activityHref", () => {
  it("maps the web links to this app", () => {
    expect(activityHref("/friends/abc")).toBe("/friend/abc");
    expect(activityHref("/groups/g1")).toBe("/group/g1");
    expect(activityHref("/groups/g1?expense=e9")).toBe("/group/g1?expense=e9");
  });
  it("ignores anything else", () => {
    expect(activityHref(undefined)).toBeNull();
    expect(activityHref("/settings")).toBeNull();
    expect(activityHref("https://example.com/friends/x")).toBeNull();
  });
});
