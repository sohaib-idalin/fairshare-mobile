import { Share } from "react-native";

export type ShareResult = "shared" | "dismissed" | "copied";

/** Hands text (and a link) to the phone's share sheet. */
export async function shareText(message: string, opts: { url?: string; title?: string } = {}): Promise<ShareResult> {
  const res = await Share.share({ message, ...(opts.url ? { url: opts.url } : {}), ...(opts.title ? { title: opts.title } : {}) });
  return res.action === Share.sharedAction ? "shared" : "dismissed";
}
