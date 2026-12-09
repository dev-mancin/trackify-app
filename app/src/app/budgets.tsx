import { useState } from 'react';
import { View } from 'react-native';

import { money, useCurrency } from '@/lib/currency';
import { useDesktop } from '@/lib/desktop';
import { useBudgets, useSetBudget, type BudgetRow } from '@/lib/budgets';
import { useTheme } from '@/theme';
import { Button, Card, Field, Row, Screen, Text } from '@/ui';
import { PageHead } from '@/ui/page';

function Item({ b }: { b: BudgetRow }) {
  const { colors } = useTheme();
  const set = useSetBudget();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(b.limit ? String(b.limit) : '');
  const pct = b.limit ? b.spent / b.limit : 0;
  const over = b.limit != null && b.spent > b.limit;
  const warn = !over && pct >= 0.8;
  const bar = over ? colors.danger : warn ? '#F59E0B' : colors.accent;
  const save = (amount: number) => set.mutate({ categoryId: b.categoryId, amount }, { onSuccess: () => setEdit(false) });
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', gap: 10 }}>
        <Row style={{ gap: 10, flex: 1 }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: b.color }} />
          <Text variant="heading">{b.name}</Text>
        </Row>
        {b.limit ? <Text variant="caption" color={over ? colors.danger : colors.textMuted} style={{ fontWeight: '700' }}>{(pct * 100).toFixed(0)}%</Text> : <Text variant="caption" muted>Sin presupuesto</Text>}
      </Row>
      {b.limit ? (
        <>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }}>
            <View style={{ width: `${Math.min(100, pct * 100)}%`, height: 10, borderRadius: 5, backgroundColor: bar }} />
          </View>
          <Text variant="caption" muted>
            {money(b.spent)} de {money(b.limit)} · {over ? `te pasaste por ${money(b.spent - b.limit)}` : `te quedan ${money(b.limit - b.spent)}`}
          </Text>
        </>
      ) : (
        <Text variant="caption" muted>Gastado este mes: {money(b.spent)}</Text>
      )}
      {edit ? (
        <View style={{ gap: 10 }}>
          <Field icon="cash-outline" placeholder="Presupuesto mensual" value={v} onChangeText={setV} keyboardType="decimal-pad" />
          {set.error ? <Text variant="caption" color={colors.danger}>{(set.error as Error).message}</Text> : null}
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}><Button label="Guardar" icon="checkmark" onPress={() => { const n = Number(v.replace(',', '.')); if (n > 0) save(n); }} loading={set.isPending} /></View>
            {b.limit ? <View style={{ flex: 1 }}><Button label="Quitar" variant="danger" onPress={() => save(0)} loading={set.isPending} /></View> : null}
          </Row>
        </View>
      ) : (
        <Button label={b.limit ? 'Cambiar presupuesto' : 'Poner presupuesto'} icon="create-outline" variant="glass" onPress={() => setEdit(true)} />
      )}
    </Card>
  );
}

export default function Budgets() {
  useCurrency();
  const { colors } = useTheme();
  const desktop = useDesktop();
  const { data, isLoading, error } = useBudgets();
  const withLimit = (data ?? []).filter((b) => b.limit);
  const totalLimit = withLimit.reduce((s, b) => s + (b.limit ?? 0), 0);
  const totalSpent = withLimit.reduce((s, b) => s + b.spent, 0);
  return (
    <Screen tabs={false}>
      <PageHead title="Presupuestos" subtitle="Un tope mensual por categoría. Te avisamos al llegar al 80% y al 100%." />
      {withLimit.length ? (
        <Card>
          <Text variant="caption" muted>PRESUPUESTADO ESTE MES</Text>
          <Text variant="heading">{money(totalSpent)} <Text variant="caption" muted>de {money(totalLimit)}</Text></Text>
        </Card>
      ) : null}
      {error ? <Text variant="caption" color={colors.danger}>{(error as Error).message}</Text> : null}
      {isLoading ? <Text muted>Cargando…</Text> : null}
      {data && !data.length ? <Card><Text muted>Aún no tienes categorías de gasto. Crea una en Perfil o registrando un gasto.</Text></Card> : null}
      <View style={desktop ? { flexDirection: 'row', flexWrap: 'wrap', gap: 22 } : { gap: 16 }}>
        {data?.map((b) => <View key={b.categoryId} style={desktop ? { width: '48.5%', flexGrow: 1 } : undefined}><Item b={b} /></View>)}
      </View>
    </Screen>
  );
}
