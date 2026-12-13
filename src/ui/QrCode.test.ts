import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null, Rect: () => null }));

describe("qrPath", () => {
  it("draws a square grid with a quiet border", async () => {
    const { qrPath } = await import("./QrCode");
    const { size, d } = qrPath("https://fair-share-lac.vercel.app/s/0123456789abcdef0123456789abcdef");
    expect(size).toBeGreaterThanOrEqual(25);
    expect(d.startsWith("M2,2h1v1h-1z")).toBe(true); // the top-left finder corner is dark
  });
});
