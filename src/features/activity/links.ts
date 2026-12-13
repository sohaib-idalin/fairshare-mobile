/**
 * Entries keep the web app's links (/friends/<id>, /groups/<id>?expense=<id>)
 * so a backup moves between the two apps unchanged. This turns them into this
 * app's routes.
 */
export function activityHref(link: string | undefined): string | null {
  if (!link) return null;
  const m = /^\/(friends|groups)\/([^/?#]+)(?:\?expense=([^&#]+))?/.exec(link);
  if (!m) return null;
  const [, kind, id, expense] = m;
  if (kind === "friends") return `/friend/${id}`;
  return expense ? `/group/${id}?expense=${expense}` : `/group/${id}`;
}
