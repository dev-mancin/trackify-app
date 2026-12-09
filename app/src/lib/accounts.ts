import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { supabase } from '@/lib/supabase';

export type AccountType = 'cash' | 'bank' | 'card' | 'savings';
export type Account = { id: string; name: string; type: AccountType; balance: number; main: boolean };
export type TransferRow = { id: string; from: string; to: string; amount: number; date: string; note: string };

export const ACCOUNT_TYPES: { value: AccountType; label: string; icon: string }[] = [
  { value: 'cash', label: 'Efectivo', icon: 'cash-outline' },
  { value: 'bank', label: 'Banco', icon: 'business-outline' },
  { value: 'card', label: 'Tarjeta', icon: 'card-outline' },
  { value: 'savings', label: 'Ahorros', icon: 'wallet-outline' },
];

const DEMO: Account[] = [
  { id: 'd1', name: 'Efectivo', type: 'cash', balance: 420.5, main: true },
  { id: 'd2', name: 'Cuenta BCP', type: 'bank', balance: 2926.2, main: false },
  { id: 'd3', name: 'Ahorros', type: 'savings', balance: 500, main: false },
];

/** Ids de todas las cuentas personales activas (la principal primero). */
export async function personalAccountIds(): Promise<string[]> {
  const main = await supabase.rpc('ensure_personal_setup');
  if (main.error) throw new Error(main.error.message);
  const { data, error } = await supabase.from('accounts').select('id').not('owner_id', 'is', null).eq('archived', false).order('created_at');
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((a: any) => a.id as string);
  return ids.includes(main.data as string) ? ids : [main.data as string, ...ids];
}

export function useAccounts() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['accounts', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<Account[]> => {
      if (!session) return DEMO;
      const ids = await personalAccountIds();
      const [accs, bals] = await Promise.all([
        supabase.from('accounts').select('id,name,type').in('id', ids),
        supabase.from('account_balances').select('account_id,balance').in('account_id', ids),
      ]);
      if (accs.error || bals.error) throw new Error((accs.error ?? bals.error)!.message);
      const bal = new Map((bals.data ?? []).map((b: any) => [b.account_id, Number(b.balance)]));
      return ids.map((id, i) => {
        const a: any = (accs.data ?? []).find((x: any) => x.id === id);
        return { id, name: a?.name ?? 'Cuenta', type: (a?.type ?? 'cash') as AccountType, balance: bal.get(id) ?? 0, main: i === 0 };
      });
    },
  });
}

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  for (const k of ['accounts', 'summary', 'transfers', 'report-rows', 'budgets']) qc.invalidateQueries({ queryKey: [k] });
};

export function useCreateAccount() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { name: string; type: AccountType; initial: number }) => {
      if (!session) throw new Error('Esta función necesita una cuenta real (no el modo demo).');
      const n = v.name.trim();
      if (n.length < 2) throw new Error('El nombre es muy corto.');
      const { error } = await supabase.from('accounts').insert({ owner_id: session.user.id, name: n, type: v.type, initial_balance: v.initial });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => refresh(qc),
  });
}

export function useArchiveAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('accounts').update({ archived: true }).eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => refresh(qc),
  });
}

export function useTransfer() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { from: string; to: string; amount: number; note: string }) => {
      if (!session) throw new Error('Esta función necesita una cuenta real (no el modo demo).');
      if (v.from === v.to) throw new Error('Elige dos cuentas distintas.');
      const { error } = await supabase.from('transactions').insert({
        account_id: v.from, to_account_id: v.to, type: 'transfer', amount: v.amount, note: v.note.trim() || null,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => refresh(qc),
  });
}

export function useTransfers() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['transfers', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<TransferRow[]> => {
      if (!session) return [{ id: 't1', from: 'Cuenta BCP', to: 'Ahorros', amount: 500, date: new Date().toISOString().slice(0, 10), note: 'Ahorro del mes' }];
      const ids = await personalAccountIds();
      const { data, error } = await supabase
        .from('transactions')
        .select('id,account_id,to_account_id,amount,occurred_on,note')
        .eq('type', 'transfer').is('deleted_at', null).in('account_id', ids)
        .order('occurred_on', { ascending: false }).limit(15);
      if (error) throw new Error(error.message);
      const { data: accs } = await supabase.from('accounts').select('id,name').in('id', ids);
      const name = (id: string) => (accs ?? []).find((a: any) => a.id === id)?.name ?? 'Cuenta';
      return (data ?? []).map((t: any) => ({ id: t.id, from: name(t.account_id), to: name(t.to_account_id), amount: Number(t.amount), date: String(t.occurred_on), note: t.note ?? '' }));
    },
  });
}
