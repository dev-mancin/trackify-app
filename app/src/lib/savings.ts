import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { supabase } from '@/lib/supabase';

export type Plan = {
  id: string; name: string; target: number; saved: number;
  deadline: string | null; start: string;
  groupId: string | null; // null = personal
};
export type Contribution = { id: string; amount: number; note: string | null; date: string; mine: boolean };

const NEED_LOGIN = 'Esta función necesita una cuenta real (no el modo demo).';
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const DEMO: Plan[] = [
  { id: 'd1', name: 'Vacaciones en familia', target: 4000, saved: 1650, deadline: day(150), start: day(-60), groupId: 'g1' },
  { id: 'd2', name: 'Fondo de emergencia', target: 6000, saved: 2400, deadline: day(300), start: day(-90), groupId: null },
];

/** Cálculo del plan: avance, días restantes y cuánto aportar para llegar a la fecha. */
export function planStats(p: Plan) {
  const pct = Math.min(1, p.target > 0 ? p.saved / p.target : 0);
  const remaining = Math.max(0, p.target - p.saved);
  let daysLeft: number | null = null;
  if (p.deadline) daysLeft = Math.ceil((new Date(p.deadline + 'T23:59:59').getTime() - Date.now()) / 86400000);
  const done = remaining <= 0;
  const late = !done && daysLeft !== null && daysLeft < 0;
  const perWeek = !done && daysLeft && daysLeft > 0 ? remaining / Math.max(1, daysLeft / 7) : null;
  const perMonth = !done && daysLeft && daysLeft > 0 ? remaining / Math.max(1, daysLeft / 30.4) : null;
  return { pct, remaining, daysLeft, done, late, perWeek, perMonth };
}

export function useSavingsPlans() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['plans', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<Plan[]> => {
      if (!session) return DEMO;
      const { data, error } = await supabase.from('goals').select('id,name,target,saved,deadline,group_id').order('deadline', { ascending: true, nullsFirst: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map((g: any) => ({ id: g.id, name: g.name, target: Number(g.target), saved: Number(g.saved), deadline: g.deadline, start: g.deadline ?? '', groupId: g.group_id }));
    },
  });
}

export function useCreatePlan() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { name: string; target: number; deadline: string | null; groupId: string | null }) => {
      if (!session) throw new Error(NEED_LOGIN);
      const row: Record<string, unknown> = { name: v.name.trim(), target: v.target, deadline: v.deadline };
      if (v.groupId) row.group_id = v.groupId; else row.owner_id = session.user.id;
      const { error } = await supabase.from('goals').insert(row);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plans'] }),
  });
}

export function useContribute() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { goalId: string; amount: number; note?: string }) => {
      if (!session) throw new Error(NEED_LOGIN);
      const { error } = await supabase.from('goal_contributions').insert({ goal_id: v.goalId, amount: v.amount, note: v.note?.trim() || null });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['plans'] }); qc.invalidateQueries({ queryKey: ['contribs'] }); },
  });
}

export function useDeletePlan() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!session) throw new Error(NEED_LOGIN);
      const { error } = await supabase.from('goals').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plans'] }),
  });
}

export function useContributions(goalId: string, enabled: boolean) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['contribs', goalId],
    enabled,
    queryFn: async (): Promise<Contribution[]> => {
      if (!session) return [{ id: 'x1', amount: 250, note: 'Aporte del mes', date: day(-10), mine: true }, { id: 'x2', amount: 400, note: null, date: day(-40), mine: true }];
      const { data, error } = await supabase.from('goal_contributions').select('id,amount,note,contributed_on,user_id').eq('goal_id', goalId).order('contributed_on', { ascending: false }).limit(20);
      if (error) throw new Error(error.message);
      return (data ?? []).map((c: any) => ({ id: c.id, amount: Number(c.amount), note: c.note, date: c.contributed_on, mine: c.user_id === session.user.id }));
    },
  });
}
