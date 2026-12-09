import { useQueryClient } from '@tanstack/react-query';
import { LANGS, tr, useLang, useLangStore, type Lang } from '@/lib/i18n';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { useSummary } from '@/lib/finance';
import { useMyAvatar } from '@/lib/groups';

import { useAuth } from '@/auth';
import { ACCENTS, useTheme, type ThemeMode } from '@/theme';
import { useIsAdmin } from '@/lib/admin';
import { CURRENCIES, syncCurrency, useCurrency, useCurrencyStore } from '@/lib/currency';
import { useDesktop } from '@/lib/desktop';
import { Avatar, Button, Card, Cols, Collapsible, Field, Screen, Segmented, Text } from '@/ui';
import { CategoryManager } from '@/ui/categories';

const FEATURES_URL = 'https://trackify-web-ten.vercel.app/funciones.html';

export default function Profile() {
  const { mode, setMode, colors, accentId, setAccent } = useTheme();
  const cur = useCurrency();
  const { data: isAdmin } = useIsAdmin();
  const router = useRouter();
  const desktop = useDesktop();
  useEffect(() => { syncCurrency(cur.code); }, [cur.code]);
  const setCurrency = useCurrencyStore((s) => s.set);
  const { displayName, session, signOut, deleteAccount } = useAuth();
  const lang = useLang();
  const setLang = useLangStore((s) => s.set);
  const qc = useQueryClient();
  const changeLang = (l: Lang) => { setLang(l); qc.invalidateQueries(); };
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState('');
  const [delErr, setDelErr] = useState<string | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const doDelete = async () => {
    setDelBusy(true);
    const err = await deleteAccount();
    setDelBusy(false);
    if (err) setDelErr(err);
  };
  const { avatar, change } = useMyAvatar();
  const { data: sum } = useSummary();
  const actions = (
    <View style={{ gap: desktop ? 22 : 16 }}>
          <View style={desktop ? { flexDirection: 'row', gap: 12 } : { gap: 16 }}>
            <View style={desktop ? { flex: 1 } : undefined}><Button label={desktop ? 'Ver funciones' : 'Ver funciones de Trackify'} icon="sparkles-outline" variant="glass" onPress={() => Linking.openURL(FEATURES_URL)} /></View>
            <View style={desktop ? { flex: 1 } : undefined}><Button label="Cerrar sesión" icon="log-out-outline" variant="danger" onPress={signOut} /></View>
          </View>
          {session ? (
            <View style={{ gap: 10 }}>
              {delOpen ? (
                <Card>
                  <Text variant="heading">Borrar mi cuenta</Text>
                  <Text variant="caption" muted>Se eliminan tu perfil, tus cuentas, movimientos, presupuestos y planes. En los grupos donde hay más personas, otra pasa a administrarlos. No se puede deshacer. Escribe BORRAR para confirmar.</Text>
                  <Field icon="warning-outline" placeholder="BORRAR" autoCapitalize="characters" value={delText} onChangeText={setDelText} />
                  {delErr ? <Text variant="caption" color={colors.danger}>{delErr}</Text> : null}
                  <Button label="Borrar definitivamente" icon="trash-outline" variant="danger" loading={delBusy} onPress={() => ([tr('BORRAR'), 'BORRAR'].includes(delText.trim().toUpperCase()) ? doDelete() : setDelErr('Escribe BORRAR para confirmar.'))} />
                  <Button label="Cancelar" variant="glass" onPress={() => { setDelOpen(false); setDelText(''); setDelErr(null); }} />
                </Card>
              ) : (
                <Button label="Borrar mi cuenta y mis datos" icon="trash-outline" variant="glass" onPress={() => setDelOpen(true)} />
              )}
            </View>
          ) : null}
          {isAdmin ? <Button label="Panel de administrador" icon="stats-chart-outline" variant="glass" onPress={() => router.push('/admin' as never)} /> : null}
    </View>
  );
  return (
    <Screen>
      <Text variant="title">Perfil</Text>
      <Cols ratios={[1, 1.15]}>
        <>
      <Card>
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <Pressable onPress={() => change.mutate()} accessibilityLabel="Cambiar foto de perfil">
            <Avatar uri={avatar} name={displayName} size={88} />
            <View style={{ position: 'absolute', right: -2, bottom: -2, backgroundColor: colors.accent, borderRadius: 14, padding: 6 }}>
              <Ionicons name={change.isPending ? 'hourglass-outline' : 'camera'} size={14} color={colors.accentText} />
            </View>
          </Pressable>
          <Text variant="heading">{displayName}</Text>
          <Text variant="caption" muted>{session?.user.email ?? 'Modo demo'}</Text>
          {change.error ? <Text variant="caption" color={colors.danger}>{(change.error as Error).message}</Text> : null}
        </View>
      </Card>
      <Card>
        <Text variant="heading">Apariencia</Text>
        <Segmented<ThemeMode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Oscuro' },
            { value: 'system', label: 'Sistema' },
          ]}
        />
      </Card>
      <Card>
        <Collapsible
          title="Color de acento"
          right={<View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent }} />}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {ACCENTS.map((a) => {
            const c = colors.dark ? a.dark : a.light;
            const on = a.id === accentId;
            return (
              <Pressable key={a.id} accessibilityLabel={a.name} onPress={() => setAccent(a.id)}>
                <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: on ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
                    {on ? <Ionicons name="checkmark" size={18} color={colors.dark ? '#10141A' : '#FFFFFF'} /> : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
        </Collapsible>
      </Card>
          {desktop ? actions : null}
        </>
        <>
      <Card>
        <Collapsible title="Idioma" right={<Text variant="caption" muted>{LANGS.find((l) => l.value === lang)?.label}</Text>}>
          <Segmented<Lang> value={lang} onChange={changeLang} options={LANGS.map((l) => ({ value: l.value, label: l.label }))} />
        </Collapsible>
      </Card>
      <Card>
        <Collapsible title="Moneda" right={<Text variant="caption" muted>{cur.code} · {cur.symbol}</Text>}>
          <Text variant="caption" muted>Elige la moneda en la que ves tus montos. Solo cambia cómo se muestran; no convierte los valores.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CURRENCIES.map((c) => {
              const on = c.code === cur.code;
              return (
                <Pressable
                  key={c.code}
                  accessibilityLabel={c.name}
                  onPress={() => setCurrency(c.code)}
                  style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
                  <Text variant="caption" style={{ fontWeight: on ? '700' : '500' }}>{c.code} · {c.symbol}</Text>
                  <Text variant="caption" muted style={{ fontSize: 11 }}>{c.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </Collapsible>
      </Card>
      <Card>
        <Collapsible title="Categorías" right={<Text variant="caption" muted>{(sum?.categories ?? []).length}</Text>}>
          <CategoryManager cats={sum?.categories ?? []} />
        </Collapsible>
      </Card>
        </>
      </Cols>
      {desktop ? null : actions}

    </Screen>
  );
}
