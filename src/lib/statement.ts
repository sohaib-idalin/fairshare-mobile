import { format, parseISO, isValid } from 'date-fns';
import { formatMinor } from '@/domain/money';
import { groupMemberNets, groupSettlePlan } from '@/domain/balance';
import { getCategory } from '@/domain/categories';
import type { Expense, Friend, FriendTransaction, Group, GroupMember } from '@/domain/types';

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
}
function fmtDate(iso: string): string {
  const d = parseISO(iso);
  return isValid(d) ? format(d, 'd MMM yyyy') : iso;
}
const money = (minor: number, currency: string) => esc(formatMinor(minor, currency, undefined, { signDisplay: 'never' }));
/** Signed money with a color class (green = positive / owed to you). For use on WHITE cards only. */
function signedMoney(minor: number, currency: string): string {
  const cls = minor > 0 ? 'pos' : minor < 0 ? 'neg' : 'zero';
  const sign = minor > 0 ? '+' : minor < 0 ? '−' : '';
  return `<span class="${cls}">${sign}${money(Math.abs(minor), currency)}</span>`;
}
/** Signed money for the colored hero — stays white (high contrast on the gradient). */
function heroSigned(minor: number, currency: string): string {
  const sign = minor > 0 ? '+' : minor < 0 ? '−' : '';
  return `${sign}${money(Math.abs(minor), currency)}`;
}

const CSS = `
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  :root { --brand:#4338CA; --brand2:#6366F1; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --pos:#059669; --neg:#dc2626; --bg:#f1f5f9; --card:#ffffff; }
  html,body { margin:0; }
  body { font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif; color:var(--ink); background:var(--bg); padding:24px; }
  .sheet { max-width:760px; margin:0 auto; }
  .hero { background:linear-gradient(135deg,var(--brand),var(--brand2)); color:#fff; border-radius:18px; padding:22px 24px; box-shadow:0 10px 30px -12px rgba(67,56,202,.5); }
  .hero .brand { font-size:12px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; opacity:.85; }
  .hero h1 { margin:6px 0 2px; font-size:26px; font-weight:800; }
  .hero .date { font-size:13px; opacity:.85; }
  .hero .total { margin-top:16px; }
  .hero .total .lbl { font-size:12px; text-transform:uppercase; letter-spacing:.05em; opacity:.85; }
  .hero .total .val { font-size:32px; font-weight:800; line-height:1.1; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:18px 20px; margin-top:18px; box-shadow:0 1px 2px rgba(15,23,42,.04); }
  h2 { font-size:12px; text-transform:uppercase; letter-spacing:.05em; color:var(--muted); margin:0 0 12px; }
  table { width:100%; border-collapse:collapse; font-size:13.5px; }
  th,td { text-align:left; padding:9px 8px; border-bottom:1px solid var(--line); }
  tr:last-child td { border-bottom:0; }
  th { color:var(--muted); font-weight:600; font-size:11px; text-transform:uppercase; letter-spacing:.03em; }
  .num { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .muted { color:var(--muted); font-size:11px; }
  .pos { color:var(--pos); font-weight:600; } .neg { color:var(--neg); font-weight:600; } .zero { color:var(--muted); }
  .pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; background:#f1f5f9; color:var(--muted); }
  ul.plan { list-style:none; padding:0; margin:0; }
  ul.plan li { display:flex; justify-content:space-between; align-items:center; padding:9px 0; border-bottom:1px solid var(--line); font-size:13.5px; }
  ul.plan li:last-child { border-bottom:0; }
  .foot { margin-top:22px; text-align:center; color:var(--muted); font-size:11px; }
  @media print { body { background:#fff; padding:0; } .hero { box-shadow:none; } .card { box-shadow:none; } }
`;

/** A full statement page, ready for Android's print service. */
function page(title: string, bodyHtml: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title><style>${CSS}</style></head><body><div class="sheet">
  ${bodyHtml}
  <div class="foot">Made with FairShare. Amounts are per currency; totals in different currencies are never mixed.</div>
  </div></body></html>`;
}

function hero(emoji: string, title: string, totalLabel: string, totalHtml: string): string {
  return `<div class="hero">
    <div class="brand">FairShare statement</div>
    <h1>${esc(emoji ? emoji + ' ' : '')}${esc(title)}</h1>
    <div class="date">Generated ${esc(format(new Date(), 'd MMM yyyy, HH:mm'))}</div>
    <div class="total"><div class="lbl">${esc(totalLabel)}</div><div class="val">${totalHtml}</div></div>
  </div>`;
}

export function groupStatementHtml(group: Group, members: GroupMember[], expenses: Expense[]): string {
  const nameOf = (id: string) => members.find((m) => m.id === id)?.displayName ?? '—';
  const active = expenses.filter((e) => !e.deletedAt);
  const cur = group.currency;
  const spend = active.filter((e) => e.type === 'expense' && e.currency === cur);
  const total = spend.reduce((s, e) => s + e.amountMinor, 0);

  const paid = new Map<string, number>();
  const share = new Map<string, number>();
  for (const e of spend) {
    for (const p of e.payers) paid.set(p.memberId, (paid.get(p.memberId) ?? 0) + p.amountMinor);
    for (const sp of e.splits) share.set(sp.memberId, (share.get(sp.memberId) ?? 0) + sp.shareMinor);
  }
  const nets = groupMemberNets(active);
  const plan = groupSettlePlan(active);

  const memberRows = members.map((m) => {
    const net = nets[m.id]?.[cur] ?? 0;
    const label = net > 0 ? 'is owed' : net < 0 ? 'owes' : 'settled';
    return `<tr><td>${esc(m.displayName)}</td>
      <td class="num">${money(paid.get(m.id) ?? 0, cur)}</td>
      <td class="num">${money(share.get(m.id) ?? 0, cur)}</td>
      <td class="num">${signedMoney(net, cur)} <span class="muted">${label}</span></td></tr>`;
  }).join('');

  const planRows = plan.map((t) =>
    `<li><span>${esc(nameOf(t.from))} → ${esc(nameOf(t.to))}</span><span class="pos">${money(t.amount, t.currency)}</span></li>`,
  ).join('');

  const expenseRows = active.map((e) => {
    const kind = e.type === 'transfer' ? 'Settlement' : e.type === 'income' ? 'Refund' : getCategory(e.category).label;
    return `<tr><td>${esc(fmtDate(e.occurredOn))}</td><td>${esc(e.title || kind)}</td>
      <td><span class="pill">${esc(kind)}</span></td>
      <td>${esc(e.payers.map((p) => nameOf(p.memberId)).join(', '))}</td>
      <td class="num">${money(e.amountMinor, e.currency)}</td></tr>`;
  }).join('');

  const body =
    hero(group.emoji ?? '', group.name, `Total spend (${cur})`, money(total, cur)) +
    `<div class="card"><h2>Balances (${esc(cur)})</h2><table>
      <thead><tr><th>Member</th><th class="num">Paid</th><th class="num">Fair share</th><th class="num">Net</th></tr></thead>
      <tbody>${memberRows}</tbody></table></div>` +
    (planRows ? `<div class="card"><h2>Suggested settlements</h2><ul class="plan">${planRows}</ul></div>` : '') +
    `<div class="card"><h2>Expenses (${active.length})</h2><table>
      <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Paid by</th><th class="num">Amount</th></tr></thead>
      <tbody>${expenseRows}</tbody></table></div>`;

  return page(`${group.name} statement`, body);
}

/** Effect of a transaction on "what the friend owes you" (positive = they owe you). */
function txnEffect(t: FriendTransaction): number {
  if (t.type === 'give') return t.amountMinor;
  if (t.type === 'receive') return -t.amountMinor;
  return t.settlementPayer === 'friend' ? -t.amountMinor : t.amountMinor; // settlement
}
function txnLabel(t: FriendTransaction): string {
  if (t.type === 'give') return 'You paid';
  if (t.type === 'receive') return 'You received';
  return t.settlementPayer === 'friend' ? 'They paid you' : 'You paid them';
}

export function friendStatementHtml(friend: Friend, txns: FriendTransaction[]): string {
  const active = txns.filter((t) => !t.deletedAt);
  // Net per currency (positive = friend owes you).
  const netByCur: Record<string, number> = {};
  for (const t of active) netByCur[t.currency] = (netByCur[t.currency] ?? 0) + txnEffect(t);
  const entries = Object.entries(netByCur).filter(([, v]) => v !== 0);
  const totalHtml = entries.length
    ? entries.map(([cur, v]) => heroSigned(v, cur)).join(' &nbsp; ')
    : `All settled`;

  const rows = [...active]
    .sort((a, b) => (a.occurredOn < b.occurredOn ? 1 : -1))
    .map((t) => `<tr><td>${esc(fmtDate(t.occurredOn))}</td>
      <td><span class="pill">${esc(txnLabel(t))}</span></td>
      <td>${esc(t.note ?? '')}</td>
      <td class="num">${signedMoney(txnEffect(t), t.currency)}</td></tr>`)
    .join('');

  const body =
    hero('', friend.name, 'Direct balance', totalHtml) +
    `<div class="card"><h2>Direct transactions (${active.length})</h2><table>
      <thead><tr><th>Date</th><th>Type</th><th>Note</th><th class="num">Effect</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="muted">No transactions.</td></tr>'}</tbody></table></div>
     <div class="card"><h2>How to read this</h2><p class="muted" style="font-size:12.5px;line-height:1.5">
     A positive amount means <strong>${esc(friend.name)} owes you</strong>; negative means you owe them.
     This covers direct transactions only — balances shared inside groups are settled within each group.</p></div>`;

  return page(`${friend.name} statement`, body);
}

/** Turns a statement into a PDF and opens the share sheet for it. */
export async function shareStatement(html: string, fileTitle: string): Promise<void> {
  const Print = await import('expo-print');
  const Sharing = await import('expo-sharing');
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: fileTitle, UTI: 'com.adobe.pdf' });
}
