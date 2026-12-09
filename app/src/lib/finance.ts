import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { personalAccountIds } from '@/lib/accounts';
import { demoTransactions } from '@/lib/demo';
import { supabase } from '@/lib/supabase';
import { locale } from '@/lib/i18n';

export type Category = { id: string; name: string; icon: string; color: string; kind: 'expense' | 'income' };
export type Tx = {
  id: string;
  title: string;
  category: string;
  categoryColor: string;
  amount: number; // negativo = gasto
  icon: string;
  date: string;
  iso: string;
  note: string;
  type: 'expense' | 'income' | 'transfer';
  categoryId: string | null;
  rawAmount: number;
  deleted: boolean;
  edited: boolean;
};

export type Summary = {
  accountId: string | null;
  balance: number;
  income: number;
  expense: number;
  byCategory: { name: string; color: string; spent: number }[];
  recent: Tx[];
  categories: Category[];
  demo: boolean;
};

function dayLabel(iso: string) {
  const d = new Date(iso + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

export function useSummary() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['summary', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<Summary> => {
      if (!session) {
        const recent = demoTransactions.map((t, i) => ({ ...t, categoryColor: '#F07A35', iso: new Date(Date.now() - (i >= 4 ? 35 : 0) * 86400000).toISOString().slice(0, 10), note: '', type: (t.amount > 0 ? 'income' : 'expense') as 'income' | 'expense', categoryId: null, rawAmount: Math.abs(t.amount), deleted: false, edited: false }));
        return { accountId: null, balance: 3846.7, income: 3850, expense: 1262, byCategory: [{ name: 'Comida', color: '#F59E0B', spent: 482 }, { name: 'Salidas', color: '#EF4444', spent: 410 }, { name: 'Transporte', color: '#3B82F6', spent: 210 }, { name: 'Suscripciones', color: '#8B5CF6', spent: 160 }], recent, categories: [], demo: true };
      }
      const { data: acc, error: e0 } = await supabase.rpc('ensure_personal_setup');
      if (e0) throw new Error(e0.message);
      const accountId = acc as string;
      const ids = await personalAccountIds();

      const [{ data: cats, error: e1 }, { data: txs, error: e2 }, { data: bal, error: e3 }] = await Promise.all([
        supabase.from('categories').select('id,name,icon,color,kind').eq('owner_id', session.user.id).order('name'),
        supabase
          .from('transactions')
          .select('id,type,amount,occurred_on,note,category_id,account_id,to_account_id,deleted_at,edited_at,categories(name,icon,color)')
          .in('account_id', ids)
          .order('occurred_on', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(100),
        supabase.from('account_balances').select('balance').in('account_id', ids),
      ]);
      const { data: accNames } = await supabase.from('accounts').select('id,name').in('id', ids);
      const accName = (id: string) => (accNames ?? []).find((a: any) => a.id === id)?.name ?? 'Cuenta';
      if (e1 || e2 || e3) throw new Error((e1 ?? e2 ?? e3)!.message);

      const month = new Date().toISOString().slice(0, 7);
      let income = 0;
      let expense = 0;
      const per = new Map<string, { name: string; color: string; spent: number }>();
      const recent: Tx[] = (txs ?? []).map((t: any) => {
        const amt = Number(t.amount);
        const isTransfer = t.type === 'transfer';
        const signed = isTransfer ? amt : t.type === 'income' ? amt : -amt;
        const cat = t.categories;
        if (!t.deleted_at && !isTransfer && String(t.occurred_on).startsWith(month)) {
          if (t.type === 'income') income += amt;
          else if (t.type === 'expense') {
            expense += amt;
            const k = cat?.name ?? 'Sin categoría';
            const cur = per.get(k) ?? { name: k, color: cat?.color ?? '#64748B', spent: 0 };
            cur.spent += amt;
            per.set(k, cur);
          }
        }
        return {
          id: t.id,
          title: isTransfer ? `${accName(t.account_id)} → ${accName(t.to_account_id)}` : t.note || cat?.name || (t.type === 'income' ? 'Ingreso' : 'Gasto'),
          category: isTransfer ? 'Transferencia' : cat?.name ?? 'Sin categoría',
          categoryColor: cat?.color ?? '#64748B',
          amount: signed,
          icon: isTransfer ? 'swap-horizontal' : cat?.icon ?? (t.type === 'income' ? 'cash' : 'pricetag'),
          date: dayLabel(t.occurred_on),
          iso: t.occurred_on,
          note: t.note ?? '',
          type: t.type,
          categoryId: t.category_id,
          rawAmount: amt,
          deleted: Boolean(t.deleted_at),
          edited: Boolean(t.edited_at),
        };
      });
      return {
        accountId,
        balance: (bal ?? []).reduce((s: number, b: any) => s + Number(b.balance), 0),
        income,
        expense,
        byCategory: [...per.values()].sort((a, b) => b.spent - a.spent).slice(0, 4),
        recent,
        categories: (cats ?? []) as Category[],
        demo: false,
      };
    },
  });
}

export function useAddTransaction() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { accountId: string; type: 'expense' | 'income'; amount: number; categoryId: string | null; note: string }) => {
      if (!session) throw new Error('Esta función necesita una cuenta real (no el modo demo).');
      const { error } = await supabase.from('transactions').insert({
        account_id: v.accountId,
        type: v.type,
        amount: v.amount,
        category_id: v.categoryId,
        note: v.note.trim() || null,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['summary'] }); qc.invalidateQueries({ queryKey: ['accounts'] }); },
  });
}

export function useCreateCategory() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { name: string; kind?: 'expense' | 'income'; color?: string; icon?: string }) => {
      if (!session) throw new Error('Esta función necesita una cuenta real (no el modo demo).');
      const n = v.name.trim();
      if (n.length < 2) throw new Error('El nombre es muy corto.');
      const { error } = await supabase
        .from('categories')
        .insert({ owner_id: session.user.id, name: n, icon: v.icon ?? 'pricetag', color: v.color ?? '#64748B', kind: v.kind ?? 'expense' });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['summary'] }),
  });
}

/** Cambia nombre, icono o color de una categoría propia (no se pueden borrar, para conservar el historial). */
export function useUpdateCategory() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; name: string; icon: string; color: string }) => {
      if (!session) throw new Error('Esta función necesita una cuenta real (no el modo demo).');
      const n = v.name.trim();
      if (n.length < 2) throw new Error('El nombre es muy corto.');
      const { error } = await supabase.from('categories').update({ name: n, icon: v.icon, color: v.color }).eq('id', v.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['summary'] }); qc.invalidateQueries({ queryKey: ['budgets'] }); qc.invalidateQueries({ queryKey: ['report-rows'] }); },
  });
}

export function useEditTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; amount: number; categoryId: string | null; note: string }) => {
      const { error } = await supabase
        .from('transactions')
        .update({ amount: v.amount, category_id: v.categoryId, note: v.note.trim() || null })
        .eq('id', v.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['summary'] }),
  });
}

/** "Eliminar" solo marca el movimiento (queda visible con etiqueta roja). */
export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('transactions').update({ deleted_at: new Date().toISOString() }).eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { for (const k of ['summary', 'accounts', 'transfers', 'report-rows', 'budgets']) qc.invalidateQueries({ queryKey: [k] }); },
  });
}
