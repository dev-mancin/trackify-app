import {
  BackdropFilter,
  Blur,
  Canvas,
  Circle,
  Fill,
  Group,
  LinearGradient,
  RadialGradient,
  RoundedRect,
  RuntimeShader,
  Skia,
  rect,
  rrect,
  vec,
} from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { Glass, LIQUID } from '@/ui';

/**
 * Refracción tipo "liquid glass" (equivalente al filtro SVG feDisplacementMap + canales RGB):
 * - curva lo que hay detrás en los bordes del cristal (lente de caja redondeada),
 * - desplaza R, G y B con distinta fuerza (aberración cromática),
 * - el desenfoque se aplica en una segunda pasada.
 */
const SRC = `
uniform shader image;
uniform float2 size;
uniform float radius;
uniform float strength;

float sdRoundBox(float2 p, float2 b, float r) {
  float2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

half4 main(float2 xy) {
  float2 hs = size * 0.5;
  float2 p = xy - hs;
  float d = sdRoundBox(p, hs, radius);          // < 0 dentro del cristal
  float edge = clamp(-d / 30.0, 0.0, 1.0);         // 0 en el borde, 1 hacia el centro
  float bend = pow(1.0 - edge, 2.2);               // la deformación se concentra en el borde

  float2 e = float2(1.0, 0.0);
  float2 grad = float2(
    sdRoundBox(p + e.xy, hs, radius) - sdRoundBox(p - e.xy, hs, radius),
    sdRoundBox(p + e.yx, hs, radius) - sdRoundBox(p - e.yx, hs, radius)
  );
  float2 n = grad / (length(grad) + 0.0001);

  float2 off = -n * bend * strength;               // muestrea desde dentro: efecto lupa en el borde
  half4 r = image.eval(xy + off * 1.00);
  half4 g = image.eval(xy + off * 1.22);
  half4 b = image.eval(xy + off * 1.44);
  return half4(r.r, g.g, b.b, 1.0);
}
`;

export function LiquidLayer({
  width,
  height,
  radius,
  originX,
  originY,
}: {
  width: number;
  height: number;
  radius: number;
  /** Posición del cristal en la ventana, para dibujar el mismo fondo que hay detrás. */
  originX: number;
  originY: number;
}) {
  const { colors } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const effect = useMemo(() => Skia.RuntimeEffect.Make(SRC), []);
  if (!effect || width <= 0 || height <= 0) return null;

  // Mismas manchas de color que <Backdrop />, en coordenadas de ventana.
  const blobs = [
    { cx: 70, cy: 60, r: 170 },
    { cx: W - 40, cy: 430, r: 180 },
    { cx: 50, cy: H - 180, r: 160 },
  ];
  const clip = rrect(rect(0, 0, width, height), radius, radius);

  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      <Group transform={[{ translateX: -originX }, { translateY: -originY }]}>
        <Fill>
          <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[colors.bgTop, colors.bgBottom]} />
        </Fill>
        {blobs.map((b, i) => (
          <Circle key={i} cx={b.cx} cy={b.cy} r={b.r}>
            <RadialGradient c={vec(b.cx, b.cy)} r={b.r} colors={[colors.accent + (colors.dark ? '26' : '20'), colors.accent + '00']} />
          </Circle>
        ))}
      </Group>
      <BackdropFilter
        clip={clip}
        filter={<RuntimeShader source={effect} uniforms={{ size: [width, height], radius, strength: 30 }} />}
      />
      <BackdropFilter clip={clip} filter={<Blur blur={1.6} />} />
      {/* Borde de luz */}
      <RoundedRect x={1} y={1} width={width - 2} height={height - 2} r={radius} style="stroke" strokeWidth={1.5}>
        <LinearGradient
          start={vec(0, 0)}
          end={vec(width, height)}
          colors={['rgba(255,255,255,0.95)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.8)']}
        />
      </RoundedRect>
    </Canvas>
  );
}

/**
 * Panel con vidrio líquido: desenfoque real del contenido + refracción y aberración
 * cromática sobre el fondo + borde de luz. En iOS 26 usa el Liquid Glass nativo.
 */
export function LiquidPanel({
  radius = 34,
  strong = false,
  style,
  children,
}: {
  radius?: number;
  strong?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [box, setBox] = useState({ w: 0, h: 0, x: 0, y: 0 });
  const size = useRef({ w: 0, h: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const measure = () => ref.current?.measureInWindow((x, y) => setBox({ w: size.current.w, h: size.current.h, x, y }));
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  if (LIQUID) {
    return (
      <Glass radius={radius} strong={strong} style={style}>
        {children}
      </Glass>
    );
  }
  return (
    <View
      ref={ref}
      style={[{ borderRadius: radius, overflow: 'hidden' }, style]}
      onLayout={(e) => {
        size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
        measure();
        // vuelve a medir cuando termina la animación de entrada (el panel se desplaza)
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(measure, 520);
      }}>
      <Glass radius={radius} strong={strong} clear={!strong} intensity={100} style={StyleSheet.absoluteFill} />
      {box.w > 0 ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: strong ? 0.7 : 0.8 }]}>
          <LiquidLayer width={box.w} height={box.h} radius={radius} originX={box.x} originY={box.y} />
        </View>
      ) : null}
      {children}
    </View>
  );
}
