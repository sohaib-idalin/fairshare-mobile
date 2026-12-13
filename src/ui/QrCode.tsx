import Svg, { Path, Rect } from "react-native-svg";
import { create } from "qrcode/lib/core/qrcode";

/** The squares of a QR code for `text`, as one path, with a quiet border of 2 squares. */
export function qrPath(text: string): { size: number; d: string } {
  const { modules } = create(text, { errorCorrectionLevel: "M" });
  const n = modules.size;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (modules.get(r, c)) d += `M${c + 2},${r + 2}h1v1h-1z`;
  return { size: n + 4, d };
}

/** A QR code drawn black on white in every theme, so any camera can read it. */
export function QrCode({ value, size = 168, label }: { value: string; size?: number; label: string }) {
  const { size: n, d } = qrPath(value);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessible accessibilityLabel={label}>
      <Rect x={0} y={0} width={n} height={n} fill="#ffffff" rx={1.5} />
      <Path d={d} fill="#000000" />
    </Svg>
  );
}
