import Svg, { Line, Path } from "react-native-svg";
import { useTheme } from "./theme/ThemeProvider";

/**
 * A small line of a balance over time, like the web app's: green while the
 * last point is owed to you or even, red while you owe, with a dashed zero
 * line when the balance has crossed it. Hidden with fewer than two points.
 */
export function Sparkline({
  points,
  label,
  width = 64,
  height = 24,
  testID,
  onInk = false,
}: {
  points: number[];
  label: string;
  width?: number;
  height?: number;
  testID?: string;
  /** Drawn on the dark ledger slab. */
  onInk?: boolean;
}) {
  const { c } = useTheme();
  if (points.length < 3) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const pad = 1.5;
  const h = height - pad * 2;
  const y = (v: number) => pad + h - ((v - min) / span) * h;
  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${((i / (points.length - 1)) * width).toFixed(1)},${y(p).toFixed(1)}`)
    .join(" ");
  const last = points[points.length - 1]!;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      accessible
      accessibilityLabel={label}
      {...(testID ? { testID } : {})}
    >
      {min < 0 && max > 0 ? (
        <Line x1={0} y1={y(0)} x2={width} y2={y(0)} stroke={onInk ? c("ink-muted", 0.5) : c("border")} strokeWidth={1} strokeDasharray="2 2" />
      ) : null}
      <Path
        d={d}
        fill="none"
        stroke={last >= 0 ? c(onInk ? "ink-credit" : "credit") : c(onInk ? "ink-debt" : "debt")}
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}
