import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { money, useCurrency } from '@/lib/currency';
import { useDesktop } from '@/lib/desktop';
import { useSummary } from '@/lib/finance';
import { useMyGroups } from '@/lib/groups';
import { FREQ_LABEL, useCreateRule, useDeleteRule, useRules, useToggleRule, type Freq, type Rule } from '@/lib/recurring';
import { useTheme } from '@/theme';
import { Button, Card, Field, Row, Screen, Segmented, Text } from '@/ui';
import { PageHead } from '@/ui/page';
import { locale } from '@/lib/i18n';

const fmt = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00').getTime());
const today = () => new Date().toISOString().slice(0, 10);

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
      <Text variant="caption" style={{ fontWeight: on ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}

function RuleCard({ r, scope }: { r: Rule; scope: string }) {
  const { colors } = useTheme();
  const toggle = useToggleRule();
  const del = useDeleteRule();
  return (
    <Card>
      <Row style={{ gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent + '24' }}>
          <Ionicons name={r.type === 'income' ? 'arrow-down-circle' : 'repeat'} size={20} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', opacity: r.active ? 1 : 0.5 }}>{r.note || r.category || (r.type === 'income' ? 'Ingreso' : 'Gasto')}</Text>
          <Text variant="caption" muted>{FREQ_LABEL[r.frequency]} · {r.active ? `próximo ${fmt(r.nextDate)}` : 'en pausa'}{r.category ? ` · ${r.category}` : ''}</Text>
        </View>
        <Text style={{ fontWeight: '700' }}>{r.type === 'income' ? '' : '-'}{money(r.amount)}</Text>
      </Row>
      <Row style={{ gap: 10 }}>
        <View style={{ flex: 1 }}><Button label={r.active ? 'Pausar' : 'Reanudar'} icon={r.active ? 'pause' : 'play'} variant="glass" onPress={() => toggle.mutate({ id: r.id, active: !r.active })} loading={toggle.isPending} /></View>
        <View style={{ flex: 1 }}><Button label="Eliminar" icon="trash-outline" variant="danger" onPress={() => del.mutate(r.id)} loading={del.isPending} /></View>
      </Row>
      {toggle.error || del.error ? <Text variant="caption" color={colors.danger}>{((toggle.error ?? del.error) as Error).message}</Text> : null}
    </Card>
  );
}

export default function Recurring() {
  useCurrency();
  const { colors } = useTheme();
  const desktop = useDesktop();
  const [scope, setScope] = useState('personal');
  const { data: groups } = useMyGroups();
  const { data: sum } = useSummary();
  const { data: rules, isLoading, error } = useRules(scope);
  const create = useCreateRule();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [freq, setFreq] = useState<Freq>('monthly');
  const [start, setStart] = useState(today());
  const [cat, setCat] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const cats = (sum?.categories ?? []).filter((c) => c.kind === type);
  const writable = (groups ?? []).filter((g) => g.role !== 'viewer');

  const submit = () => {
    setMsg(null);
    const n = Number(amount.replace(',', '.'));
    if (!(n > 0)) return setMsg('Escribe el monto.');
    if (!validDate(start)) return setMsg('La fecha debe tener el formato AAAA-MM-DD.');
    create.mutate({ scope, type, amount: n, note, frequency: freq, nextDate: start, categoryId: scope === 'personal' ? cat : null }, {
      onSuccess: () => { setAmount(''); setNote(''); setCat(null); setMsg('Regla creada. Se registrará sola desde esa fecha.'); },
    });
  };

  const form = (
    <Card>
      <Text variant="heading">Nuevo movimiento recurrente</Text>
      <Segmented<'expense' | 'income'> value={type} onChange={(t) => { setType(t); setCat(null); }} options={[{ value: 'expense', label: 'Gasto' }, { value: 'income', label: 'Ingreso' }]} />
      <Field icon="cash-outline" placeholder="Monto" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      <Field icon="create-outline" placeholder="Nombre (ej. Alquiler, Netflix)" value={note} onChangeText={setNote} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(FREQ_LABEL) as Freq[]).map((f) => <Chip key={f} label={FREQ_LABEL[f]} on={f === freq} onPress={() => setFreq(f)} />)}
      </View>
      <Field icon="calendar-outline" placeholder="Primera fecha AAAA-MM-DD" value={start} onChangeText={setStart} autoCapitalize="none" />
      {scope === 'personal' && cats.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Sin categoría" on={cat === null} onPress={() => setCat(null)} />
          {cats.map((c) => <Chip key={c.id} label={c.name} on={cat === c.id} onPress={() => setCat(c.id)} />)}
        </View>
      ) : null}
      {msg ? <Text variant="caption" color={msg.startsWith('Regla') ? colors.accent : colors.danger}>{msg}</Text> : null}
      {create.error ? <Text variant="caption" color={colors.danger}>{(create.error as Error).message}</Text> : null}
      <Button label="Crear regla" icon="add-circle-outline" onPress={submit} loading={create.isPending} />
    </Card>
  );

  return (
    <Screen tabs={false}>
      <PageHead title="Gastos recurrentes" subtitle="Alquiler, suscripciones, sueldo: se registran solos en la fecha que elijas." />
      {writable.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[{ id: 'personal', name: 'Personal' }, ...writable.map((g) => ({ id: g.id, name: g.name }))].map((s) => <Chip key={s.id} label={s.name} on={s.id === scope} onPress={() => setScope(s.id)} />)}
        </View>
      ) : null}
      {error ? <Text variant="caption" color={colors.danger}>{(error as Error).message}</Text> : null}
      {isLoading ? <Text muted>Cargando…</Text> : null}
      <View style={desktop ? { flexDirection: 'row', gap: 22, alignItems: 'flex-start' } : { gap: 16 }}>
        <View style={desktop ? { flex: 1.5, gap: 22 } : { gap: 16 }}>
          {rules && !rules.length ? <Card><Text muted>Aún no hay movimientos recurrentes aquí.</Text></Card> : null}
          {rules?.map((r) => <RuleCard key={r.id} r={r} scope={scope} />)}
        </View>
        <View style={desktop ? { flex: 1 } : undefined}>{form}</View>
      </View>
    </Screen>
  );
}
