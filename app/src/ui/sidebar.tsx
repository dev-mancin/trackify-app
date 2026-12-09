import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Image, Pressable, View } from 'react-native';

import { useAuth } from '@/auth';
import { useIsAdmin } from '@/lib/admin';
import { useCurrency } from '@/lib/currency';
import { useMyAvatar } from '@/lib/groups';
import { useMovementSheet } from '@/lib/sheet';
import { useNotifications } from '@/lib/notifications';
import { useTheme } from '@/theme';
import { Avatar, Button, Row, Text } from '@/ui';

type IconName = keyof typeof Ionicons.glyphMap;
const NAV: { href: Href; label: string; icon: IconName; active: IconName; match: (p: string) => boolean }[] = [
  { href: '/', label: 'Inicio', icon: 'home-outline', active: 'home', match: (p) => p === '/' },
  { href: '/movements', label: 'Movimientos', icon: 'swap-vertical-outline', active: 'swap-vertical', match: (p) => p.startsWith('/movements') },
  { href: '/accounts' as Href, label: 'Cuentas', icon: 'wallet-outline', active: 'wallet', match: (p) => p.startsWith('/accounts') },
  { href: '/reports' as Href, label: 'Reportes', icon: 'bar-chart-outline', active: 'bar-chart', match: (p) => p.startsWith('/reports') },
  { href: '/savings' as Href, label: 'Planes de ahorro', icon: 'flag-outline', active: 'flag', match: (p) => p.startsWith('/savings') },
  { href: '/budgets' as Href, label: 'Presupuestos', icon: 'speedometer-outline', active: 'speedometer', match: (p) => p.startsWith('/budgets') },
  { href: '/recurring' as Href, label: 'Recurrentes', icon: 'repeat-outline', active: 'repeat', match: (p) => p.startsWith('/recurring') },
  { href: '/groups', label: 'Grupos', icon: 'people-outline', active: 'people', match: (p) => p.startsWith('/groups') || p.startsWith('/group/') },
  { href: '/profile', label: 'Perfil', icon: 'person-outline', active: 'person', match: (p) => p.startsWith('/profile') },
];

function Item({ label, icon, on, onPress, badge }: { label: string; icon: IconName; on: boolean; onPress: () => void; badge?: number }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={({ hovered }: { hovered?: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        height: 42,
        borderRadius: 14,
        backgroundColor: on ? colors.accent + '24' : hovered ? (colors.dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)') : 'transparent',
      })}>
      <Ionicons name={icon} size={22} color={on ? colors.accent : colors.textMuted} />
      <Text style={{ fontWeight: on ? '700' : '500', color: on ? colors.accent : colors.text, flex: 1 }}>{label}</Text>
      {badge ? (
        <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: colors.accentText }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Barra lateral para pantallas grandes (PC). Reemplaza a la barra flotante de abajo. */
export function Sidebar() {
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { displayName, demo, session } = useAuth();
  const { avatar } = useMyAvatar();
  const cur = useCurrency();
  const { data: isAdmin } = useIsAdmin();
  const { data: notifs } = useNotifications();
  const unread = notifs?.filter((n) => !n.read).length ?? 0;
  const openNew = useMovementSheet((s) => s.openNew);
  const line = colors.dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)';

  return (
    <View
      style={{
        width: 272,
        paddingHorizontal: 18,
        paddingTop: 28,
        paddingBottom: 20,
        gap: 6,
        borderRightWidth: 1,
        borderColor: line,
        backgroundColor: colors.dark ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.55)',
      }}>
      <Row style={{ gap: 12, paddingHorizontal: 6, marginBottom: 22 }}>
        <Image source={require('../../assets/images/icon.png')} style={{ width: 44, height: 44, borderRadius: 13 }} />
        <View>
          <Text variant="heading" style={{ fontSize: 20 }}>Trackify</Text>
          <Text variant="caption" muted>Tus gastos, solos o en familia</Text>
        </View>
      </Row>

      <Button label="Nuevo movimiento" icon="add-circle-outline" onPress={openNew} />
      <View style={{ height: 14 }} />

      {NAV.map((n) => {
        const on = n.match(pathname);
        return <Item key={n.label} label={n.label} icon={on ? n.active : n.icon} on={on} onPress={() => !on && router.navigate(n.href)} />;
      })}
      {!demo ? (
        <Item label="Notificaciones" icon={pathname.startsWith('/notifications') ? 'notifications' : 'notifications-outline'} on={pathname.startsWith('/notifications')} badge={unread}
          onPress={() => router.navigate('/notifications' as never)} />
      ) : null}
      {isAdmin ? (
        <Item label="Administrador" icon={pathname.startsWith('/admin') ? 'stats-chart' : 'stats-chart-outline'} on={pathname.startsWith('/admin')}
          onPress={() => router.navigate('/admin' as never)} />
      ) : null}

      <View style={{ flex: 1 }} />

      <Row style={{ gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: line, backgroundColor: colors.dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.6)' }}>
        <Avatar uri={avatar} name={displayName} size={38} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700' }} numberOfLines={1}>{displayName}</Text>
          <Text variant="caption" muted numberOfLines={1}>{demo ? 'Modo demo' : session?.user.email}</Text>
        </View>
        <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.accent + '24' }}>
          <Text variant="caption" color={colors.accent} style={{ fontWeight: '700', fontSize: 11 }}>{cur.code}</Text>
        </View>
      </Row>
    </View>
  );
}
