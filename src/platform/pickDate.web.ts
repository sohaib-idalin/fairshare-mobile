/**
 * Opens the browser's own calendar for a hidden date field and reports the day
 * picked, as yyyy-MM-dd.
 */
export function pickDate(value: string, onPick: (iso: string) => void): void {
  const input = document.createElement("input");
  input.type = "date";
  input.value = value;
  input.max = "2100-01-01";
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  Object.assign(input.style, { position: "fixed", bottom: "0", left: "50%", opacity: "0", width: "1px", height: "1px", pointerEvents: "none" });
  const done = () => setTimeout(() => input.remove(), 0);
  input.addEventListener("change", () => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(input.value)) onPick(input.value);
    done();
  });
  input.addEventListener("blur", done);
  document.body.appendChild(input);
  input.focus();
  try {
    input.showPicker();
  } catch {
    input.click();
  }
}
