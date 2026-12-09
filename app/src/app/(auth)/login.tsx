import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { LANGS, useLang, useLangStore } from '@/lib/i18n';

import { useAuth } from '@/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useTheme } from '@/theme';
import { Button, Field, Screen, Text } from '@/ui';

export default function Login() {
  const { signIn, enterDemo, resendCode } = useAuth();
  const router = useRouter();
  const lang = useLang();
  const setLang = useLangStore((s) => s.set);
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    const err = await signIn(email, password);
    if (err === 'EMAIL_NOT_CONFIRMED') {
      await resendCode(email);
      router.push({ pathname: '/verify', params: {} });
      setError(null);
    } else {
      setError(err);
    }
    setLoading(false);
  };

  return (
    <Screen tabs={false}>
      <View style={{ alignItems: 'center', gap: 10, marginTop: 40, marginBottom: 10 }}>
        <Image source={require('../../../assets/images/splash-icon.png')} style={{ width: 92, height: 92 }} />
        <Text variant="title">Trackify</Text>
        <Text muted style={{ textAlign: 'center' }}>Tus gastos, solos o en familia.</Text>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {LANGS.map((l) => (
          <Pressable key={l.value} onPress={() => setLang(l.value)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1.5, borderColor: lang === l.value ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
            <Text variant="caption">{l.label}</Text>
          </Pressable>
        ))}
      </View>
      <Field icon="mail-outline" placeholder="Correo" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <Field icon="lock-closed-outline" placeholder="Contraseña" secureTextEntry value={password} onChangeText={setPassword} />
      {error ? <Text color={colors.danger} variant="caption">{error}</Text> : null}
      <Button label="Iniciar sesión" onPress={submit} loading={loading} />
      <Link href={"/forgot" as never} asChild>
        <Text style={{ textAlign: 'center' }} muted>¿Olvidaste tu contraseña?</Text>
      </Link>
      <Link href="/register" asChild>
        <Text style={{ textAlign: 'center', fontWeight: '700' }} color={colors.accent}>Crear una cuenta</Text>
      </Link>
      {!isSupabaseConfigured ? (
        <Button label="Entrar en modo demo" icon="eye-outline" variant="glass" onPress={enterDemo} />
      ) : null}
    </Screen>
  );
}
