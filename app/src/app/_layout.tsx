import { BlurTargetView } from 'expo-blur';
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold, useFonts } from '@expo-google-fonts/instrument-sans';
import { DefaultTheme, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AuthProvider, useAuth } from '@/auth';
import { ThemeProvider, useTheme } from '@/theme';
import { useNotificationSetup } from '@/lib/notifications';
import { Backdrop, BlurTargetCtx } from '@/ui';
import { Sidebar } from '@/ui/sidebar';
import { DESKTOP_MIN } from '@/lib/desktop';

const queryClient = new QueryClient();

/** Tema de navegación transparente: deja ver el fondo fijo de la app (importante en la web). */
const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent', card: 'transparent' } };

function Routes() {
  const { signedIn, ready } = useAuth();
  const { colors } = useTheme();
  useNotificationSetup();
  const bg = useRef<ComponentRef<typeof View>>(null);
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width > 720;
  const desktop = Platform.OS === 'web' && width >= DESKTOP_MIN && signedIn;
  const [fontsOk] = useFonts({ InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold });
  if (!ready || !fontsOk) return null;
  return (
    <BlurTargetCtx.Provider value={bg}>
      <StatusBar style={colors.dark ? 'light' : 'dark'} />
      {/* Fondo único y fijo: las pantallas se deslizan o se desvanecen por encima, él no se mueve */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgTop }]}>
        <BlurTargetView ref={bg} style={StyleSheet.absoluteFill}>
          <Backdrop />
        </BlurTargetView>
      </View>
      <NavThemeProvider value={navTheme}>
      {/* En pantallas grandes (PC) el contenido se centra en una columna legible */}
      <View style={desktop ? { flex: 1, flexDirection: 'row' } : wide ? { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center', borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderColor: colors.dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)' } : { flex: 1 }}>
      {desktop ? <Sidebar /> : null}
      <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="group-form" options={{ presentation: 'transparentModal', animation: 'fade' }} />
          <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="reports" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="accounts" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="savings" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="budgets" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="recurring" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="admin" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="group/[id]" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
      </Stack>
      </View>
      </View>
      </NavThemeProvider>
    </BlurTargetCtx.Provider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <Routes />
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
