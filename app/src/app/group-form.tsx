import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCreateGroup, useJoinGroup } from '@/lib/groups';
import { useTheme } from '@/theme';
import { Button, Field, Sheet, Text } from '@/ui';
import { LiquidPanel } from '@/ui/liquid';

export default function GroupForm() {
  const { mode } = useLocalSearchParams<{ mode?: 'create' | 'join' }>();
  const router = useRouter();
  const { colors } = useTheme();
  const create = useCreateGroup();
  const join = useJoinGroup();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const isCreate = mode !== 'join';
  const pending = create.isPending || join.isPending;

  const submit = async () => {
    setError(null);
    try {
      const id = isCreate ? await create.mutateAsync(value) : await join.mutateAsync(value);
      router.replace({ pathname: '/group/[id]', params: { id } } as never);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Sheet onClose={() => router.back()}>
      {() => (
        <LiquidPanel radius={34}>
          <View style={{ padding: 22, gap: 14 }}>
            <Text variant="heading">{isCreate ? 'Crear grupo' : 'Unirme a un grupo'}</Text>
            <Text muted>
              {isCreate
                ? 'Ponle un nombre (por ejemplo "Familia"). Luego podrás invitar con un código.'
                : 'Escribe el código de invitación que te compartieron.'}
            </Text>
            <Field
              icon={isCreate ? 'people-outline' : 'key-outline'}
              placeholder={isCreate ? 'Nombre del grupo' : 'Código de invitación'}
              autoCapitalize={isCreate ? 'sentences' : 'none'}
              autoCorrect={false}
              value={value}
              onChangeText={setValue}
              onSubmitEditing={submit}
            />
            {error ? <Text variant="caption" color={colors.danger}>{error}</Text> : null}
            <Button label={isCreate ? 'Crear' : 'Unirme'} onPress={submit} loading={pending} />
          </View>
        </LiquidPanel>
      )}
    </Sheet>
  );
}
