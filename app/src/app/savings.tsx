import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { money, useCurrency } from '@/lib/currency';
import { useDesktop } from '@/lib/desktop';
import { useMyGroups } from '@/lib/groups';
import { planStats, useContribute, useContributions, useCreatePlan, useDeletePlan, useSavingsPlans, type Plan } from '@/lib/savings';
import { useTheme } from '@/theme';
import { Button, Card, Collapsible, Field, Row, Screen, Text } from '@/ui';
import { locale } from '@/lib/i18n';

const fmtDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00').getTime());

function PlanCard({ p, scopeName, canDelete }: { p: Plan; scopeName: string; canDelete: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const add = useContribute();
  const del = useDeletePlan();
  const hist = useContributions(p.id, open);
  const s = planStats(p);
  const track = colors.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)';
  const status = s.done ? '¡Meta cumplida!' : s.late ? `Venció hace ${Math.abs(s.daysLeft!)} días` : s.daysLeft !== null ? `${s.daysLeft} días restantes` : 'Sin fecha límite';
  const contribute = () => {
    const n = Number(amt.replace(',', '.'));
    if (!(n > 0)) return;
    add.mutate({ goalId: p.id, amount: n, note }, { onSuccess: () => { setAmt(''); setNote(''); } });
  };
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text variant="heading">{p.name}</Text>
          <Text variant="caption" muted>{scopeName}{p.deadline ? ` · meta ${fmtDate(p.deadline)}` : ''}</Text>
        </View>
        <Text variant="heading" color={s.done ? colors.accent : colors.text}>{(s.pct * 100).toFixed(0)}%</Text>
      </Row>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: track }}>
        <View style={{ width: `${s.pct * 100}%`, height: 10, borderRadius: 5, backgroundColor: s.late ? colors.danger : colors.accent }} />
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '700' }}>{money(p.saved)} <Text variant="caption" muted>de {money(p.target)}</Text></Text>
        <Text variant="caption" color={s.late ? colors.danger : colors.textMuted}>{status}</Text>
      </Row>
      {!s.done && s.perMonth ? (
        <Text variant="caption" muted>Para llegar a tiempo: {money(s.perMonth)} al mes o {money(s.perWeek ?? 0)} por semana. Faltan {money(s.remaining)}.</Text>
      ) : null}
      <Collapsible title="Aportar y ver historial">
        <View onLayout={() => setOpen(true)} style={{ gap: 12 }}>
          <Field icon="cash-outline" placeholder="Monto a aportar" value={amt} onChangeText={setAmt} keyboardType="decimal-pad" />
          <Field icon="create-outline" placeholder="Nota (opcional)" value={note} onChangeText={setNote} />
          {add.error ? <Text variant="caption" color={colors.danger}>{(add.error as Error).message}</Text> : null}
          <Button label="Aportar" icon="add" onPress={contribute} loading={add.isPending} />
          {hist.data?.length ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              {hist.data.map((c) => (
                <Row key={c.id} style={{ justifyContent: 'space-between' }}>
                  <Text variant="caption" muted>{fmtDate(c.date)}{c.note ? ` · ${c.note}` : ''}</Text>
                  <Text variant="caption" style={{ fontWeight: '700' }}>+{money(c.amount)}</Text>
                </Row>
              ))}
            </View>
          ) : null}
          {canDelete ? (
            <Button label="Eliminar plan" icon="trash-outline" variant="danger" onPress={() => del.mutate(p.id)} loading={del.isPending} />
          ) : null}
          {del.error ? <Text variant="caption" color={colors.danger}>{(del.error as Error).message}</Text> : null}
        </View>
      </Collapsible>
    </Card>
  );
}

export default function Savings() {
  useCurrency();
  const { colors } = useTheme();
  const router = useRouter();
  const desktop = useDesktop();
  const { data: plans, isLoading, error } = useSavingsPlans();
  const { data: groups } = useMyGroups();
  const create = useCreatePlan();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [scope, setScope] = useState('personal');
  const [msg, setMsg] = useState<string | null>(null);

  const submit = () => {
    setMsg(null);
    const t = Number(target.replace(',', '.'));
    if (name.trim().length < 2) return setMsg('Ponle un nombre al plan.');
    if (!(t > 0)) return setMsg('Escribe el monto que quieres ahorrar.');
    if (deadline && !validDate(deadline)) return setMsg('La fecha debe tener el formato AAAA-MM-DD, por ejemplo 2027-06-30.');
    if (deadline && deadline <= new Date().toISOString().slice(0, 10)) return setMsg('La fecha meta debe ser futura.');
    create.mutate({ name, target: t, deadline: deadline || null, groupId: scope === 'personal' ? null : scope }, {
      onSuccess: () => { setName(''); setTarget(''); setDeadline(''); setMsg('Plan creado.'); },
    });
  };
  const scopeName = (p: Plan) => (p.groupId ? (groups?.find((g) => g.id === p.groupId)?.name ?? 'Grupo') : 'Personal');
  const canDelete = (p: Plan) => !p.groupId || groups?.find((g) => g.id === p.groupId)?.role === 'admin';
  const writableGroups = (groups ?? []).filter((g) => g.role !== 'viewer');

  const form = (
    <Card>
      <Text variant="heading">Nuevo plan de ahorro</Text>
      <Field icon="flag-outline" placeholder="Nombre (ej. Viaje, laptop)" value={name} onChangeText={setName} />
      <Field icon="cash-outline" placeholder="Monto meta" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
      <Field icon="calendar-outline" placeholder="Fecha meta AAAA-MM-DD (opcional)" value={deadline} onChangeText={setDeadline} autoCapitalize="none" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[{ id: 'personal', name: 'Personal' }, ...writableGroups.map((g) => ({ id: g.id, name: g.name }))].map((s) => {
          const on = s.id === scope;
          return (
            <Pressable key={s.id} onPress={() => setScope(s.id)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
              <Text variant="caption" style={{ fontWeight: on ? '700' : '500' }}>{s.name}</Text>
            </Pressable>
          );
        })}
      </View>
      {msg ? <Text variant="caption" color={msg === 'Plan creado.' ? colors.accent : colors.danger}>{msg}</Text> : null}
      {create.error ? <Text variant="caption" color={colors.danger}>{(create.error as Error).message}</Text> : null}
      <Button label="Crear plan" icon="add-circle-outline" onPress={submit} loading={create.isPending} />
    </Card>
  );

  return (
    <Screen tabs={false}>
      {desktop ? null : (
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="chevron-back" size={22} color={colors.accent} />
          <Text color={colors.accent} style={{ fontWeight: '700' }}>Volver</Text>
        </Pressable>
      )}
      <View style={{ gap: 4 }}>
        <Text variant="title">Planes de ahorro</Text>
        <Text variant="caption" muted>Define una meta, una fecha y cuánto aportar. Personales o con tu grupo.</Text>
      </View>
      {error ? <Text variant="caption" color={colors.danger}>{(error as Error).message}</Text> : null}
      {isLoading ? <Text muted>Cargando…</Text> : null}
      <View style={desktop ? { flexDirection: 'row', gap: 22, alignItems: 'flex-start' } : { gap: 16 }}>
        <View style={desktop ? { flex: 1.5, gap: 22 } : { gap: 16 }}>
          {plans && !plans.length ? <Card><Text muted>Aún no tienes planes. Crea el primero con el formulario.</Text></Card> : null}
          {plans?.map((p) => <PlanCard key={p.id} p={p} scopeName={scopeName(p)} canDelete={canDelete(p)} />)}
        </View>
        <View style={desktop ? { flex: 1 } : undefined}>{form}</View>
      </View>
    </Screen>
  );
}
