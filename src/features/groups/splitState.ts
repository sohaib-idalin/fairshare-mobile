import { computeSplit, type SplitMethod } from "@/domain/split";
import { formatMinor, parseAmount, toDecimalString } from "@/domain/money";

/** What the person has typed in the split editor, kept as text until it's computed. */
export interface SplitDraft {
  method: SplitMethod;
  exact: Record<string, string>;
  percent: Record<string, string>;
  weights: Record<string, number>;
  adjust: Record<string, string>;
}

export const SPLIT_METHODS: { value: SplitMethod; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Exact amounts" },
  { value: "percent", label: "Percent" },
  { value: "shares", label: "Shares" },
  { value: "adjustment", label: "Adjust" },
];

export function newSplitDraft(
  method: SplitMethod = "equal",
  initialShares?: Record<string, number>,
  currency?: string,
): SplitDraft {
  const exact: Record<string, string> = {};
  if (initialShares && currency)
    for (const [k, v] of Object.entries(initialShares))
      exact[k] = toDecimalString(v, currency);
  return { method, exact, percent: {}, weights: {}, adjust: {} };
}

export interface SplitOutcome {
  shares: Record<string, number> | null;
  error?: string;
}

function safeParse(v: string | undefined, currency: string): number {
  if (!v || v.trim() === "") return 0;
  try {
    return parseAmount(v, currency);
  } catch {
    return 0;
  }
}

const fmt = (minor: number, currency: string) =>
  formatMinor(minor, currency, undefined, { signDisplay: "never" });

/**
 * Works out each participant's share from the draft. Σ shares === total when it
 * succeeds; otherwise `shares` is null and `error` says what to fix.
 * `defaultWeight` gives a member's starting share count from group settings.
 */
export function splitOutcome(
  draft: SplitDraft,
  total: number,
  ids: string[],
  currency: string,
  defaultWeight: (id: string) => number = () => 1,
): SplitOutcome {
  if (ids.length === 0 || total <= 0)
    return { shares: null, error: "Enter an amount and pick who shares it." };
  try {
    switch (draft.method) {
      case "equal":
        return {
          shares: computeSplit({ method: "equal", total, participantIds: ids })
            .shares,
        };
      case "shares": {
        const w = Object.fromEntries(
          ids.map((id) => [
            id,
            Math.max(0, Math.floor(draft.weights[id] ?? defaultWeight(id))),
          ]),
        );
        return {
          shares: computeSplit({
            method: "shares",
            total,
            participantIds: ids,
            shares: w,
          }).shares,
        };
      }
      case "exact": {
        const ex = Object.fromEntries(
          ids.map((id) => [id, safeParse(draft.exact[id], currency)]),
        );
        const sum = Object.values(ex).reduce((a, b) => a + b, 0);
        if (sum !== total)
          return {
            shares: null,
            error: `${fmt(sum, currency)} of ${fmt(total, currency)} assigned`,
          };
        return {
          shares: computeSplit({
            method: "exact",
            total,
            participantIds: ids,
            exact: ex,
          }).shares,
        };
      }
      case "percent": {
        const bp = Object.fromEntries(
          ids.map((id) => [
            id,
            Math.round(
              (parseFloat((draft.percent[id] ?? "").replace(",", ".")) || 0) *
                100,
            ),
          ]),
        );
        const sum = Object.values(bp).reduce((a, b) => a + b, 0);
        if (sum !== 10000)
          return {
            shares: null,
            error: `${(sum / 100).toFixed(2)}% so far. It needs to be 100%.`,
          };
        return {
          shares: computeSplit({
            method: "percent",
            total,
            participantIds: ids,
            basisPoints: bp,
          }).shares,
        };
      }
      case "adjustment": {
        const adj = Object.fromEntries(
          ids.map((id) => [id, safeParse(draft.adjust[id], currency)]),
        );
        return {
          shares: computeSplit({
            method: "adjustment",
            total,
            participantIds: ids,
            adjustments: adj,
          }).shares,
        };
      }
    }
  } catch (e) {
    return {
      shares: null,
      error: e instanceof Error ? e.message : "This split doesn’t work",
    };
  }
}

/** Fills the last person's percent so the column adds up to 100. */
export function fillLastPercent(draft: SplitDraft, ids: string[]): SplitDraft {
  if (ids.length === 0) return draft;
  const last = ids[ids.length - 1]!;
  let sum = 0;
  for (const id of ids.slice(0, -1))
    sum += parseFloat((draft.percent[id] ?? "").replace(",", ".")) || 0;
  const rest = Math.max(0, 100 - sum);
  return {
    ...draft,
    percent: { ...draft.percent, [last]: String(Math.round(rest * 100) / 100) },
  };
}
