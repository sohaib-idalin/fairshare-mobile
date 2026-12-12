import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import QR from 'qrcode';

/** A QR code drawn with SVG, so it works the same on phones and the web. */
export function QrCode({ value, size = 200, label }: { value: string; size?: number; label: string }) {
  const path = useMemo(() => {
    const qr = QR.create(value, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const data = qr.modules.data;
    let d = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (data[y * n + x]) d += `M${x + 1} ${y + 1}h1v1h-1z`;
      }
    }
    return { d, n: n + 2 };
  }, [value]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ backgroundColor: '#fff', padding: 8, borderRadius: 12, alignSelf: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${path.n} ${path.n}`}>
        <Rect x={0} y={0} width={path.n} height={path.n} fill="#fff" />
        <Path d={path.d} fill="#000" />
      </Svg>
    </View>
  );
}
