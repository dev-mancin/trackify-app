import { tr } from '@/lib/i18n';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { money, useCurrency } from '@/lib/currency';
import { useDesktop } from '@/lib/desktop';
import { useMyGroups } from '@/lib/groups';
import { buildReport, periodRange, useReportRows, type Period } from '@/lib/reports';
import { useTheme } from '@/theme';
import { Card, Cols, Row, Screen, Segmented, Text } from '@/ui';
import { Chart } from '@/ui/chart';

const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
];

function Delta({ now, before, good }: { now: number; before: number; good: 'down' | 'up' }) {
  const { colors } = useTheme();
  if (before <= 0) return <Text variant="caption" muted style={{ fontSize: 11 }}>Sin datos del período anterior</Text>;
  const pct = ((now - before) / before) * 100;
  const better = good === 'down' ? pct <= 0 : pct >= 0;
  return (
    <Text variant="caption" color={better ? colors.accent : colors.danger} style={{ fontSize: 11, fontWeight: '700' }}>
      {pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}% vs. período anterior
    </Text>
  );
}

function Stat({ icon, label, value, extra }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; extra?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexBasis: '31%', flexGrow: 1, minWidth: 150 }}>
      <Card>
        <Ionicons name={icon} size={20} color={colors.accent} />
        <View style={{ gap: 2 }}>
          <Text variant="heading">{value}</Text>
          <Text variant="caption" muted>{label}</Text>
        </View>
        {extra}
      </Card>
    </View>
  );
}

export default function Reports() {
  useCurrency();
  const { colors } = useTheme();
  const router = useRouter();
  const desktop = useDesktop();
  const [period, setPeriod] = useState<Period>('month');
  const [offset, setOffset] = useState(0);
  const [scope, setScope] = useState('personal');
  const [metric, setMetric] = useState<'expense' | 'income'>('expense');
  const [type, setType] = useState<'bars' | 'line'>('bars');
  const { data: groups } = useMyGroups();
  const { data: rows, isLoading, error } = useReportRows(scope, period, offset);
  const report = useMemo(() => buildReport(rows ?? [], period, offset), [rows, period, offset]);
  const range = periodRange(period, offset);
  const totalExp = report.expense || 1;
  const series = metric === 'expense' ? report.expenseSeries : report.incomeSeries;

  return (
    <Screen tabs={false}>
      {desktop ? null : (
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="chevron-back" size={22} color={colors.accent} />
          <Text color={colors.accent} style={{ fontWeight: '700' }}>Volver</Text>
        </Pressable>
      )}
      <View style={{ gap: 4 }}>
        <Text variant="title">Reportes</Text>
        <Text variant="caption" muted>Cómo van tus ingresos y gastos por día, semana, mes o año.</Text>
      </View>

      <View style={{ gap: 14 }}>
        <Segmented<Period> value={period} onChange={(p) => { setPeriod(p); setOffset(0); }} options={PERIODS} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable onPress={() => setOffset((o) => o - 1)} hitSlop={10} accessibilityLabel="Período anterior">
            <Ionicons name="chevron-back-circle-outline" size={30} color={colors.accent} />
          </Pressable>
          <Text variant="heading" style={{ textTransform: 'capitalize' }}>{range.label}</Text>
          <Pressable disabled={offset >= 0} onPress={() => setOffset((o) => Math.min(0, o + 1))} hitSlop={10} accessibilityLabel="Período siguiente" style={{ opacity: offset >= 0 ? 0.3 : 1 }}>
            <Ionicons name="chevron-forward-circle-outline" size={30} color={colors.accent} />
          </Pressable>
        </Row>
        {groups?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[{ id: 'personal', name: 'Personal' }, ...groups.map((g) => ({ id: g.id, name: g.name }))].map((s) => {
              const on = s.id === scope;
              return (
                <Pressable key={s.id} onPress={() => setScope(s.id)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
                  <Text variant="caption" style={{ fontWeight: on ? '700' : '500' }}>{s.name}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      {error ? <Text variant="caption" color={colors.danger}>{(error as Error).message}</Text> : null}
      {isLoading ? <Text muted>Cargando…</Text> : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: desktop ? 22 : 14 }}>
        <Stat icon="arrow-down-circle-outline" label="Ingresos" value={money(report.income)} extra={<Delta now={report.income} before={report.prevIncome} good="up" />} />
        <Stat icon="arrow-up-circle-outline" label="Gastos" value={money(report.expense)} extra={<Delta now={report.expense} before={report.prevExpense} good="down" />} />
        <Stat icon="wallet-outline" label="Balance del período" value={money(report.net)} extra={<Text variant="caption" muted style={{ fontSize: 11 }}>{report.count} movimientos</Text>} />
      </View>

      <Cols ratios={[1.5, 1]}>
        <Card>
          <Text variant="heading">{metric === 'expense' ? 'Gastos' : 'Ingresos'} · {PERIODS.find((p) => p.value === period)?.label ? tr(PERIODS.find((p) => p.value === period)!.label).toLowerCase() : ''}</Text>
          <Segmented<'expense' | 'income'> value={metric} onChange={setMetric} options={[{ value: 'expense', label: 'Gastos' }, { value: 'income', label: 'Ingresos' }]} />
          <Segmented<'bars' | 'line'> value={type} onChange={setType} options={[{ value: 'bars', label: 'Barras' }, { value: 'line', label: 'Línea' }]} />
          {series.some((s) => s.value > 0) ? <Chart data={series} type={type} format={money} height={desktop ? 240 : 170} /> : <Text variant="caption" muted>Sin movimientos en este período.</Text>}
          {period === 'year' ? <Text variant="caption" muted style={{ fontSize: 11 }}>Los movimientos se conservan 4 meses; los meses más antiguos se muestran con sus totales guardados a partir de hoy.</Text> : null}
        </Card>
        <Card>
          <Text variant="heading">Gasto por categoría</Text>
          {!report.byCategory.length ? <Text variant="caption" muted>Sin gastos en este período.</Text> : null}
          {report.byCategory.slice(0, 8).map((c) => (
            <View key={c.name} style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row style={{ gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
                  <Text style={{ fontWeight: '600' }}>{c.name}</Text>
                </Row>
                <Text variant="caption" muted>{money(c.spent)} · {((c.spent / totalExp) * 100).toFixed(0)}%</Text>
              </Row>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }}>
                <View style={{ width: `${(c.spent / totalExp) * 100}%`, height: 8, borderRadius: 4, backgroundColor: c.color }} />
              </View>
            </View>
          ))}
        </Card>
      </Cols>
    </Screen>
  );
}
