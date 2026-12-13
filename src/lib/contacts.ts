/**
 * Pick one person from the phone's contacts for the friend form: their name
 * and first phone number. Nothing is stored or sent anywhere; the picked
 * values only fill in the form. Loaded on demand so the contacts module costs
 * nothing until it is used.
 */
export type PickedContact = { name: string; phone?: string };

export type PickResult =
  | { ok: true; contact: PickedContact }
  | { ok: false; reason: "cancelled" | "denied" | "failed" };

export async function pickContact(): Promise<PickResult> {
  try {
    const Contacts = await import("expo-contacts");
    const perm = await Contacts.requestPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: "denied" };
    const c = await Contacts.Contact.presentPicker();
    if (!c) return { ok: false, reason: "cancelled" };
    const name = (await c.getFullName()).trim();
    const phones = await c.getPhones().catch(() => []);
    const phone = phones.find((p) => p.number?.trim())?.number?.trim();
    return { ok: true, contact: { name, ...(phone ? { phone } : {}) } };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
