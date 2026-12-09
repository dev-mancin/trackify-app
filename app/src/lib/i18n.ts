import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { DICT } from '@/lib/i18n-dict';

export type Lang = 'es' | 'en' | 'pt';
export const LANGS: { value: Lang; label: string; locale: string }[] = [
  { value: 'es', label: 'Español', locale: 'es-PE' },
  { value: 'en', label: 'English', locale: 'en-US' },
  { value: 'pt', label: 'Português', locale: 'pt-BR' },
];
const KEY = 'trackify.lang';

const detect = (): Lang => {
  const l = (Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.language : 'es').toLowerCase();
  return l.startsWith('en') ? 'en' : l.startsWith('pt') ? 'pt' : 'es';
};

const apply = (lang: Lang) => {
  if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = lang;
};

export const useLangStore = create<{ lang: Lang; set: (l: Lang) => void }>((set) => ({
  lang: detect(),
  set: (lang) => {
    apply(lang);
    set({ lang });
    AsyncStorage.setItem(KEY, lang);
  },
}));
apply(useLangStore.getState().lang);
AsyncStorage.getItem(KEY).then((v) => {
  if (v === 'es' || v === 'en' || v === 'pt') {
    apply(v);
    useLangStore.setState({ lang: v });
  }
});

// Frases con huecos ("te quedan {}") se convierten en expresiones regulares una sola vez.
const ESC = /[\\^$.*+?()[\]{}|]/g;
type Pat = { re: RegExp; en: string; pt: string };
const exact = new Map<string, [string, string]>();
const patterns: Pat[] = [];
for (const [es, [en, pt]] of Object.entries(DICT)) {
  if (es.includes('{}')) {
    const src = es.split('{}').map((p) => p.replace(ESC, '\\$&')).join('(.+?)');
    patterns.push({ re: new RegExp(`^${src}$`), en, pt });
  } else exact.set(es, [en, pt]);
}
const fill = (tpl: string, m: RegExpExecArray) => { let i = 1; return tpl.replace(/\{\}/g, () => m[i++] ?? ''); };

/** Traduce un texto del español al idioma activo; si no hay traducción, lo deja como está. */
export function tr(s: string, l?: Lang): string {
  const lang = l ?? useLangStore.getState().lang;
  if (lang === 'es' || !s) return s;
  const lead = s.match(/^\s*/)![0], tail = s.match(/\s*$/)![0];
  const core = s.trim();
  if (!core) return s;
  const i = lang === 'en' ? 0 : 1;
  const hit = exact.get(core);
  if (hit) return lead + hit[i] + tail;
  for (const p of patterns) {
    const m = p.re.exec(core);
    if (m) return lead + fill(i === 0 ? p.en : p.pt, m) + tail;
  }
  return s;
}

/** Traduce los hijos de un <Text>: texto suelto o lista de fragmentos. */
export function trChildren(c: any, l?: Lang): any {
  if (typeof c === 'string') return tr(c, l);
  if (Array.isArray(c)) return c.map((x) => (typeof x === 'string' ? tr(x, l) : x));
  return c;
}

export const locale = () => LANGS.find((l) => l.value === useLangStore.getState().lang)!.locale;
export const useLang = () => useLangStore((s) => s.lang);
