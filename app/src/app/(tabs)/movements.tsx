import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { money, useCurrency } from '@/lib/currency';
import { useSummary } from '@/lib/finance';
import { locale, useLang } from '@/lib/i18n';
import { useMovementSheet } from '@/lib/sheet';
import { useTheme } from '@/theme';
import { Button, Card, Field, Screen, Segmented, Text } from '@/ui';
import { TxRow } from './index';

type Kind = 'all' | 'expense' | 'income' | 'transfer';

function toCsv(rows: { iso: string; type: string; category: string; note: string; rawAmount: number; deleted: boolean; edited: boolean }[]) {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const head = ['Fecha', 'Tipo', 'Categoría', 'Nota', 'Monto', 'Estado'].join(',');
  const body = rows.map((r) => [r.iso, r.type === 'income' ? 'Ingreso' : r.type === 'transfer' ? 'Transferencia' : 'Gasto', q(r.category), q(r.note), r.rawAmount.toFixed(2), r.deleted ? 'Eliminado' : r.edited ? 'Editado' : ''].join(','));
  return '﻿' + [head, ...body].join('\r\n');
}

async function exportCsv(csv: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `trackify-movimientos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } else {
    await Share.share({ message: csv, title: 'Movimientos de Trackify' });
  }
}

export default function Movements() {
  const { colors } = useTheme();
  const lang = useLang();
  useCurrency();
  const { data, isLoading } = useSummary();
  const open = useMovementSheet((s) => s.open);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [cat, setCat] = useState<string | null>(null);
  const [hideDeleted, setHideDeleted] = useState(false);

  const cats = useMemo(() => [...new Set((data?.recent ?? []).map((t) => t.category))].sort(), [data]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.recent ?? []).filter((t) =>
      (kind === 'all' || t.type === kind) &&
      (!cat || t.category === cat) &&
      (!hideDeleted || !t.deleted) &&
      (!s || (t.title + ' ' + t.note + ' ' + t.category).toLowerCase().includes(s)));
  }, [data, q, kind, cat, hideDeleted]);
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; income: number; expense: number; items: typeof list }>();
    for (const t of list) {
      const key = t.iso ? t.iso.slice(0, 7) : 'demo';
      let g = map.get(key);
      if (!g) {
        g = { key, label: t.iso ? new Date(t.iso + 'T00:00:00').toLocaleDateString(locale(), { month: 'long', year: 'numeric' }) : '', income: 0, expense: 0, items: [] };
        map.set(key, g);
      }
      g.items.push(t);
      if (!t.deleted && t.type === 'income') g.income += t.rawAmount;
      if (!t.deleted && t.type === 'expense') g.expense += t.rawAmount;
    }
    return [...map.values()];
  }, [list, lang]);
  const filtered = Boolean(q || kind !== 'all' || cat || hideDeleted);

  return (
    <Screen>
      <Text variant="title">Movimientos</Text>
      <Card>
        <Field icon="search-outline" placeholder="Buscar por nota o categoría" value={q} onChangeText={setQ} autoCapitalize="none" />
        <Segmented<Kind> value={kind} onChange={setKind} options={[{ value: 'all', label: 'Todos' }, { value: 'expense', label: 'Gastos' }, { value: 'income', label: 'Ingresos' }, { value: 'transfer', label: 'Transferencias' }]} />
        {cats.length > 1 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[null, ...cats].map((c) => {
              const on = c === cat;
              return (
                <Pressable key={c ?? 'all'} onPress={() => setCat(c)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
                  <Text variant="caption" style={{ fontWeight: on ? '700' : '500' }}>{c ?? 'Todas las categorías'}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <Pressable onPress={() => setHideDeleted((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name={hideDeleted ? 'checkbox' : 'square-outline'} size={20} color={colors.accent} />
          <Text variant="caption">Ocultar eliminados</Text>
        </Pressable>
      </Card>
      <Card>
        {isLoading ? <Text muted>Cargando…</Text> : null}
        {!isLoading && !data?.recent.length ? <Text variant="caption" muted>Sin movimientos todavía.</Text> : null}
        {!isLoading && data?.recent.length && !list.length ? <Text variant="caption" muted>Ningún movimiento coincide con la búsqueda.</Text> : null}
        {groups.map((g) => (
          <View key={g.key} style={{ gap: 14 }}>
            {g.label ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 6, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)' }}>
                <Text variant="heading" style={{ textTransform: 'capitalize' }}>{g.label}</Text>
                <Text variant="caption" muted>
                  <Text variant="caption" color={colors.income}>+{money(g.income)}</Text>
                  {'  '}
                  <Text variant="caption" color={colors.danger}>-{money(g.expense)}</Text>
                </Text>
              </View>
            ) : null}
            {g.items.map((t) => <TxRow key={t.id} t={t} onPress={data?.demo ? undefined : () => open(t)} />)}
          </View>
        ))}
        {data?.recent.length ? <Text variant="caption" muted>{filtered ? `${list.length} de ${data.recent.length} movimientos. ` : ''}Toca un movimiento para editarlo o eliminarlo. Los cambios quedan marcados para todos. El historial se conserva 4 meses.</Text> : null}
      </Card>
      {list.length ? (
        <Button label={`Exportar ${filtered ? 'selección' : 'todo'} a CSV`} icon="download-outline" variant="glass" onPress={() => exportCsv(toCsv(list))} />
      ) : null}
    </Screen>
  );
}
