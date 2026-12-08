import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';

export type Palette = {
  dark: boolean;
  bgTop: string;
  bgBottom: string;
  blobA: string;
  blobB: string;
  blobC: string;
  text: string;
  textMuted: string;
  accent: string;
  /** Mismo acento, más oscuro: se usa para los gastos. */
  accentDim: string;
  accentText: string;
  income: string;
  expense: string;
  glassTint: 'light' | 'dark';
  glassFill: string;
  glassBorder: string;
  glassStrongFill: string;
  danger: string;
};

const light: Palette = {
  dark: false,
  bgTop: '#E8EBEE',
  bgBottom: '#EEF0F3',
  blobA: '#4D6F8F',
  blobB: '#4D6F8F',
  blobC: '#4D6F8F',
  text: '#161B22',
  textMuted: '#5B6671',
  accent: '#CF4508',
  accentDim: '#000000',
  accentText: '#FFFFFF',
  income: '#1C8758',
  expense: '#C0324A',
  glassTint: 'light',
  glassFill: 'rgba(255,255,255,0.58)',
  glassBorder: 'rgba(22,28,36,0.09)',
  glassStrongFill: 'rgba(255,255,255,0.86)',
  danger: '#C0324A',
};

const dark: Palette = {
  dark: true,
  bgTop: '#0F1215',
  bgBottom: '#12161A',
  blobA: '#5C82AA',
  blobB: '#5C82AA',
  blobC: '#5C82AA',
  text: '#E8ECF0',
  textMuted: '#A8B1BB',
  accent: '#F07A35',
  accentDim: '#000000',
  accentText: '#1D0F05',
  income: '#4CC38A',
  expense: '#F0707F',
  glassTint: 'dark',
  glassFill: 'rgba(29,34,40,0.58)',
  glassBorder: 'rgba(255,255,255,0.09)',
  glassStrongFill: 'rgba(31,37,44,0.86)',
  danger: '#F0707F',
};

/** 10 colores de acento predefinidos: [claro, oscuro]. */
export const ACCENTS: { id: string; name: string; light: string; dark: string }[] = [
  { id: 'naranja', name: 'Naranja', light: '#CF4508', dark: '#F07A35' },
  { id: 'azul', name: 'Azul', light: '#2563EB', dark: '#60A5FA' },
  { id: 'indigo', name: 'Índigo', light: '#4F46E5', dark: '#818CF8' },
  { id: 'violeta', name: 'Violeta', light: '#7C3AED', dark: '#A78BFA' },
  { id: 'rosa', name: 'Rosa', light: '#DB2777', dark: '#F472B6' },
  { id: 'rojo', name: 'Rojo', light: '#DC2626', dark: '#F87171' },
  { id: 'ambar', name: 'Ámbar', light: '#B45309', dark: '#FBBF24' },
  { id: 'verde', name: 'Verde', light: '#16A34A', dark: '#4ADE80' },
  { id: 'turquesa', name: 'Turquesa', light: '#0D9488', dark: '#2DD4BF' },
  { id: 'grafito', name: 'Grafito', light: '#334155', dark: '#CBD5E1' },
];

/** Oscurece un color #RRGGBB mezclándolo con negro. */
function darken(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c * (1 - amount));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

type Ctx = { colors: Palette; mode: ThemeMode; setMode: (m: ThemeMode) => void; accentId: string; setAccent: (id: string) => void };
const ThemeCtx = createContext<Ctx | null>(null);
const KEY = 'trackify.theme';
const AKEY = 'trackify.accent';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [accentId, setAccentId] = useState('grafito');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
    });
    AsyncStorage.getItem(AKEY).then((v) => {
      if (v && ACCENTS.some((a) => a.id === v)) setAccentId(v);
    });
  }, []);

  const value = useMemo<Ctx>(() => {
    const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
    const a = ACCENTS.find((x) => x.id === accentId) ?? ACCENTS[0];
    const base = isDark ? dark : light;
    const accent = isDark ? a.dark : a.light;
    // Texto sobre el acento: oscuro si el acento es claro (modo oscuro), blanco si no.
    return {
      colors: { ...base, accent, accentDim: darken(accent, isDark ? 0.38 : 0.3), accentText: isDark ? '#10141A' : '#FFFFFF' },
      accentId,
      setAccent: (id: string) => {
        setAccentId(id);
        AsyncStorage.setItem(AKEY, id);
      },
      mode,
      setMode: (m) => {
        setModeState(m);
        AsyncStorage.setItem(KEY, m);
      },
    };
  }, [mode, system, accentId]);

  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error('useTheme fuera de ThemeProvider');
  return ctx;
}
