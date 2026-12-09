import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Tabs, usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDesktop } from '@/lib/desktop';
import { useTheme } from '@/theme';
import { BlurTargetCtx, Sheet } from '@/ui';
import { LiquidPanel } from '@/ui/liquid';
import { NewMovementForm } from '@/ui/new-movement';
import { EditMovementForm } from '@/ui/edit-movement';
import { useMovementSheet } from '@/lib/sheet';

type IconName = keyof typeof Ionicons.glyphMap;
type Item = { key: string; href: Href; label: string; icon: IconName; active: IconName; action?: boolean };

// 5 posiciones iguales; "Nuevo" es una acción, no una pestaña.
const ITEMS: Item[] = [
  { key: 'index', href: '/', label: 'Inicio', icon: 'home-outline', active: 'home' },
  { key: 'movements', href: '/movements', label: 'Gastos', icon: 'swap-vertical-outline', active: 'swap-vertical' },
  { key: 'new', href: '/', label: 'Nuevo', icon: 'add-circle-outline', active: 'add-circle', action: true },
  { key: 'groups', href: '/groups', label: 'Grupos', icon: 'people-outline', active: 'people' },
  { key: 'profile', href: '/profile', label: 'Perfil', icon: 'person-outline', active: 'person' },
];

function GlassTabBar({ target, onNew }: { target: React.RefObject<ComponentRef<typeof View> | null>; onNew: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);

  const activeIndex = ITEMS.findIndex((t) =>
    t.action ? false : t.key === 'index' ? pathname === '/' : pathname.startsWith('/' + t.key),
  );
  const slot = width > 0 ? (width - PAD * 2) / ITEMS.length : 0;

  const x = useSharedValue(0);
  const visible = useSharedValue(0);
  useEffect(() => {
    if (slot === 0) return;
    if (activeIndex < 0) {
      visible.value = withTiming(0, { duration: 150 });
      return;
    }
    if (visible.value === 0) x.value = activeIndex * slot; // primera vez: sin deslizar desde 0
    else x.value = withSpring(activeIndex * slot, { damping: 16, stiffness: 190, mass: 0.9 });
    visible.value = withTiming(1, { duration: 150 });
  }, [activeIndex, slot, x, visible]);

  const pill = useAnimatedStyle(() => ({ opacity: visible.value, transform: [{ translateX: x.value }] }));

  return (
    <View style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 6 }]} pointerEvents="box-none">
      <BlurTargetCtx.Provider value={target}>
        <LiquidPanel radius={40} style={styles.bar}>
          <View style={styles.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {slot > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.highlight,
                  { width: slot, backgroundColor: colors.dark ? 'rgba(255,255,255,0.18)' : 'rgba(28,30,70,0.6)' },
                  pill,
                ]}
              />
            ) : null}
            {ITEMS.map((t, i) => {
              const focused = i === activeIndex;
              const onDark = focused && !colors.dark;
              const color = onDark ? '#FFFFFF' : t.action ? colors.accent : colors.text;
              return (
                <Pressable
                  key={t.key}
                  accessibilityLabel={t.label}
                  style={styles.item}
                  onPress={() => {
                    Haptics.selectionAsync();
                    if (t.action) onNew();
                    else if (!focused) router.navigate(t.href);
                  }}>
                  <View style={{ justifyContent: 'center' }}>
                    <Ionicons name={focused ? t.active : t.icon} size={t.action ? 32 : 27} color={color} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </LiquidPanel>
      </BlurTargetCtx.Provider>
    </View>
  );
}

export default function TabsLayout() {
  const target = useRef<ComponentRef<typeof View>>(null);
  const desktop = useDesktop();
  const showNew = useMovementSheet((s) => s.newOpen);
  const openNew = useMovementSheet((s) => s.openNew);
  const closeNew = useMovementSheet((s) => s.closeNew);
  const editing = useMovementSheet((s) => s.tx);
  const closeEditing = useMovementSheet((s) => s.close);
  return (
    <View style={{ flex: 1 }}>
      {/* Todo lo que pasa detrás de la barra se desenfoca/distorsiona */}
      <BlurTargetView ref={target} style={{ flex: 1 }}>
        <Tabs tabBar={() => null} screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: 'transparent' } }}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="movements" />
          <Tabs.Screen name="groups" />
          <Tabs.Screen name="profile" />
        </Tabs>
      </BlurTargetView>
      {desktop ? null : <GlassTabBar target={target} onNew={openNew} />}
      {/* El panel se abre encima de cualquier pestaña */}
      {editing ? (
        <BlurTargetCtx.Provider value={target}>
          <Sheet onClose={closeEditing}>{(close) => <EditMovementForm tx={editing} close={close} />}</Sheet>
        </BlurTargetCtx.Provider>
      ) : null}
      {showNew ? (
        <BlurTargetCtx.Provider value={target}>
          <Sheet onClose={closeNew}>{(close) => <NewMovementForm close={close} />}</Sheet>
        </BlurTargetCtx.Provider>
      ) : null}
    </View>
  );
}

const PAD = 8;
const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  bar: {
    borderWidth: 0, // el borde de luz lo dibuja el shader de Skia
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', padding: PAD },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 52 },
  highlight: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: 26 },
});
