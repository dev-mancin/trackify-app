import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';
import { Text } from '@/ui';
import { locale } from '@/lib/i18n';

export type Point = { label: string; value: number };

/** Gráfica simple (barras o línea) que funciona igual en Android, iPhone y web. */
export function Chart({ data, type, height = 170, format }: { data: Point[]; type: 'bars' | 'line'; height?: number; format?: (n: number) => string }) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const padX = 8, padTop = 14, padBottom = 10;
  const max = Math.max(1, ...data.map((d) => d.value));
  const n = data.length;
  const innerW = Math.max(0, w - padX * 2);
  const innerH = height - padTop - padBottom;
  const x = (i: number) => padX + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1));
  const y = (v: number) => padTop + innerH - (v / max) * innerH;
  const grid = colors.dark ? 'rgba(255,255,255,0.08)' : 'rgba(22,28,36,0.08)';
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  const fmt = format ?? ((v: number) => Math.round(v).toLocaleString(locale()));

  let line = '';
  let area = '';
  if (type === 'line' && n > 0) {
    // Curva suave (Catmull-Rom → Bézier)
    const pts = data.map((d, i) => [x(i), y(d.value)] as const);
    line = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      line += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
    }
    area = `${line} L ${pts[pts.length - 1][0]} ${padTop + innerH} L ${pts[0][0]} ${padTop + innerH} Z`;
  }
  const slot = n > 0 ? innerW / n : 0;
  const barW = Math.max(4, Math.min(22, slot * 0.6));

  return (
    <View style={{ gap: 8 }}>
      <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <Svg width={w} height={height}>
            <Defs>
              <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.accentDim} stopOpacity={0.45} />
                <Stop offset="1" stopColor={colors.accentDim} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {[0, 0.5, 1].map((g) => (
              <Rect key={g} x={padX} y={padTop + innerH * g} width={innerW} height={1} fill={grid} />
            ))}
            {type === 'bars'
              ? data.map((d, i) => {
                  const bx = padX + slot * i + (slot - barW) / 2;
                  const bh = Math.max(3, (d.value / max) * innerH);
                  return <Rect key={i} x={bx} y={padTop + innerH - bh} width={barW} height={bh} rx={Math.min(6, barW / 2)} fill={colors.accentDim} opacity={i === peak ? 1 : 0.7} />;
                })
              : (
                <>
                  <Path d={area} fill="url(#fill)" />
                  <Path d={line} fill="none" stroke={colors.accent} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                  {data.map((d, i) => (
                    <Circle key={i} cx={x(i)} cy={y(d.value)} r={i === peak ? 5 : 3} fill={i === peak ? colors.accent : colors.accentDim} />
                  ))}
                </>
              )}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="caption" muted style={{ fontSize: 11 }}>{data[0]?.label}</Text>
        <Text variant="caption" muted style={{ fontSize: 11 }}>Máx. {fmt(data[peak]?.value ?? 0)} · {data[peak]?.label}</Text>
        <Text variant="caption" muted style={{ fontSize: 11 }}>{data[n - 1]?.label}</Text>
      </View>
    </View>
  );
}
