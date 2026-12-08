import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';

import { useAuth } from '@/auth';
import { useTheme } from '@/theme';
import { Button, Card, Screen, Text } from '@/ui';

export default function Verify() {
  const { pendingEmail, checkConfirmed, resendCode } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Revisa cada 12 s (límite de Supabase) y al volver a la app: apenas confirmas el correo, entra sola.
  useEffect(() => {
    const id = setInterval(() => void checkConfirmed(), 12000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void checkConfirmed());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [checkConfirmed]);

  const resend = async () => {
    setError(null);
    setInfo(null);
    const err = pendingEmail ? await resendCode(pendingEmail) : 'Vuelve a registrarte.';
    if (err) setError(err);
    else setInfo('Te reenviamos el correo.');
  };

  return (
    <Screen tabs={false}>
      <View style={{ alignItems: 'center', gap: 12, marginTop: 50 }}>
        <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: colors.accent + '26', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="mail-open-outline" size={42} color={colors.accent} />
        </View>
        <Text variant="title" style={{ textAlign: 'center' }}>Confirma tu correo</Text>
        <Text muted style={{ textAlign: 'center' }}>
          Enviamos un enlace a {pendingEmail ?? 'tu correo'}. Ábrelo y vuelve aquí: entrarás automáticamente.
        </Text>
      </View>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ActivityIndicator color={colors.accent} />
          <Text muted style={{ flex: 1 }}>Esperando la confirmación…</Text>
        </View>
      </Card>
      {error ? <Text color={colors.danger} variant="caption">{error}</Text> : null}
      {info ? <Text color={colors.income} variant="caption">{info}</Text> : null}
      <Button label="Reenviar correo" icon="refresh-outline" variant="glass" onPress={resend} />
      <Text onPress={() => router.replace('/login')} style={{ textAlign: 'center' }} muted>Volver al inicio de sesión</Text>
    </Screen>
  );
}
