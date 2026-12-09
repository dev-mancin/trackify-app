import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useAdminMovements, useAdminOverview, useAdminUsers, useBroadcasts, useIsAdmin, useSendBroadcast } from '@/lib/admin';
import { CURRENCIES } from '@/lib/currency';
import { useTheme } from '@/theme';
import { Avatar, Button, Card, Collapsible, Field, Row, Screen, Segmented, Text } from '@/ui';
import { Chart } from '@/ui/chart';
import { locale } from '@/lib/i18n';

const nf = (n: number) => Math.round(n).toLocaleString(locale());
const KEY = 'trackify.admin.layout';

type Metric = 'signups' | 'movements' | 'rate';
type Layout = { metric: Metric; type: 'bars' | 'line'; hidden: string[] };
const DEFAULT: Layout = { metric: 'signups', type: 'bars', hidden: [] };
const BLOCKS = [
  { id: 'kpis', label: 'Indicadores', icon: 'grid-outline' },
  { id: 'chart', label: 'Gráfica', icon: 'bar-chart-outline' },
  { id: 'currencies', label: 'Ahorro por moneda', icon: 'cash-outline' },
  { id: 'send', label: 'Enviar aviso', icon: 'megaphone-outline' },
  { id: 'history', label: 'Avisos enviados', icon: 'time-outline' },
] as const;

function Kpi({ icon, label, value, hint, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; hint?: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={{ flexBasis: '47%', flexGrow: 1, minWidth: 140 }}>
      <Card style={{ minHeight: 132 }}>
        <Ionicons name={icon} size={20} color={colors.accent} />
        <View style={{ gap: 2 }}>
          <Text variant="heading">{value}</Text>
          <Text variant="caption" muted>{label}</Text>
        </View>
        {hint ? <Text variant="caption" muted style={{ fontSize: 11 }}>{hint}</Text> : null}
      </Card>
    </Pressable>
  );
}

function Bar({ label, value, max, right }: { label: string; value: number; max: number; right: string }) {
  const { colors } = useTheme();
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Text style={{ fontWeight: '700', flexShrink: 1 }}>{label}</Text>
        <Text variant="caption" muted>{right}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.dark ? 'rgba(255,255,255,0.08)' : 'rgba(22,28,36,0.08)', overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: 8, borderRadius: 4, backgroundColor: colors.accentDim }} />
      </View>
    </View>
  );
}

function Chip({ label, icon, on, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5,
        borderColor: on ? colors.accent : 'transparent',
        backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)',
      }}>
      <Ionicons name={on ? 'checkmark-circle' : icon} size={18} color={on ? colors.accent : colors.textMuted} />
      <Text variant="caption" style={{ fontWeight: on ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}

export default function Admin() {
  const router = useRouter();
  const { colors } = useTheme();
  const { data: isAdmin, isLoading: checking } = useIsAdmin();
  const ov = useAdminOverview(isAdmin === true);
  const mv = useAdminMovements(isAdmin === true);
  const list = useBroadcasts(isAdmin === true);
  const send = useSendBroadcast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [aud, setAud] = useState<'all' | 'families' | 'solo'>('all');
  const [done, setDone] = useState<string | null>(null);
  const [showUsers, setShowUsers] = useState(false);
  const [q, setQ] = useState('');
  const users = useAdminUsers(Boolean(isAdmin) && showUsers);
  const [layout, setLayout] = useState<Layout>(DEFAULT);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (!v) return;
      try { setLayout({ ...DEFAULT, ...JSON.parse(v) }); } catch { /* se ignora */ }
    });
  }, []);
  const update = (patch: Partial<Layout>) => {
    const next = { ...layout, ...patch };
    setLayout(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next));
  };
  const toggle = (id: string) => update({ hidden: layout.hidden.includes(id) ? layout.hidden.filter((h) => h !== id) : [...layout.hidden, id] });
  const shown = (id: string) => !layout.hidden.includes(id);

  const back = (
    <Pressable onPress={() => router.back()} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name="chevron-back" size={22} color={colors.accent} />
      <Text color={colors.accent} style={{ fontWeight: '700' }}>Volver</Text>
    </Pressable>
  );

  if (checking) return <Screen tabs={false}>{back}<Text muted>Verificando acceso…</Text></Screen>;
  if (!isAdmin) {
    return (
      <Screen tabs={false}>
        {back}
        <Text variant="title">Acceso restringido</Text>
        <Text muted>Esta sección es solo para el administrador de Trackify.</Text>
      </Screen>
    );
  }

  const d = ov.data;
  const rate = (c: { income: number; saved: number }) => (c.income > 0 ? (c.saved / c.income) * 100 : 0);
  const best = d?.currencies?.length ? [...d.currencies].sort((a, b) => rate(b) - rate(a))[0] : undefined;
  const series =
    layout.metric === 'signups' ? (d?.signups ?? []).map((s) => ({ label: s.day, value: s.n }))
    : layout.metric === 'movements' ? (mv.data ?? []).map((s) => ({ label: s.day, value: s.n }))
    : (d?.currencies ?? []).map((c) => ({ label: c.code, value: Math.max(0, rate(c)) }));
  const chartTitle = layout.metric === 'signups' ? 'Altas de personas · 14 días' : layout.metric === 'movements' ? 'Movimientos por día · 14 días' : 'Tasa de ahorro por moneda';

  const submit = () => {
    setDone(null);
    if (!title.trim() || !body.trim()) { setDone('Escribe un título y un mensaje.'); return; }
    send.mutate({ title: title.trim(), body: body.trim(), audience: aud }, {
      onSuccess: (n) => { setDone(`Aviso enviado a ${n} ${n === 1 ? 'persona' : 'personas'}.`); setTitle(''); setBody(''); },
    });
  };

  const blocks: { id: string; node: ReactNode }[] = [];
  if (d && shown('kpis')) blocks.push({
    id: 'kpis',
    node: (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        <Kpi icon="person-outline" label="Personas · ver lista" value={nf(d.users)} hint={`+${nf(d.new_7d)} en 7 días · toca para ver quiénes son`} onPress={() => setShowUsers((v) => !v)} />
        <Kpi icon="people-outline" label="Familias (2+ miembros)" value={nf(d.families)} hint={`${nf(d.groups)} grupos · ${d.avg_members} por grupo`} />
        <Kpi icon="pulse-outline" label="Activas en 30 días" value={nf(d.active_30d)} hint="registraron movimientos" />
        <Kpi icon="swap-vertical-outline" label="Movimientos" value={nf(d.movements)} hint={`${nf(d.movements_30d)} en 30 días`} />
        <Kpi icon="create-outline" label="Editados" value={nf(d.edited)} />
        <Kpi icon="trash-outline" label="Eliminados" value={nf(d.deleted)} />
        <Kpi icon="notifications-outline" label="Dispositivos con avisos" value={nf(d.push_devices)} />
        <Kpi icon="mail-outline" label="Correos confirmados" value={nf(d.confirmed)} />
      </View>
    ),
  });
  if (d && showUsers) blocks.push({
    id: 'users',
    node: (
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="heading">Usuarios registrados{users.data ? ` (${users.data.length})` : ''}</Text>
          <Pressable onPress={() => setShowUsers(false)} hitSlop={10} accessibilityLabel="Cerrar lista"><Ionicons name="close" size={22} color={colors.textMuted} /></Pressable>
        </Row>
        <Field icon="search-outline" placeholder="Buscar por nombre o correo" value={q} onChangeText={setQ} autoCapitalize="none" />
        {users.isLoading ? <Text muted>Cargando…</Text> : null}
        {users.error ? <Text variant="caption" color={colors.danger}>{(users.error as Error).message}</Text> : null}
        <View style={{ gap: 14 }}>
          {(users.data ?? []).filter((u) => (u.name + ' ' + u.email).toLowerCase().includes(q.trim().toLowerCase())).map((u) => (
            <Row key={u.id} style={{ gap: 12 }}>
              <Avatar name={u.name} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700' }} numberOfLines={1}>{u.name}</Text>
                <Text variant="caption" muted numberOfLines={1}>{u.email}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="caption" style={{ fontSize: 12 }}>{new Date(u.created_at).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                <Text variant="caption" muted style={{ fontSize: 11 }}>{u.confirmed ? 'Confirmado' : 'Sin confirmar'}</Text>
              </View>
            </Row>
          ))}
        </View>
      </Card>
    ),
  });
  if (d && shown('chart')) blocks.push({
    id: 'chart',
    node: (
      <Card style={{}}>
        <Text variant="heading">{chartTitle}</Text>
        <Segmented<Metric> value={layout.metric} onChange={(metric) => update({ metric })} options={[{ value: 'signups', label: 'Altas' }, { value: 'movements', label: 'Movimientos' }, { value: 'rate', label: 'Ahorro %' }]} />
        <Segmented<'bars' | 'line'> value={layout.type} onChange={(type) => update({ type })} options={[{ value: 'bars', label: 'Barras' }, { value: 'line', label: 'Línea' }]} />
        {series.length ? <Chart data={series} type={layout.type} format={layout.metric === 'rate' ? (v) => `${v.toFixed(1)}%` : undefined} /> : <Text variant="caption" muted>Sin datos todavía.</Text>}
      </Card>
    ),
  });
  if (d && shown('currencies')) blocks.push({
    id: 'currencies',
    node: (
      <Card>
        <Text variant="heading">¿En qué moneda se ahorra más?</Text>
        {best ? <Text variant="caption" muted>Mayor tasa de ahorro: {best.code} ({rate(best).toFixed(1)}% de lo que ingresa). La tasa permite comparar monedas distintas sin convertirlas.</Text> : <Text variant="caption" muted>Sin datos todavía.</Text>}
        <View style={{ gap: 16, marginTop: 4 }}>
          {[...d.currencies].sort((a, b) => rate(b) - rate(a)).map((c) => {
            const sym = CURRENCIES.find((x) => x.code === c.code)?.symbol ?? c.code;
            return <Bar key={c.code} label={`${c.code} · ${c.users} ${c.users === 1 ? 'persona' : 'personas'}`} value={Math.max(0, rate(c))} max={Math.max(1, ...d.currencies.map(rate))} right={`${rate(c).toFixed(1)}% · ${sym} ${nf(c.saved)}`} />;
          })}
        </View>
      </Card>
    ),
  });
  if (shown('send')) blocks.push({
    id: 'send',
    node: (
      <Card>
        <Text variant="heading">Enviar aviso a los usuarios</Text>
        <Text variant="caption" muted>Llega como notificación dentro de la app y como aviso en el celular.</Text>
        <Segmented value={aud} onChange={setAud} options={[{ value: 'all', label: 'Todos' }, { value: 'families', label: 'Familias' }, { value: 'solo', label: 'Sin grupo' }]} />
        <Field icon="megaphone-outline" placeholder="Título (máx. 80)" value={title} onChangeText={setTitle} maxLength={80} />
        <Field icon="chatbubble-outline" placeholder="Mensaje (máx. 400)" value={body} onChangeText={setBody} maxLength={400} multiline />
        {send.error ? <Text variant="caption" color={colors.danger}>{(send.error as Error).message}</Text> : null}
        {done ? <Text variant="caption" color={colors.accent}>{done}</Text> : null}
        <Button label="Enviar aviso" icon="send" onPress={submit} loading={send.isPending} />
      </Card>
    ),
  });
  if (shown('history')) blocks.push({
    id: 'history',
    node: (
      <Card>
        <Text variant="heading">Avisos enviados</Text>
        {!list.data?.length ? <Text variant="caption" muted>Aún no has enviado avisos.</Text> : null}
        <View style={{ gap: 16 }}>
          {list.data?.map((b) => (
            <View key={b.id} style={{ gap: 4 }}>
              <Text style={{ fontWeight: '700' }}>{b.title}</Text>
              <Text variant="caption" muted>{b.body}</Text>
              <Text variant="caption" muted style={{ fontSize: 11 }}>{new Date(b.created_at).toLocaleString(locale())} · {b.audience === 'all' ? 'Todos' : b.audience === 'families' ? 'Familias' : 'Sin grupo'} · {b.recipients} destinatarios</Text>
            </View>
          ))}
        </View>
      </Card>
    ),
  });

  return (
    <Screen tabs={false}>
      {back}
      <View style={{ gap: 6 }}>
        <Text variant="title">Panel de administrador</Text>
        <Text variant="caption" muted>Solo estadísticas de uso. No se muestran movimientos ni datos personales.</Text>
      </View>
      <Card>
        <Collapsible title="Personalizar panel" right={<Ionicons name="options-outline" size={20} color={colors.accent} />}>
          <Text variant="caption" muted>Elige qué bloques ver. La gráfica se cambia dentro de su tarjeta. Tu elección se guarda en este dispositivo.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {BLOCKS.map((b) => <Chip key={b.id} label={b.label} icon={b.icon} on={shown(b.id)} onPress={() => toggle(b.id)} />)}
          </View>
        </Collapsible>
      </Card>
      {ov.isLoading ? <Text muted>Cargando…</Text> : null}
      {ov.error ? <Text variant="caption" color={colors.danger}>{(ov.error as Error).message}</Text> : null}
      {blocks.map((b) => <View key={b.id}>{b.node}</View>)}
    </Screen>
  );
}
