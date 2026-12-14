import { router } from "expo-router";

/** The statement waiting to be shown on the preview page. Too big for a route param. */
let pending: { html: string; title: string } | null = null;

/** Opens the preview page for a statement, where it can be checked and then shared. */
export function previewStatement(html: string, title: string): void {
  pending = { html, title };
  router.push("/statement");
}

export function pendingStatement(): { html: string; title: string } | null {
  return pending;
}
