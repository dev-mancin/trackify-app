import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/auth';
import { supabase } from '@/lib/supabase';

export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  payload: { group_id?: string; transaction_id?: string };
  read: boolean;
  created_at: string;
};

// Cómo se muestran los avisos con la app abierta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Pide permiso y guarda el token push del dispositivo (Android e iPhone). */
async function registerPush(userId: string) {
  if (Platform.OS === 'web') return; // en la web no hay push remoto
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Avisos',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  if (!Device.isDevice) return;
  const perm = await Notifications.getPermissionsAsync();
  let status = perm.status;
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return; // sin proyecto EAS no hay push remoto (los avisos en pantalla siguen funcionando)
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase
    .from('push_tokens')
    .upsert({ user_id: userId, token, platform: Platform.OS, updated_at: new Date().toISOString() });
}

/** Se monta una vez con la sesión: registra push y escucha avisos nuevos en tiempo real. */
export function useNotificationSetup() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    registerPush(uid).catch(() => {});
    const channel = supabase
      .channel(`notif-${uid}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
        (payload) => {
          qc.invalidateQueries({ queryKey: ['notifications'] });
          const n = payload.new as AppNotification;
          // Aviso local inmediato (la app está abierta o en segundo plano reciente).
          if (Platform.OS === 'web') return;
          Notifications.scheduleNotificationAsync({
            content: { title: n.title, body: n.body, data: n.payload },
            trigger: null,
          }).catch(() => {});
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [uid, qc]);
}

const iso = (mins: number) => new Date(Date.now() - mins * 60000).toISOString();
const DEMO_NOTIFICATIONS: AppNotification[] = [
  { id: 'd1', kind: 'transaction', title: 'Familia Mancin', body: 'Rafael registró un gasto de S/ 126.40', payload: {}, read: false, created_at: iso(12) },
  { id: 'd2', kind: 'member', title: 'Familia Mancin', body: 'Lucía se unió al grupo', payload: {}, read: false, created_at: iso(95) },
  { id: 'd3', kind: 'transaction', title: 'Viaje a Cusco', body: 'Marta editó un movimiento (S/ 210.00)', payload: {}, read: true, created_at: iso(60 * 20) },
  { id: 'd4', kind: 'admin', title: 'Novedades de Trackify', body: 'Ya puedes elegir tu moneda en Perfil.', payload: {}, read: true, created_at: iso(60 * 50) },
];

export function useNotifications() {
  const { session, demo } = useAuth();
  return useQuery({
    queryKey: ['notifications', session?.user.id ?? (demo ? 'demo' : 'none')],
    enabled: Boolean(session) || demo,
    queryFn: async (): Promise<AppNotification[]> => {
      if (!session) return DEMO_NOTIFICATIONS;
      const { data, error } = await supabase
        .from('notifications')
        .select('id,kind,title,body,payload,read,created_at')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return (data ?? []) as AppNotification[];
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('read', false);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}
