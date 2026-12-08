import { Link, useRouter } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '@/auth';
import { useTheme } from '@/theme';
import { Button, Field, Screen, Text } from '@/ui';

export default function Register() {
  const { signUp } = useAuth();
  const router = useRouter();
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      setError('Completa todos los campos (contraseña de al menos 6 caracteres).');
      return;
    }
    setLoading(true);
    const { error: err, needsCode } = await signUp(name, email, password);
    setError(err);
    setLoading(false);
    if (!err && needsCode) router.replace({ pathname: '/verify', params: {} });
  };

  return (
    <Screen tabs={false}>
      <Text variant="title" style={{ marginTop: 40 }}>Crear cuenta</Text>
      <Text muted>Gratis, para uso personal o en grupo.</Text>
      <Field icon="person-outline" placeholder="Tu nombre" value={name} onChangeText={setName} />
      <Field icon="mail-outline" placeholder="Correo" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <Field icon="lock-closed-outline" placeholder="Contraseña" secureTextEntry value={password} onChangeText={setPassword} />
      {error ? <Text color={colors.danger} variant="caption">{error}</Text> : null}
      <Button label="Registrarme" onPress={submit} loading={loading} />
      <Link href="/login" asChild>
        <Text style={{ textAlign: 'center', fontWeight: '700' }} color={colors.accent}>Ya tengo cuenta</Text>
      </Link>
    </Screen>
  );
}
