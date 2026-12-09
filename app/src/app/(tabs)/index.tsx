import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useNotifications } from '@/lib/notifications';

import { useAuth } from '@/auth';
import { money, useCurrency, useProfileCurrency } from '@/lib/currency';
import { useSummary, type Tx } from '@/lib/finance';
import { useTheme } from '@/theme';
import { useDesktop } from '@/lib/desktop';
import { Card, Cols, Glass, Row, Screen, Text } from '@/ui';

function Tag({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: color + '26' }}>
      <Text variant="caption" color={color} style={{ fontSize: 10 }}>{label.toUpperCase()}</Text>
    </View>
  );
}

export function TxRow({ t, onPress }: { t: Tx; onPress?: () => void }) {
  useCurrency();
  const { colors } = useTheme();
  const income = t.amount > 0;
  return (
    <Pressable disabled={!onPress || t.deleted} onPress={onPress} style={{ opacity: t.deleted ? 0.6 : 1 }}>
    <Row style={{ gap: 12 }}>
      <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent + '24' }}>
        <Ionicons name={t.icon as never} size={20} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Row style={{ gap: 8 }}>
          <Text style={{ fontWeight: '700', textDecorationLine: t.deleted ? 'line-through' : 'none', flexShrink: 1 }}>{t.title}</Text>
          {t.deleted ? <Tag label="Eliminado" color={colors.danger} /> : t.edited ? <Tag label="Editado" color={colors.accent} /> : null}
        </Row>
        <Text variant="caption" muted>{t.category} · {t.date}</Text>
      </View>
      <Text style={{ fontWeight: '700', textDecorationLine: t.deleted ? 'line-through' : 'none' }}>{money(t.amount)}</Text>
    </Row>
    </Pressable>
  );
}

export default function Home() {
  useCurrency();
  const { colors } = useTheme();
  const { displayName, demo, session } = useAuth();
  useProfileCurrency(session?.user.id);
  const { data } = useSummary();
  const router = useRouter();
  const { data: notifs } = useNotifications();
  const unread = notifs?.filter((n) => !n.read).length ?? 0;
  const sum = data;
  const desktop = useDesktop();
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const stat = (label: string, value: number, icon: 'arrow-down-circle' | 'arrow-up-circle', c: string) => (
    <Card>
      <Row style={{ gap: 14 }}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c + '26', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={26} color={c} />
        </View>
        <View>
          <Text variant="caption" muted>{label}</Text>
          <Text variant="heading">{money(value)}</Text>
        </View>
      </Row>
    </Card>
  );
  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <Text variant="caption" muted>{desktop ? greet + ',' : 'Hola,'}</Text>
          <Text variant="title" color={colors.accent}>{displayName}</Text>
        </View>
        {!demo && !desktop ? (
          <Pressable onPress={() => router.push('/notifications' as never)} accessibilityLabel="Notificaciones" hitSlop={10}>
            <Ionicons name="notifications-outline" size={26} color={colors.text} />
            {unread ? (
              <View style={{ position: 'absolute', right: -2, top: -2, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: colors.accentText }}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </Row>

      {desktop ? (
        <Cols ratios={[1.6, 1]}>
          <Glass strong radius={32}>
            <View style={{ padding: 30, gap: 6 }}>
              <Text variant="caption" muted>SALDO TOTAL</Text>
              <Text variant="big" style={{ fontSize: 52, lineHeight: 60 }}>{money(sum?.balance ?? 0)}</Text>
              <Text variant="caption" muted>Ingresos menos gastos de todas tus cuentas</Text>
            </View>
          </Glass>
          <View style={{ gap: 22 }}>
            {stat('Ingresos', sum?.income ?? 0, 'arrow-down-circle', colors.accent)}
            {stat('Gastos', sum?.expense ?? 0, 'arrow-up-circle', colors.accentDim)}
          </View>
        </Cols>
      ) : (
      <Glass strong radius={32}>
        <View style={{ padding: 22, gap: 6 }}>
          <Text variant="caption" muted>SALDO TOTAL</Text>
          <Text variant="big">{money(sum?.balance ?? 0)}</Text>
          <Row style={{ gap: 12, marginTop: 10 }}>
            <Row style={{ gap: 6 }}>
              <Ionicons name="arrow-down-circle" size={20} color={colors.accent} />
              <View>
                <Text variant="caption" muted>Ingresos</Text>
                <Text style={{ fontWeight: '700' }}>{money(sum?.income ?? 0)}</Text>
              </View>
            </Row>
            <View style={{ width: 24 }} />
            <Row style={{ gap: 6 }}>
              <Ionicons name="arrow-up-circle" size={20} color={colors.accentDim} />
              <View>
                <Text variant="caption" muted>Gastos</Text>
                <Text style={{ fontWeight: '700' }}>{money(sum?.expense ?? 0)}</Text>
              </View>
            </Row>
          </Row>
        </View>
      </Glass>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: desktop ? 22 : 12 }}>
        {([['Cuentas', 'wallet-outline', '/accounts', 'Saldos y transferencias'], ['Reportes', 'bar-chart-outline', '/reports', 'Día, semana, mes y año'], ['Ahorro', 'flag-outline', '/savings', 'Planes con fecha meta'], ['Presupuestos', 'speedometer-outline', '/budgets', 'Topes por categoría'], ['Recurrentes', 'repeat-outline', '/recurring', 'Gastos automáticos']] as const).map(([label, icon, href, hint]) => (
          <Pressable key={label} style={{ flexBasis: desktop ? '15%' : '47%', flexGrow: 1 }} onPress={() => router.push(href as never)}>
            <Card>
              <Row style={{ gap: 12 }}>
                <Ionicons name={icon} size={24} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700' }} numberOfLines={1}>{label}</Text>
                  <Text variant="caption" muted numberOfLines={1}>{hint}</Text>
                </View>
              </Row>
            </Card>
          </Pressable>
        ))}
      </View>

      <Cols ratios={[1, 1]}>
      <Card>
        <Text variant="heading">Gastos del mes por categoría</Text>
        {!sum?.byCategory.length ? <Text variant="caption" muted>Aún no hay gastos este mes. Usa el botón + para agregar uno.</Text> : null}
        {sum?.byCategory.map((b) => {
          const pct = sum.expense ? b.spent / sum.expense : 0;
          const over = false;
          return (
            <View key={b.name} style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ fontWeight: '600' }}>{b.name}</Text>
                <Text variant="caption" color={colors.textMuted}>
                  {money(b.spent)}
                </Text>
              </Row>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }}>
                <View style={{ width: `${pct * 100}%`, height: 8, borderRadius: 4, backgroundColor: colors.accentDim }} />
              </View>
            </View>
          );
        })}
      </Card>

      <Card>
        <Text variant="heading">Últimos movimientos</Text>
        {!sum?.recent.length ? <Text variant="caption" muted>Sin movimientos todavía.</Text> : null}
        {sum?.recent.slice(0, desktop ? 8 : 5).map((t) => <TxRow key={t.id} t={t} />)}
      </Card>
      </Cols>

      {demo ? <Text variant="caption" muted style={{ textAlign: 'center' }}>Modo demo · datos de ejemplo</Text> : null}
    </Screen>
  );
}
