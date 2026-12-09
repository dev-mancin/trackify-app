import { tr, trChildren, useLang } from '@/lib/i18n';
import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView, BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, FadeInDown, Keyframe, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Children, createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  Image,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDesktop } from '@/lib/desktop';
import { useTheme } from '@/theme';

/** true en iPhone con iOS 26+: usa el Liquid Glass nativo de Apple. */
export const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();

/** Referencia al "blur target" (lo que se desenfoca detrás del cristal en Android). */
export const BlurTargetCtx = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null);

/** Dentro de un SolidPanel las superficies de cristal se vuelven planas. */
const FlatCtx = createContext(false);

/** Panel de fondo sólido (color del tema) con un degradado del color de acento arriba. */
export function SolidPanel({ radius = 34, children }: { radius?: number; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <FlatCtx.Provider value>
      <View
        style={{
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: colors.dark ? '#171B20' : '#F5F7F9',
          borderWidth: 1,
          borderColor: colors.dark ? 'rgba(255,255,255,0.10)' : 'rgba(22,28,36,0.08)',
          shadowColor: '#000',
          shadowOpacity: 0.3,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 12 },
          elevation: 16,
        }}>
        <LinearGradient
          pointerEvents="none"
          colors={[colors.accent + (colors.dark ? '24' : '1A'), colors.accent + '00']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.6, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        {children}
      </View>
    </FlatCtx.Provider>
  );
}

/** Fondo con degradado y manchas de color: es lo que se "distorsiona" detrás del cristal. */
export function Backdrop() {
  const { colors } = useTheme();
  const o = colors.dark ? 0.13 : 0.11; // muy tenue
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <LinearGradient colors={[colors.bgTop, colors.bgBottom]} style={StyleSheet.absoluteFill} />
      <SoftBlob style={{ top: -110, left: -100 }} size={340} color={colors.accent} opacity={o} />
      <SoftBlob style={{ top: 250, right: -140 }} size={360} color={colors.accent} opacity={o} />
      <SoftBlob style={{ bottom: 20, left: -110 }} size={320} color={colors.accent} opacity={o} />
    </View>
  );
}

function hexToRgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Círculo con los bordes degradados: capas concéntricas que se desvanecen hacia fuera. */
function SoftBlob({ size, color, opacity, style }: { size: number; color: string; opacity: number; style: ViewStyle }) {
  if (Platform.OS === 'web') {
    // En la web un degradado radial real: sin escalones.
    const rgba = hexToRgba(color, opacity * 1.6);
    return (
      <View
        style={[
          { position: 'absolute', width: size, height: size, borderRadius: size / 2 },
          { backgroundImage: `radial-gradient(closest-side, ${rgba}, rgba(0,0,0,0))` } as ViewStyle,
          style,
        ]}
      />
    );
  }
  const layers = 9;
  return (
    <View style={[{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      {Array.from({ length: layers }, (_, k) => {
        const d = size * (1 - k / layers);
        return <View key={k} style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2, backgroundColor: color, opacity: opacity / layers * 1.6 }} />;
      })}
    </View>
  );
}

/** Pantalla con fondo y scroll; deja espacio para la barra flotante (en PC no hay barra flotante). */
export function Screen({ children, tabs = true }: { children: ReactNode; tabs?: boolean }) {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  // El fondo (<Backdrop />) vive en la raíz de la app y no se mueve al navegar.
  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + (desktop ? 40 : 16),
          paddingBottom: desktop ? 56 : (tabs ? 130 : 40) + insets.bottom,
          paddingHorizontal: desktop ? 48 : 20,
          gap: desktop ? 22 : 16,
          width: '100%',
          maxWidth: desktop ? 1180 : undefined,
          alignSelf: 'center',
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {Children.toArray(children).map((child, i) => (
          <Animated.View key={i} entering={FadeInDown.delay(60 + i * 70).springify().damping(11).stiffness(150).mass(0.9)}>
            {child}
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * Columnas en PC (cada hijo es una columna, con `ratios` de ancho); apilado en el celular.
 * Cada hijo se envuelve en un contenedor con separación, así que puede llevar varias tarjetas.
 */
export function Cols({ children, ratios, gap = 22 }: { children: ReactNode; ratios?: number[]; gap?: number }) {
  const desktop = useDesktop();
  const items = Children.toArray(children);
  return (
    <View style={desktop ? { flexDirection: 'row', gap, alignItems: 'flex-start' } : { gap: 16 }}>
      {items.map((c, i) => (
        <View key={i} style={desktop ? { flex: ratios?.[i] ?? 1, minWidth: 0, gap } : { gap: 16 }}>{c}</View>
      ))}
    </View>
  );
}

/** Superficie de cristal: desenfoque + tinte + borde brillante. */
export function Glass({
  children,
  style,
  radius = 28,
  strong = false,
  clear = false,
  intensity = 55,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  strong?: boolean;
  /** Cristal más transparente y con más desenfoque: lo de atrás se ve deformado (barras flotantes). */
  clear?: boolean;
  intensity?: number;
}) {
  const { colors } = useTheme();
  const target = useContext(BlurTargetCtx);
  const flat = useContext(FlatCtx);
  if (flat) {
    return (
      <View
        style={[
          {
            borderRadius: radius,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: colors.dark ? 'rgba(255,255,255,0.10)' : 'rgba(22,28,36,0.10)',
            backgroundColor: colors.dark ? 'rgba(255,255,255,0.06)' : 'rgba(22,28,36,0.045)',
          },
          style,
        ]}>
        {children}
      </View>
    );
  }
  if (LIQUID) {
    return (
      <GlassView
        glassEffectStyle={clear ? 'clear' : 'regular'}
        colorScheme={colors.dark ? 'dark' : 'light'}
        style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View
      style={[
        {
          borderRadius: radius,
          overflow: 'hidden',
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderColor: colors.glassBorder,
        },
        style,
      ]}>
      <BlurView
        intensity={intensity}
        tint={colors.glassTint}
        blurReductionFactor={clear ? 1.6 : 3}
        blurTarget={target ?? undefined}
        blurMethod={target ? 'dimezisBlurView' : 'none'}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: clear
              ? colors.dark ? 'rgba(20,22,44,0.28)' : 'rgba(255,255,255,0.18)'
              : strong ? colors.glassStrongFill : colors.glassFill,
          },
        ]}
      />
      {/* Reflejo de luz en el borde superior, como el cristal líquido */}
      <LinearGradient
        pointerEvents="none"
        colors={[colors.dark ? 'rgba(255,255,255,0.16)' : clear ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0)']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.6, y: 0.9 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}


/** Botón burbuja: esfera de cristal con desenfoque, borde de luz y reflejo especular. */
export function GlassBubble({
  size = 56,
  active = false,
  tint,
  onPress,
  children,
  label,
}: {
  size?: number;
  active?: boolean;
  /** Color de tinte del cristal (p. ej. el acento). */
  tint?: string;
  onPress: () => void;
  children?: ReactNode;
  label?: string;
}) {
  const { colors } = useTheme();
  const target = useContext(BlurTargetCtx);
  const lift = useSharedValue(active ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => {
    lift.value = withSpring(active ? 1 : 0, { damping: 14, stiffness: 190 });
  }, [active, lift]);
  const anim = useAnimatedStyle(() => ({
    transform: [{ translateY: -6 * lift.value }, { scale: (1 + 0.1 * lift.value) * press.value }],
  }));
  const fill = tint
    ? tint
    : active
      ? colors.dark ? 'rgba(129,131,255,0.30)' : 'rgba(91,91,240,0.22)'
      : colors.dark ? 'rgba(20,22,44,0.25)' : 'rgba(255,255,255,0.16)';
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          shadowColor: active ? colors.accent : '#000',
          shadowOpacity: active ? 0.4 : 0.22,
          shadowRadius: active ? 18 : 14,
          shadowOffset: { width: 0, height: 8 },
          elevation: active ? 14 : 8,
        },
        anim,
      ]}>
      <Pressable
        accessibilityLabel={label}
        onPressIn={() => (press.value = withSpring(0.9, { damping: 15, stiffness: 300 }))}
        onPressOut={() => (press.value = withSpring(1, { damping: 12, stiffness: 220 }))}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
        style={{ flex: 1 }}>
        {LIQUID ? (
          <GlassView
            isInteractive
            glassEffectStyle="clear"
            colorScheme={colors.dark ? 'dark' : 'light'}
            tintColor={tint ?? (active ? colors.accent + '66' : undefined)}
            style={{ flex: 1, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
            {children}
          </GlassView>
        ) : (
        <View
          style={{
            flex: 1,
            borderRadius: size / 2,
            overflow: 'hidden',
            borderWidth: 1.5,
            borderColor: colors.dark ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.95)',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <BlurView
            intensity={100}
            tint={colors.glassTint}
            blurReductionFactor={1.4}
            blurTarget={target ?? undefined}
            blurMethod={target ? 'dimezisBlurView' : 'none'}
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
          {/* Volumen: luz arriba-izquierda, sombra interior abajo-derecha */}
          <LinearGradient
            pointerEvents="none"
            colors={[
              colors.dark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.75)',
              'rgba(255,255,255,0)',
              colors.dark ? 'rgba(0,0,0,0.35)' : 'rgba(40,40,120,0.16)',
            ]}
            locations={[0, 0.5, 1]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {/* Reflejo especular */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255,255,255,0.75)', 'rgba(255,255,255,0)']}
            style={{
              position: 'absolute',
              top: size * 0.07,
              left: size * 0.17,
              width: size * 0.5,
              height: size * 0.24,
              borderRadius: size,
              transform: [{ rotate: '-18deg' }],
            }}
          />
          {children}
        </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/**
 * Panel que se abre encima de lo que haya en pantalla: el fondo se atenúa suavemente
 * y el contenido aparece con un fundido corto y un desplazamiento mínimo.
 */
export function Sheet({
  onClose,
  children,
}: {
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const p = useSharedValue(0);
  const closing = useRef(false);
  useEffect(() => {
    p.value = withSpring(1, { damping: 13, stiffness: 160, mass: 0.8 });
  }, [p]);
  const desktop = useDesktop();
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    p.value = withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) });
    setTimeout(onClose, 190);
  };
  const dim = useAnimatedStyle(() => ({ opacity: p.value }));
  const body = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.6),
    transform: [{ translateY: (1 - p.value) * 26 }, { scale: 0.96 + 0.04 * p.value }],
  }));
  return (
    <KeyboardAvoidingView style={StyleSheet.absoluteFill} behavior="padding" pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,10,22,0.3)' }, dim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
      </Animated.View>
      <View style={{ flex: 1, justifyContent: desktop ? 'center' : 'flex-end' }} pointerEvents="box-none">
        <Animated.View style={[desktop ? { margin: 14, width: '100%', maxWidth: 520, alignSelf: 'center' } : { margin: 14, marginBottom: 28 }, body]}>{children(close)}</Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Glass radius={18} style={style}><View style={styles.cardInner}>{children}</View></Glass>;
}

type TextProps = ComponentProps<typeof RNText> & {
  variant?: 'title' | 'heading' | 'body' | 'caption' | 'big';
  muted?: boolean;
  color?: string;
};
export function Text({ variant = 'body', muted, color, style, children, ...rest }: TextProps) {
  const { colors } = useTheme();
  const lang = useLang(); // se vuelve a dibujar al cambiar de idioma (y entra como dependencia)
  const base: TextStyle = {
    color: color ?? (muted ? colors.textMuted : colors.text),
    ...variants[variant],
  };
  const flat = StyleSheet.flatten([base, style]) as TextStyle;
  const w = Number(flat.fontWeight ?? 400);
  const fontFamily = w >= 700 ? 'InstrumentSans_700Bold' : w >= 600 ? 'InstrumentSans_600SemiBold' : w >= 500 ? 'InstrumentSans_500Medium' : 'InstrumentSans_400Regular';
  return <RNText {...rest} style={[base, style, { fontFamily, fontWeight: undefined }]}>{trChildren(children, lang)}</RNText>;
}

const variants: Record<NonNullable<TextProps['variant']>, TextStyle> = {
  big: { fontSize: 38, fontWeight: '800', letterSpacing: -1 },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6 },
  heading: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 15, fontWeight: '500' },
  caption: { fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  icon,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'glass' | 'danger';
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  const danger = variant === 'danger';
  const content = (
    <View style={styles.btnInner}>
      {icon ? <Ionicons name={icon} size={18} color={primary ? colors.accentText : danger ? colors.danger : colors.text} /> : null}
      <Text style={{ fontWeight: '700', color: primary ? colors.accentText : danger ? colors.danger : colors.text }}>
        {loading ? 'Un momento…' : label}
      </Text>
    </View>
  );
  return (
    <Bounce
      disabled={loading}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}>
      {primary ? (
        <View style={[styles.btn, { backgroundColor: colors.accent, borderRadius: 12 }]}>{content}</View>
      ) : (
        <Glass radius={18} style={[styles.btnGlass, danger && { backgroundColor: colors.danger + '1F' }]}>{content}</Glass>
      )}
    </Bounce>
  );
}

export function Field(props: TextInputProps & { icon?: keyof typeof Ionicons.glyphMap }) {
  const { colors } = useTheme();
  const { icon, style, secureTextEntry, placeholder, accessibilityLabel, ...rest } = props;
  const lang = useLang();
  const [shown, setShown] = useState(false);
  return (
    <Glass radius={18}>
      <View style={styles.field}>
        {icon ? <Ionicons name={icon} size={18} color={colors.textMuted} /> : null}
        <TextInput
          placeholderTextColor={colors.textMuted}
          {...rest}
          placeholder={placeholder ? tr(placeholder, lang) : placeholder}
          accessibilityLabel={accessibilityLabel ? tr(accessibilityLabel, lang) : accessibilityLabel}
          secureTextEntry={secureTextEntry && !shown}
          style={[{ flex: 1, color: colors.text, fontSize: 16, paddingVertical: 14 }, style]}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setShown((v) => !v)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={tr(shown ? 'Ocultar contraseña' : 'Mostrar contraseña', lang)}>
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </Glass>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <Glass radius={16}>
      <View style={styles.segRow}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => {
                Haptics.selectionAsync();
                onChange(o.value);
              }}
              style={[styles.seg, options.length > 3 && { flexBasis: 'auto', flexShrink: 0 }, active && { backgroundColor: colors.accent }]}>
              <Text variant="caption" numberOfLines={1} style={{ color: active ? colors.accentText : colors.text, fontSize: options.length > 3 ? 11.5 : 13, textAlign: 'center' }}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  blob: { position: 'absolute', borderRadius: 999 },
  cardInner: { padding: 18, gap: 12 },
  btn: { borderRadius: 18, paddingVertical: 15, alignItems: 'center' },
  btnGlass: { paddingVertical: 15 },
  btnInner: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  segRow: { flexDirection: 'row', padding: 4, gap: 4 },
  seg: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, paddingVertical: 10, paddingHorizontal: 2, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

/** Foto redonda o cuadrada con inicial como respaldo. */
export function Avatar({ uri, name, size = 40, square = false }: { uri?: string | null; name: string; size?: number; square?: boolean }) {
  const { colors } = useTheme();
  const r = square ? size * 0.28 : size / 2;
  const [bad, setBad] = useState(false);
  if (uri && !bad) return <Image onError={() => setBad(true)} source={{ uri }} style={{ width: size, height: size, borderRadius: r, backgroundColor: colors.glassFill }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: colors.accent + '2E', alignItems: 'center', justifyContent: 'center' }}>
      <RNText style={{ fontWeight: '800', fontSize: size * 0.4, color: colors.accent }}>{name.slice(0, 1).toUpperCase()}</RNText>
    </View>
  );
}

/** Rebote al pulsar (equivale al `--bounce` de Base & Build: baja a .94 y vuelve con overshoot). */
export function Bounce({ children, onPress, disabled, style }: { children: ReactNode; onPress?: () => void; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const k = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: k.value }] }));
  return (
    <Animated.View style={[a, style]}>
      <Pressable
        disabled={disabled}
        onPressIn={() => (k.value = withTiming(0.94, { duration: 90 }))}
        onPressOut={() => (k.value = withSpring(1, { damping: 7, stiffness: 260 }))}
        onPress={onPress}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Despliegue sutil: fundido corto con un desplazamiento mínimo. */
const OPEN_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -5 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.out(Easing.quad) },
}).duration(200);

/** Sección desplegable: cabecera con título (y vista previa a la derecha) y contenido que se abre con animación. */
export function Collapsible({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const p = useSharedValue(0);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${p.value * 90}deg` }] }));
  return (
    <View>
      <Pressable
        onPress={() => {
          const next = !open;
          setOpen(next);
          p.value = withTiming(next ? 1 : 0, { duration: 180, easing: Easing.out(Easing.quad) });
        }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="heading">{title}</Text>
          <Row style={{ gap: 10 }}>
            {right}
            <Animated.View style={chevron}>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Animated.View>
          </Row>
        </Row>
      </Pressable>
      {open ? (
        <Animated.View entering={OPEN_IN} style={{ marginTop: 14, gap: 12 }}>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}
