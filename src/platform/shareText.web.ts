export type ShareResult = "shared" | "dismissed" | "copied";

/**
 * Uses the browser's share menu where it has one (phones, some computers);
 * otherwise copies the text, so the person can paste it into a message.
 */
export async function shareText(message: string, opts: { url?: string; title?: string } = {}): Promise<ShareResult> {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (typeof nav.share === "function") {
    try {
      await nav.share({ text: message, ...(opts.title ? { title: opts.title } : {}) });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "dismissed";
    }
  }
  await navigator.clipboard.writeText(message);
  return "copied";
}
