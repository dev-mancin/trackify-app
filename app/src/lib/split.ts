import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { supabase } from '@/lib/supabase';

export type Debt = { from: string; to: string; amount: number };

/** Reparto a partes iguales: cuánto pagó cada miembro y quién le debe a quién (mínimo de transferencias). */
export function computeSplit(paid: Record<string, number>, members: string[]) {
  const total = members.reduce((s, m) => s + (paid[m] ?? 0), 0);
  const share = members.length ? total / members.length : 0;
  const net = members.map((m) => ({ id: m, v: Math.round(((paid[m] ?? 0) - share) * 100) / 100 }));
  const cred = net.filter((n) => n.v > 0.009).sort((a, b) => b.v - a.v);
  const deb = net.filter((n) => n.v < -0.009).map((n) => ({ id: n.id, v: -n.v })).sort((a, b) => b.v - a.v);
  const debts: Debt[] = [];
  let i = 0, j = 0;
  while (i < cred.length && j < deb.length) {
    const x = Math.min(cred[i].v, deb[j].v);
    debts.push({ from: deb[j].id, to: cred[i].id, amount: Math.round(x * 100) / 100 });
    cred[i].v -= x; deb[j].v -= x;
    if (cred[i].v < 0.01) i++;
    if (deb[j].v < 0.01) j++;
  }
  return { total, share, net, debts };
}

/** Gastos del grupo del mes en curso agrupados por quién los registró. */
export function useGroupPaid(groupId: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['group-paid', groupId],
    enabled: Boolean(session),
    queryFn: async (): Promise<Record<string, number>> => {
      const d = new Date();
      const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
      const { data: acc } = await supabase.from('accounts').select('id').eq('group_id', groupId);
      const ids = (acc ?? []).map((a: any) => a.id);
      if (!ids.length) return {};
      const { data, error } = await supabase
        .from('transactions')
        .select('amount, created_by')
        .in('account_id', ids)
        .eq('type', 'expense')
        .is('deleted_at', null)
        .gte('occurred_on', from);
      if (error) throw new Error(error.message);
      const out: Record<string, number> = {};
      for (const t of data ?? []) out[(t as any).created_by] = (out[(t as any).created_by] ?? 0) + Number((t as any).amount);
      return out;
    },
  });
}
