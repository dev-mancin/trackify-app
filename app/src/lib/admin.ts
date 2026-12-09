import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth';
import { supabase } from '@/lib/supabase';

export type CurrencyStat = { code: string; users: number; income: number; expense: number; saved: number };
export type Overview = {
  users: number; confirmed: number; new_7d: number; active_30d: number;
  groups: number; families: number; members: number; avg_members: number;
  movements: number; movements_30d: number; edited: number; deleted: number; push_devices: number;
  currencies: CurrencyStat[]; signups: { day: string; n: number }[];
};
export type Broadcast = { id: string; title: string; body: string; audience: string; recipients: number; created_at: string };

const demoSeries = (base: number[]) => base.map((n, i) => ({ day: `12-${String(i + 1).padStart(2, '0')}`, n }));
export const DEMO_OVERVIEW: Overview = {
  users: 128, confirmed: 121, new_7d: 14, active_30d: 87, groups: 41, families: 36, members: 132, avg_members: 3.2,
  movements: 2840, movements_30d: 910, edited: 63, deleted: 28, push_devices: 74,
  currencies: [
    { code: 'PEN', users: 52, income: 182000, expense: 131500, saved: 50500 },
    { code: 'USD', users: 31, income: 96000, expense: 71200, saved: 24800 },
    { code: 'CLP', users: 22, income: 41000000, expense: 35200000, saved: 5800000 },
    { code: 'MXN', users: 15, income: 210000, expense: 188000, saved: 22000 },
    { code: 'EUR', users: 8, income: 24000, expense: 20100, saved: 3900 },
  ],
  signups: demoSeries([2, 1, 4, 3, 5, 2, 6, 3, 4, 7, 5, 3, 6, 4]),
};
const DEMO_MOVES = demoSeries([34, 41, 38, 52, 47, 30, 28, 55, 61, 49, 58, 66, 52, 71]);

/** ¿La cuenta actual es la del administrador? (lo decide la base de datos por correo confirmado) */
export function useIsAdmin() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['is-admin', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (!session) return demo; // solo existe sin Supabase (vista previa); nunca en producción
      const { data, error } = await supabase.rpc('is_app_admin');
      return error ? false : data === true;
    },
  });
}

export function useAdminOverview(enabled: boolean) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['admin-overview'],
    enabled,
    queryFn: async () => {
      if (!session) return DEMO_OVERVIEW;
      const { data, error } = await supabase.rpc('admin_overview');
      if (error) throw error;
      return data as Overview;
    },
  });
}

export function useAdminMovements(enabled: boolean) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['admin-movements'],
    enabled,
    queryFn: async () => {
      if (!session) return DEMO_MOVES;
      const { data, error } = await supabase.rpc('admin_movements_daily');
      if (error) throw error;
      return (data ?? []) as { day: string; n: number }[];
    },
  });
}

export function useBroadcasts(enabled: boolean) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['admin-broadcasts'],
    enabled,
    queryFn: async () => {
      if (!session) return [] as Broadcast[];
      const { data, error } = await supabase.rpc('admin_list_broadcasts');
      if (error) throw error;
      return (data ?? []) as Broadcast[];
    },
  });
}

export function useSendBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { title: string; body: string; audience: 'all' | 'families' | 'solo' }) => {
      const { data, error } = await supabase.rpc('admin_send_broadcast', { t: v.title, b: v.body, aud: v.audience });
      if (error) throw error;
      return data as number;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-broadcasts'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
    },
  });
}

export type AdminUser = { id: string; name: string; email: string; created_at: string; confirmed: boolean };
const DEMO_USERS: AdminUser[] = [
  ['Lucía Torres', 'lucia.torres@correo.com', 1], ['Carlos Ramos', 'carlos.ramos@correo.com', 3], ['Ana Quispe', 'ana.quispe@correo.com', 6],
  ['Diego Soto', 'diego.soto@correo.com', 9], ['María Vega', 'maria.vega@correo.com', 14], ['Pedro Rojas', 'pedro.rojas@correo.com', 21],
].map(([name, email, d], i) => ({ id: String(i), name: name as string, email: email as string, created_at: new Date(Date.now() - (d as number) * 86400000).toISOString(), confirmed: i !== 3 }));

/** Lista de usuarios registrados (solo el administrador; la base lo comprueba). */
export function useAdminUsers(enabled: boolean) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['admin-users'],
    enabled,
    queryFn: async () => {
      if (!session) return DEMO_USERS;
      const { data, error } = await supabase.rpc('admin_list_users');
      if (error) throw error;
      return (data ?? []) as AdminUser[];
    },
  });
}
