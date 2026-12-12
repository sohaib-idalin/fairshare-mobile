type Route = { pathname: '/group/[id]' | '/friend/[id]' | '/expense/[id]'; params: { id: string } };

/** Server links look like /groups/<id>[/expense/<id>] or /friends/<pair id>. */
export function routeForUrl(url: unknown): Route | null {
  if (typeof url !== 'string') return null;
  const exp = /^\/groups\/[0-9A-Za-z_-]+\/expense\/([0-9A-Za-z_-]+)/.exec(url);
  if (exp?.[1]) return { pathname: '/expense/[id]', params: { id: exp[1] } };
  const m = /^\/(groups|friends)\/([0-9A-Za-z_-]+)/.exec(url);
  if (!m?.[1] || !m[2]) return null;
  return { pathname: m[1] === 'groups' ? '/group/[id]' : '/friend/[id]', params: { id: m[2] } };
}
