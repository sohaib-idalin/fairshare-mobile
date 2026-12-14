import { createElement, useCallback } from "react";

/** What the statement's main button says in a browser. */
export const EXPORT_LABEL = "Print or save PDF";

let shown: HTMLIFrameElement | null = null;

/**
 * The statement in a frame of its own, so its styles don't touch the app's.
 * The frame runs no scripts; it is only allowed to open the print dialog.
 */
export function StatementPaper({ html }: { html: string }) {
  const ref = useCallback((el: HTMLIFrameElement | null) => {
    if (el) shown = el;
    else shown = null;
  }, []);
  return createElement("iframe", {
    ref,
    "data-testid": "statement-preview",
    title: "Statement preview",
    srcDoc: html,
    sandbox: "allow-same-origin allow-modals",
    style: { border: 0, width: "100%", height: "100%", background: "transparent" },
  });
}

/**
 * Opens the browser's print dialog for the statement alone, where the person
 * can print it or choose Save as PDF.
 */
export async function exportStatement(_html?: string, _title?: string): Promise<void> {
  const win = shown?.contentWindow;
  if (!win) throw new Error("The statement isn't open.");
  win.focus();
  win.print();
}
