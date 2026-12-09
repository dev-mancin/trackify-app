import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { useMarkAllRead, useNotifications } from '@/lib/notifications';
import { useTheme } from '@/theme';
import { Card, Row, Screen, Text } from '@/ui';

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  if (m < 1440) return `hace ${Math.round(m / 60)} h`;
  return `hace ${Math.round(m / 1440)} d`;
}

export default function Notifications() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data, isLoading } = useNotifications();
  const markAll = useMarkAllRead();
  useEffect(() => {
    if (data?.some((n) => !n.read)) markAll.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.length]);

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name="chevron-back" size={22} color={colors.accent} />
        <Text color={colors.accent} style={{ fontWeight: '700' }}>Volver</Text>
      </Pressable>
      <Text variant="title">Notificaciones</Text>
      <Card>
        {isLoading ? <Text muted>Cargando…</Text> : null}
        {!isLoading && !data?.length ? <Text variant="caption" muted>Aún no tienes avisos. Aparecerán cuando alguien de tus grupos registre un gasto o ingreso, o se una a la familia.</Text> : null}
        {data?.map((n) => (
          <Row key={n.id} style={{ gap: 12, alignItems: 'flex-start' }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
              <Ionicons name={n.kind === 'member' ? 'person-add' : n.kind === 'admin' ? 'megaphone' : n.kind === 'budget' ? 'speedometer' : 'swap-vertical'} size={18} color={colors.textMuted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{n.title}</Text>
              <Text variant="caption" muted>{n.body}</Text>
              <Text variant="caption" muted style={{ fontSize: 11 }}>{ago(n.created_at)}</Text>
            </View>
            {!n.read ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, marginTop: 6 }} /> : null}
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
