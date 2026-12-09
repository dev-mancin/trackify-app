import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, Share, View } from 'react-native';

import { money } from '@/lib/currency';
import { computeSplit, useGroupPaid } from '@/lib/split';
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
  const { data: paid } = useGroupPaid(id);
  const split = computeSplit(paid ?? {}, (members ?? []).map((m) => m.user_id));
  const nameOf = (uid: string) => members?.find((m) => m.user_id === uid)?.name ?? 'Miembro';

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
        <Text variant="heading">Reparto del mes</Text>
        <Text variant="caption" muted>Gastos del grupo divididos a partes iguales. Total {money(split.total)} · {money(split.share)} por persona.</Text>
        {members?.map((m) => {
          const v = split.net.find((n) => n.id === m.user_id)?.v ?? 0;
          return (
            <Row key={m.user_id} style={{ justifyContent: 'space-between' }}>
              <Text>{m.name}</Text>
              <Text variant="caption" color={v > 0.009 ? colors.income : v < -0.009 ? colors.danger : colors.text}>
                {v > 0.009 ? `le deben ${money(v)}` : v < -0.009 ? `debe ${money(-v)}` : 'al día'}
              </Text>
            </Row>
          );
        })}
        {split.debts.length ? <Text variant="caption" style={{ fontWeight: '700' }}>Para saldar:</Text> : <Text variant="caption" muted>Nadie debe nada por ahora.</Text>}
        {split.debts.map((d, i) => (
          <Text key={i} variant="caption">{nameOf(d.from)} → {nameOf(d.to)}: {money(d.amount)}</Text>
        ))}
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
