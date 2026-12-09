import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { supabase } from '@/lib/supabase';

export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export const FREQ_LABEL: Record<Freq, string> = { daily: 'Cada día', weekly: 'Cada semana', monthly: 'Cada mes', yearly: 'Cada año' };
export type Rule = { id: string; type: 'income' | 'expense'; amount: number; note: string | null; frequency: Freq; nextDate: string; active: boolean; category: string | null };
const NEED_LOGIN = 'Esta función necesita una cuenta real (no el modo demo).';
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const DEMO: Rule[] = [
  { id: 'r1', type: 'expense', amount: 44.9, note: 'Netflix', frequency: 'monthly', nextDate: day(12), active: true, category: 'Suscripciones' },
  { id: 'r2', type: 'income', amount: 3200, note: 'Sueldo', frequency: 'monthly', nextDate: day(21), active: true, category: null },
  { id: 'r3', type: 'expense', amount: 650, note: 'Alquiler', frequency: 'monthly', nextDate: day(3), active: false, category: 'Hogar' },
];

async function accountFor(scope: string) {
  const r = scope === 'personal' ? await supabase.rpc('ensure_personal_setup') : await supabase.rpc('ensure_group_account', { gid: scope });
  if (r.error) throw new Error(r.error.message);
  return r.data as string;
}

export function useRules(scope: string) {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['rules', session?.user.id ?? (demo ? 'demo' : 'none'), scope],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<Rule[]> => {
      if (!session) return DEMO;
      const acc = await accountFor(scope);
      const { data, error } = await supabase.from('recurring_rules').select('id,type,amount,note,frequency,next_date,active,categories(name)').eq('account_id', acc).order('next_date');
      if (error) throw new Error(error.message);
      return (data ?? []).map((r: any) => ({ id: r.id, type: r.type, amount: Number(r.amount), note: r.note, frequency: r.frequency, nextDate: r.next_date, active: r.active, category: r.categories?.name ?? null }));
    },
  });
}

export function useCreateRule() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { scope: string; type: 'income' | 'expense'; amount: number; note: string; frequency: Freq; nextDate: string; categoryId: string | null }) => {
      if (!session) throw new Error(NEED_LOGIN);
      const acc = await accountFor(v.scope);
      const { error } = await supabase.from('recurring_rules').insert({ account_id: acc, type: v.type, amount: v.amount, note: v.note.trim() || null, frequency: v.frequency, next_date: v.nextDate, category_id: v.categoryId });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
  });
}

export function useToggleRule() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; active: boolean }) => {
      if (!session) throw new Error(NEED_LOGIN);
      const { error } = await supabase.from('recurring_rules').update({ active: v.active }).eq('id', v.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
  });
}

export function useDeleteRule() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!session) throw new Error(NEED_LOGIN);
      const { error } = await supabase.from('recurring_rules').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
  });
}
