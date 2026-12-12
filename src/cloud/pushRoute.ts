/** Server links look like /groups/<id>[/expense/<id>] or /friends/<pair id>. */
export function routeForUrl(url: unknown): { pathname: '/group/[id]' | '/friend/[id]'; params: { id: string } } | null {
  if (typeof url !== 'string') return null;
  const m = /^\/(groups|friends)\/([0-9A-Za-z_-]+)/.exec(url);
  if (!m?.[1] || !m[2]) return null;
  return { pathname: m[1] === 'groups' ? '/group/[id]' : '/friend/[id]', params: { id: m[2] } };
}
