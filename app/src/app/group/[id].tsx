import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, Share, View } from 'react-native';

import { ROLE_LABEL, useGroupMembers, useMyGroups, useSetGroupPhoto } from '@/lib/groups';
import { useTheme } from '@/theme';
import { Avatar, Button, Card, Row, Screen, Text } from '@/ui';

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { data: groups } = useMyGroups();
  const { data: members, isLoading } = useGroupMembers(id);
  const group = groups?.find((g) => g.id === id);
  const setPhoto = useSetGroupPhoto(id);

  const share = () =>
    Share.share({
      message: `Únete a mi grupo "${group?.name}" en Trackify con este código: ${group?.invite_code}`,
    });

  return (
    <Screen tabs={false}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name="chevron-back" size={22} color={colors.accent} />
        <Text color={colors.accent} style={{ fontWeight: '700' }}>Grupos</Text>
      </Pressable>

      <Row style={{ gap: 14 }}>
        <Pressable
          disabled={group?.role !== 'admin'}
          onPress={() => setPhoto.mutate()}
          accessibilityLabel="Cambiar foto del grupo">
          <Avatar uri={group?.photo_url} name={group?.name ?? 'G'} size={72} square />
          {group?.role === 'admin' ? (
            <View style={{ position: 'absolute', right: -4, bottom: -4, backgroundColor: colors.accent, borderRadius: 12, padding: 5 }}>
              <Ionicons name={setPhoto.isPending ? 'hourglass-outline' : 'camera'} size={13} color={colors.accentText} />
            </View>
          ) : null}
        </Pressable>
        <Text variant="title" style={{ flex: 1 }}>{group?.name ?? 'Grupo'}</Text>
      </Row>
      {setPhoto.error ? <Text variant="caption" color={colors.danger}>{(setPhoto.error as Error).message}</Text> : null}

      <Card>
        <Text variant="caption" muted>CÓDIGO DE INVITACIÓN</Text>
        <Text variant="title" style={{ letterSpacing: 4 }} selectable>{group?.invite_code ?? '—'}</Text>
        <Text variant="caption" muted>Compártelo con quien quieras que entre al grupo.</Text>
        <Button label="Compartir código" icon="share-outline" onPress={share} />
      </Card>

      <Card>
        <Text variant="heading">Miembros</Text>
        {isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {members?.map((m) => (
          <Row key={m.user_id} style={{ gap: 12 }}>
            <Avatar uri={m.avatar_url} name={m.name} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{m.name}</Text>
              <Text variant="caption" muted>{ROLE_LABEL[m.role]}</Text>
            </View>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
