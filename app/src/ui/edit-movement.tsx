import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { money, useCurrency } from '@/lib/currency';
import { useDeleteTransaction, useEditTransaction, useSummary, type Tx } from '@/lib/finance';
import { useTheme } from '@/theme';
import { Button, Field, SolidPanel, Text } from '@/ui';

/** Panel para editar o eliminar un movimiento (queda marcado como Editado / Eliminado). */
export function EditMovementForm({ tx, close }: { tx: Tx; close: () => void }) {
  useCurrency();
  const { colors } = useTheme();
  const { data } = useSummary();
  const edit = useEditTransaction();
  const del = useDeleteTransaction();
  const [amount, setAmount] = useState(String(tx.rawAmount));
  const [note, setNote] = useState(tx.note);
  const [cat, setCat] = useState<string | null>(tx.categoryId);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const cats = (data?.categories ?? []).filter((c) => c.kind === (tx.type as string));

  const save = async () => {
    const n = Number(amount.replace(',', '.'));
    if (!n || n <= 0) return setError('Escribe un monto mayor a 0.');
    try {
      await edit.mutateAsync({ id: tx.id, amount: n, categoryId: cat, note });
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const remove = async () => {
    try {
      await del.mutateAsync(tx.id);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <SolidPanel radius={34}>
      <View style={{ padding: 22, gap: 14 }}>
        <Text variant="heading">{tx.type === 'transfer' ? 'Editar transferencia' : 'Editar movimiento'}</Text>
        <Text variant="caption" muted>{tx.title} · {money(tx.amount)}</Text>
        <Field icon="cash-outline" placeholder="Monto" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
        {tx.type !== 'transfer' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {cats.map((c) => {
            const on = cat === c.id;
            return (
              <Pressable key={c.id} onPress={() => setCat(on ? null : c.id)}
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: on ? colors.accent : colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
                <Text variant="caption" style={{ color: on ? colors.accentText : colors.text }}>{c.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView> : null}
        <Field icon="create-outline" placeholder="Nota" value={note} onChangeText={setNote} />
        {error ? <Text variant="caption" color={colors.danger}>{error}</Text> : null}
        <Button label="Guardar cambios" onPress={save} loading={edit.isPending} />
        {confirm ? (
          <>
            <Text variant="caption" muted>Quedará marcado como Eliminado y todos lo verán. No se puede deshacer.</Text>
            <Button label="Sí, eliminar" icon="trash-outline" variant="danger" onPress={remove} loading={del.isPending} />
          </>
        ) : (
          <Button label="Eliminar" icon="trash-outline" variant="danger" onPress={() => setConfirm(true)} />
        )}
      </View>
    </SolidPanel>
  );
}
