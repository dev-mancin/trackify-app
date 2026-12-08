import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

/**
 * Liquid glass para la web: desenfoque + saturación del fondo, brillo en los bordes (inset),
 * reflejo superior y sombra suave. Equivale al panel Skia de la app nativa.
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
  const { colors } = useTheme();
  const d = colors.dark;
  const tint = d ? (strong ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)') : strong ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.45)';
  const edge = d ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.9)';
  const edgeLow = d ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const web = {
    backgroundImage: `linear-gradient(180deg, ${d ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.6)'} 0%, rgba(255,255,255,0) 45%)`,
    backgroundColor: tint,
    backdropFilter: 'blur(22px) saturate(180%) brightness(1.06)',
    WebkitBackdropFilter: 'blur(22px) saturate(180%) brightness(1.06)',
    boxShadow: `inset 0 1px 1px ${edge}, inset 0 -1px 1px ${edgeLow}, inset 0 0 18px ${d ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.35)'}, 0 10px 30px rgba(0,0,0,${d ? 0.35 : 0.12})`,
    borderRadius: radius,
  } as object;
  return <View style={[{ borderRadius: radius }, web, style]}>{children}</View>;
}
