import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { personalAccountIds } from '@/lib/accounts';
import { supabase } from '@/lib/supabase';
import { locale, tr } from '@/lib/i18n';

export type Period = 'day' | 'week' | 'month' | 'year';
export type Row = { type: 'income' | 'expense'; amount: number; date: string; hour: number; cat: string; color: string };

const monthShort = (i: number) => new Date(2024, i, 1).toLocaleDateString(locale(), { month: 'short' }).replace('.', '');
const weekdayShort = (i: number) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' }).replace('.', ''); // 2024-01-01 fue lunes
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Rango [from, to) del período, desplazado `offset` períodos (0 = actual, -1 = anterior…). */
export function periodRange(period: Period, offset: number) {
  const now = startOfDay(new Date());
  let from: Date, to: Date, label: string;
  if (period === 'day') {
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
    label = offset === 0 ? tr('Hoy') : offset === -1 ? tr('Ayer') : from.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  } else if (period === 'week') {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + offset * 7);
    from = monday;
    to = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
    const last = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1);
    label = `${from.getDate()} ${monthShort(from.getMonth())} – ${last.getDate()} ${monthShort(last.getMonth())}`;
  } else if (period === 'month') {
    from = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
    label = from.toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  } else {
    from = new Date(now.getFullYear() + offset, 0, 1);
    to = new Date(from.getFullYear() + 1, 0, 1);
    label = String(from.getFullYear());
  }
  return { from, to, label };
}

function bucketInfo(period: Period, from: Date) {
  if (period === 'day') return { n: 24, idx: (r: Row) => r.hour, label: (i: number) => `${i}h` };
  if (period === 'week') return { n: 7, idx: (r: Row) => Math.round((new Date(r.date + 'T00:00:00').getTime() - from.getTime()) / 86400000), label: (i: number) => weekdayShort(i) };
  if (period === 'month') {
    const n = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
    return { n, idx: (r: Row) => Number(r.date.slice(8, 10)) - 1, label: (i: number) => String(i + 1) };
  }
  return { n: 12, idx: (r: Row) => Number(r.date.slice(5, 7)) - 1, label: (i: number) => monthShort(i) };
}

export type Report = {
  income: number; expense: number; net: number;
  prevIncome: number; prevExpense: number;
  expenseSeries: { label: string; value: number }[];
  incomeSeries: { label: string; value: number }[];
  byCategory: { name: string; color: string; spent: number }[];
  count: number;
};

export function buildReport(rows: Row[], period: Period, offset: number): Report {
  const cur = periodRange(period, offset), prev = periodRange(period, offset - 1);
  const inRange = (r: Row, a: Date, b: Date) => r.date >= iso(a) && r.date < iso(b);
  const mine = rows.filter((r) => inRange(r, cur.from, cur.to));
  const before = rows.filter((r) => inRange(r, prev.from, prev.to));
  const info = bucketInfo(period, cur.from);
  const exp = Array(info.n).fill(0), inc = Array(info.n).fill(0);
  const per = new Map<string, { name: string; color: string; spent: number }>();
  let income = 0, expense = 0;
  for (const r of mine) {
    const i = Math.min(info.n - 1, Math.max(0, info.idx(r)));
    if (r.type === 'income') { income += r.amount; inc[i] += r.amount; }
    else {
      expense += r.amount; exp[i] += r.amount;
      const c = per.get(r.cat) ?? { name: r.cat, color: r.color, spent: 0 };
      c.spent += r.amount; per.set(r.cat, c);
    }
  }
  const sum = (a: Row[], t: Row['type']) => a.filter((r) => r.type === t).reduce((s, r) => s + r.amount, 0);
  return {
    income, expense, net: income - expense,
    prevIncome: sum(before, 'income'), prevExpense: sum(before, 'expense'),
    expenseSeries: exp.map((v, i) => ({ label: info.label(i), value: v })),
    incomeSeries: inc.map((v, i) => ({ label: info.label(i), value: v })),
    byCategory: [...per.values()].sort((a, b) => b.spent - a.spent),
    count: mine.length,
  };
}

// ── Datos de ejemplo (modo demo): determinísticos por fecha ──
function demoRows(): Row[] {
  const out: Row[] = [];
  const cats = [['Comida', '#F59E0B'], ['Salidas', '#EF4444'], ['Transporte', '#3B82F6'], ['Suscripciones', '#8B5CF6'], ['Hogar', '#10B981']];
  const today = startOfDay(new Date());
  for (let k = 0; k < 430; k++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - k);
    const s = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
    const n = 1 + (s % 3);
    for (let j = 0; j < n; j++) {
      const h = (s * (j + 3)) % 24;
      const c = cats[(s + j) % cats.length];
      out.push({ type: 'expense', amount: 8 + ((s * (j + 7)) % 90), date: iso(d), hour: 7 + (h % 15), cat: c[0], color: c[1] });
    }
    if (d.getDate() === 1 || d.getDate() === 15) out.push({ type: 'income', amount: 1600, date: iso(d), hour: 9, cat: 'Sueldo', color: '#22C55E' });
  }
  return out;
}

/** Movimientos de una cuenta (personal o de grupo) para armar los informes. */
export function useReportRows(scope: string, period: Period, offset: number) {
  const { session, demo } = useAuth();
  const cur = periodRange(period, offset), prev = periodRange(period, offset - 1);
  return useQuery({
    queryKey: ['report-rows', session?.user.id ?? (demo ? 'demo' : 'none'), scope, period, offset],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<Row[]> => {
      if (!session) return demoRows();
      let ids: string[];
      if (scope === 'personal') ids = await personalAccountIds();
      else {
        const acc = await supabase.rpc('ensure_group_account', { gid: scope });
        if (acc.error) throw new Error(acc.error.message);
        ids = [acc.data as string];
      }
      const { data, error } = await supabase
        .from('transactions')
        .select('type,amount,occurred_on,created_at,categories(name,color)')
        .in('account_id', ids)
        .is('deleted_at', null)
        .in('type', ['income', 'expense'])
        .gte('occurred_on', iso(prev.from))
        .lt('occurred_on', iso(cur.to))
        .limit(5000);
      if (error) throw new Error(error.message);
      const rows: Row[] = (data ?? []).map((t: any) => ({
        type: t.type, amount: Number(t.amount), date: String(t.occurred_on), hour: new Date(t.created_at).getHours(),
        cat: t.categories?.name ?? (t.type === 'income' ? 'Ingresos' : 'Sin categoría'), color: t.categories?.color ?? '#64748B',
      }));
      // En el reporte anual se suman los totales mensuales guardados de lo que ya se limpió.
      if (period === 'year') {
        const old = await supabase
          .from('monthly_totals')
          .select('month,type,total,categories(name,color)')
          .in('account_id', ids)
          .gte('month', iso(prev.from))
          .lt('month', iso(cur.to))
          .limit(5000);
        if (!old.error) {
          for (const t of (old.data ?? []) as any[]) {
            rows.push({
              type: t.type, amount: Number(t.total), date: String(t.month), hour: 12,
              cat: t.categories?.name ?? (t.type === 'income' ? 'Ingresos' : 'Sin categoría'), color: t.categories?.color ?? '#64748B',
            });
          }
        }
      }
      return rows;
    },
  });
}
