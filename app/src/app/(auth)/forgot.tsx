import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth';
import { useTheme } from '@/theme';
import { Button, Field, Screen, Text } from '@/ui';

/** Recuperar contraseña con un código de 6 dígitos que llega por correo. */
export default function Forgot() {
  const { recover, resetWithCode } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const send = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Escribe un correo válido.');
    setLoading(true);
    const err = await recover(email);
    setLoading(false);
    if (err) setError(err);
    else setStep('code');
  };
  const reset = async () => {
    setError(null);
    if (code.trim().length < 6) return setError('Escribe el código de 6 dígitos que te enviamos.');
    if (pass.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.');
    setLoading(true);
    const err = await resetWithCode(email, code, pass);
    setLoading(false);
    if (err) setError(err); // si sale bien, la app abre sola con la sesión iniciada
  };

  return (
    <Screen tabs={false}>
      <View style={{ alignItems: 'center', gap: 12, marginTop: 40 }}>
        <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: colors.accent + '26', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="key-outline" size={42} color={colors.accent} />
        </View>
        <Text variant="title" style={{ textAlign: 'center' }}>Recuperar contraseña</Text>
        <Text muted style={{ textAlign: 'center' }}>
          {step === 'email' ? 'Escribe tu correo y te enviamos un código de 6 dígitos.' : `Enviamos un código a ${email.trim()}. Escríbelo y elige tu nueva contraseña.`}
        </Text>
      </View>
      {step === 'email' ? (
        <Field icon="mail-outline" placeholder="Correo" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      ) : (
        <>
          <Field icon="keypad-outline" placeholder="Código de 6 dígitos" keyboardType="number-pad" value={code} onChangeText={setCode} maxLength={8} />
          <Field icon="lock-closed-outline" placeholder="Nueva contraseña" secureTextEntry value={pass} onChangeText={setPass} />
        </>
      )}
      {error ? <Text color={colors.danger} variant="caption">{error}</Text> : null}
      {step === 'email' ? <Button label="Enviar código" onPress={send} loading={loading} /> : <Button label="Cambiar contraseña" onPress={reset} loading={loading} />}
      {step === 'code' ? <Button label="Reenviar código" icon="refresh-outline" variant="glass" onPress={send} loading={loading} /> : null}
      <Text onPress={() => router.replace('/login')} style={{ textAlign: 'center' }} muted>Volver al inicio de sesión</Text>
    </Screen>
  );
}
