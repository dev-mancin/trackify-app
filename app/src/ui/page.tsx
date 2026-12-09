import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useDesktop } from '@/lib/desktop';
import { useTheme } from '@/theme';
import { Text } from '@/ui';

/** Enlace "Volver" (solo en celular; en PC se navega con la barra lateral) + título de pantalla. */
export function PageHead({ title, subtitle }: { title: string; subtitle?: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const desktop = useDesktop();
  return (
    <View style={{ gap: 12 }}>
      {desktop ? null : (
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="chevron-back" size={22} color={colors.accent} />
          <Text color={colors.accent} style={{ fontWeight: '700' }}>Volver</Text>
        </Pressable>
      )}
      <View style={{ gap: 4 }}>
        <Text variant="title">{title}</Text>
        {subtitle ? <Text variant="caption" muted>{subtitle}</Text> : null}
      </View>
    </View>
  );
}
