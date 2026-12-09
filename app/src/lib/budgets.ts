import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { supabase } from '@/lib/supabase';

export type BudgetRow = { categoryId: string; name: string; color: string; limit: number | null; spent: number };
const NEED_LOGIN = 'Esta función necesita una cuenta real (no el modo demo).';
const monthStart = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
const nextMonthStart = () => { const d = new Date(); const n = new Date(d.getFullYear(), d.getMonth() + 1, 1); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-01`; };

const DEMO: BudgetRow[] = [
  { categoryId: 'a', name: 'Comida', color: '#F59E0B', limit: 600, spent: 482 },
  { categoryId: 'b', name: 'Salidas', color: '#EF4444', limit: 400, spent: 410 },
  { categoryId: 'c', name: 'Transporte', color: '#3B82F6', limit: 300, spent: 210 },
  { categoryId: 'd', name: 'Suscripciones', color: '#8B5CF6', limit: null, spent: 160 },
];

/** Categorías de gasto con su presupuesto mensual (si lo hay) y lo gastado este mes. */
export function useBudgets() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['budgets', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<BudgetRow[]> => {
      if (!session) return DEMO;
      const uid = session.user.id;
      const acc = await supabase.rpc('ensure_personal_setup');
      if (acc.error) throw new Error(acc.error.message);
      const [cats, buds, txs] = await Promise.all([
        supabase.from('categories').select('id,name,color').eq('owner_id', uid).eq('kind', 'expense').order('name'),
        supabase.from('budgets').select('category_id,amount,month').eq('owner_id', uid).lte('month', monthStart()).order('month', { ascending: false }),
        supabase.from('transactions').select('category_id,amount').eq('account_id', acc.data as string).eq('type', 'expense').is('deleted_at', null).gte('occurred_on', monthStart()).lt('occurred_on', nextMonthStart()).limit(5000),
      ]);
      const err = cats.error ?? buds.error ?? txs.error;
      if (err) throw new Error(err.message);
      const limit = new Map<string, number>();
      for (const b of buds.data ?? []) if (!limit.has(b.category_id)) limit.set(b.category_id, Number(b.amount));
      const spent = new Map<string, number>();
      for (const t of txs.data ?? []) if (t.category_id) spent.set(t.category_id, (spent.get(t.category_id) ?? 0) + Number(t.amount));
      return (cats.data ?? []).map((c: any) => ({ categoryId: c.id, name: c.name, color: c.color, limit: limit.get(c.id) ?? null, spent: spent.get(c.id) ?? 0 }));
    },
  });
}

/** Fija (o quita, con amount = 0) el presupuesto mensual de una categoría desde este mes. */
export function useSetBudget() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { categoryId: string; amount: number }) => {
      if (!session) throw new Error(NEED_LOGIN);
      const uid = session.user.id;
      const del = await supabase.from('budgets').delete().eq('owner_id', uid).eq('category_id', v.categoryId).eq('month', monthStart());
      if (del.error) throw new Error(del.error.message);
      if (v.amount > 0) {
        const { error } = await supabase.from('budgets').insert({ owner_id: uid, category_id: v.categoryId, amount: v.amount, month: monthStart() });
        if (error) throw new Error(error.message);
      } else {
        // quitar: también los meses anteriores, para que no siga vigente el viejo
        const { error } = await supabase.from('budgets').delete().eq('owner_id', uid).eq('category_id', v.categoryId);
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  });
}
