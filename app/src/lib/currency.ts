import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import { supabase } from '@/lib/supabase';

export type Currency = { code: string; symbol: string; name: string; locale: string; decimals: number };

/** Monedas más usadas del mundo y de Latinoamérica. */
export const CURRENCIES: Currency[] = [
  { code: 'PEN', symbol: 'S/', name: 'Sol peruano', locale: 'es-PE', decimals: 2 },
  { code: 'USD', symbol: 'US$', name: 'Dólar estadounidense', locale: 'en-US', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'es-ES', decimals: 2 },
  { code: 'CLP', symbol: 'CLP$', name: 'Peso chileno', locale: 'es-CL', decimals: 0 },
  { code: 'MXN', symbol: 'MX$', name: 'Peso mexicano', locale: 'es-MX', decimals: 2 },
  { code: 'COP', symbol: 'COL$', name: 'Peso colombiano', locale: 'es-CO', decimals: 0 },
  { code: 'ARS', symbol: 'AR$', name: 'Peso argentino', locale: 'es-AR', decimals: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Real brasileño', locale: 'pt-BR', decimals: 2 },
  { code: 'UYU', symbol: '$U', name: 'Peso uruguayo', locale: 'es-UY', decimals: 2 },
  { code: 'BOB', symbol: 'Bs', name: 'Boliviano', locale: 'es-BO', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'Libra esterlina', locale: 'en-GB', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Yen japonés', locale: 'ja-JP', decimals: 0 },
  { code: 'CNY', symbol: 'CN¥', name: 'Yuan chino', locale: 'zh-CN', decimals: 2 },
  { code: 'CAD', symbol: 'CA$', name: 'Dólar canadiense', locale: 'en-CA', decimals: 2 },
  { code: 'CHF', symbol: 'CHF', name: 'Franco suizo', locale: 'de-CH', decimals: 2 },
  { code: 'INR', symbol: '₹', name: 'Rupia india', locale: 'en-IN', decimals: 2 },
];

const KEY = 'trackify.currency';

/** Guarda la moneda en el perfil (para estadísticas). Si no hay sesión, no pasa nada. */
export const syncCurrency = (code: string) => {
  supabase.rpc('set_my_currency', { code }).then(() => {}, () => {});
};

export const useCurrencyStore = create<{ code: string; set: (code: string) => void }>((set) => ({
  code: 'PEN',
  set: (code) => {
    set({ code });
    AsyncStorage.setItem(KEY, code);
    syncCurrency(code);
  },
}));

AsyncStorage.getItem(KEY).then((v) => {
  if (v && CURRENCIES.some((c) => c.code === v)) useCurrencyStore.setState({ code: v });
});

/** Aplica la moneda guardada en el perfil (otro dispositivo) sin volver a guardarla. */
export const hydrateCurrency = (code: string) => {
  if (!CURRENCIES.some((c) => c.code === code) || code === useCurrencyStore.getState().code) return;
  useCurrencyStore.setState({ code });
  AsyncStorage.setItem(KEY, code);
};

export const getCurrency = (code = useCurrencyStore.getState().code) => CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];

/** Suscribe el componente al cambio de moneda (úsalo donde se muestren montos). */
export function useCurrency() {
  const code = useCurrencyStore((s) => s.code);
  return getCurrency(code);
}

export const money = (n: number) => {
  const c = getCurrency();
  return `${n < 0 ? '-' : ''}${c.symbol} ${Math.abs(n).toLocaleString(c.locale, { minimumFractionDigits: c.decimals, maximumFractionDigits: c.decimals })}`;
};

/** Al iniciar sesión, trae la moneda del perfil para que coincida en todos los dispositivos. */
export function useProfileCurrency(userId?: string) {
  useEffect(() => {
    if (!userId) return;
    supabase.from('profiles').select('currency').eq('id', userId).maybeSingle().then(({ data }) => {
      if (data?.currency) hydrateCurrency(String(data.currency).trim());
    });
  }, [userId]);
}
