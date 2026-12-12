import { View } from "react-native";
import Svg, { Circle, G, Rect } from "react-native-svg";
import { Text } from "./Text";
import { useTheme } from "./theme/ThemeProvider";

export type Slice = { label: string; value: number; color: string };

/** A ring split by share, with the total in the middle. Drawn once, no animation. */
export function Donut({
  slices,
  size = 168,
  stroke = 22,
  center,
}: {
  slices: Slice[];
  size?: number;
  stroke?: number;
  center?: string;
}) {
  const { c } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.value, 0);
  let offset = 0;
  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="image"
      accessibilityLabel={slices
        .map(
          (s) =>
            `${s.label} ${Math.round((s.value / (total || 1)) * 100)} percent`,
        )
        .join(", ")}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={c("muted")}
          strokeWidth={stroke}
          fill="none"
        />
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          {total > 0 &&
            slices.map((s) => {
              const len = (s.value / total) * circ;
              const gap = slices.length > 1 ? 2 : 0;
              const el = (
                <Circle
                  key={s.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={s.color}
                  strokeWidth={stroke}
                  fill="none"
                  strokeDasharray={`${Math.max(len - gap, 0)} ${circ}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
        </G>
      </Svg>
      {center ? (
        <View className="absolute top-0 right-0 bottom-0 left-0 items-center justify-center">
          <Text variant="title" weight="bold" tabular>
            {center}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Vertical bars, one per label, scaled to the largest value. */
export function Bars({
  data,
  height = 140,
}: {
  data: { label: string; value: number }[];
  height?: number;
}) {
  const { c } = useTheme();
  const max = Math.max(1, ...data.map((d) => d.value));
  const barW = 22;
  const gap = 14;
  const width = data.length * (barW + gap);
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={data.map((d) => `${d.label} ${d.value}`).join(", ")}
    >
      <Svg width={width} height={height}>
        {data.map((d, i) => {
          const h = Math.max(2, (d.value / max) * (height - 4));
          return (
            <Rect
              key={d.label}
              x={i * (barW + gap)}
              y={height - h}
              width={barW}
              height={h}
              rx={6}
              fill={i === data.length - 1 ? c("primary") : c("primary", 0.35)}
            />
          );
        })}
      </Svg>
      <View className="mt-1 flex-row">
        {data.map((d) => (
          <Text
            key={d.label}
            variant="caption"
            tone="muted"
            className="text-center"
            style={{ width: barW + gap, marginRight: 0 }}
            numberOfLines={1}
          >
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
