import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { ROLE_LABEL, useMyGroups } from '@/lib/groups';
import { useTheme } from '@/theme';
import { useDesktop } from '@/lib/desktop';
import { Avatar, Button, Card, Row, Screen, Text } from '@/ui';

export default function Groups() {
  const { colors } = useTheme();
  const router = useRouter();
  const { data: groups, isLoading, error, refetch } = useMyGroups();
  const desktop = useDesktop();

  return (
    <Screen>
      <Text variant="title">Grupos</Text>
      <Text muted>Gestiona gastos en conjunto con tu familia o pareja.</Text>

      {isLoading ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 20 }} /> : null}
      {error ? (
        <Card>
          <Text color={colors.danger}>No se pudieron cargar los grupos.</Text>
          <Text variant="caption" muted>{(error as Error).message}</Text>
          <Button label="Reintentar" variant="glass" onPress={() => refetch()} />
        </Card>
      ) : null}

      {groups?.length === 0 ? (
        <Card>
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 10 }}>
            <Ionicons name="people-circle-outline" size={52} color={colors.accent} />
            <Text variant="heading">Aún no tienes grupos</Text>
            <Text muted style={{ textAlign: 'center' }}>
              Crea uno e invita a tu familia con un código, o únete a uno existente.
            </Text>
          </View>
        </Card>
      ) : null}

      <View style={desktop ? { flexDirection: 'row', flexWrap: 'wrap', gap: 22 } : { gap: 16 }}>
      {groups?.map((g) => (
        <Pressable key={g.id} style={desktop ? { width: '31.8%', minWidth: 280, flexGrow: 1 } : undefined} onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } } as never)}>
          <Card>
            <Row style={{ gap: 14 }}>
              <Avatar uri={g.photo_url} name={g.name} size={48} square />
              <View style={{ flex: 1 }}>
                <Text variant="heading">{g.name}</Text>
                <Text variant="caption" muted>
                  {g.members} {g.members === 1 ? 'miembro' : 'miembros'} · {ROLE_LABEL[g.role]}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Row>
          </Card>
        </Pressable>
      ))}
      </View>

      <View style={desktop ? { flexDirection: 'row', gap: 16, maxWidth: 560 } : { gap: 16 }}>
      <View style={desktop ? { flex: 1 } : undefined}><Button label="Crear grupo" icon="add-circle-outline" onPress={() => router.push({ pathname: '/group-form', params: { mode: 'create' } } as never)} /></View>
      <View style={desktop ? { flex: 1 } : undefined}><Button label="Unirme con código" icon="key-outline" variant="glass" onPress={() => router.push({ pathname: '/group-form', params: { mode: 'join' } } as never)} /></View>
      </View>
    </Screen>
  );
}
