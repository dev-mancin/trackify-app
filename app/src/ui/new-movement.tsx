import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useAccounts } from '@/lib/accounts';
import { useCurrency } from '@/lib/currency';
import { useAddTransaction, useSummary } from '@/lib/finance';
import { useMyGroups } from '@/lib/groups';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';
import { Button, Field, Segmented, SolidPanel, Text } from '@/ui';

/** Contenido minimalista del panel "Nuevo movimiento". */
export function NewMovementForm({ close }: { close: () => void }) {
  const cur = useCurrency();
  const { colors } = useTheme();
  const { data } = useSummary();
  const add = useAddTransaction();
  const { data: groups } = useMyGroups();
  const writable = (groups ?? []).filter((g) => g.role !== 'viewer' && g.invite_code !== 'demo');
  const { data: accounts } = useAccounts();
  const [acct, setAcct] = useState<string | null>(null); // null = cuenta principal
  const [dest, setDest] = useState<string | null>(null); // null = personal
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [error, setError] = useState('');

  const cats = useMemo(() => (data?.categories ?? []).filter((c) => c.kind === kind), [data, kind]);

  const save = async () => {
    const n = Number(amount.replace(',', '.'));
    if (!n || n <= 0) return setError('Escribe un monto mayor a 0.');
    if (!data?.accountId) return setError('Esta función necesita una cuenta real (no el modo demo).');
    setError('');
    try {
      let accountId = acct ?? data.accountId;
      if (dest) {
        const { data: acc, error: e } = await supabase.rpc('ensure_group_account', { gid: dest });
        if (e) throw new Error(e.message);
        accountId = acc as string;
      }
      await add.mutateAsync({ accountId, type: kind, amount: n, categoryId: dest ? null : cat, note });
      setAcct(null);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <SolidPanel radius={34}>
      <View style={{ padding: 22, gap: 14 }}>
        <Text variant="heading">Nuevo movimiento</Text>
        <Segmented
          value={kind}
          onChange={(k) => { setKind(k); setCat(null); }}
          options={[{ value: 'expense', label: 'Gasto' }, { value: 'income', label: 'Ingreso' }]}
        />
        {writable.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[{ id: null as string | null, name: 'Personal' }, ...writable.map((g) => ({ id: g.id as string | null, name: g.name }))].map((o) => {
              const on = dest === o.id;
              return (
                <Pressable key={o.id ?? 'p'} onPress={() => setDest(o.id)}
                  style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
                  <Text variant="caption" color={on ? colors.accent : colors.text}>{o.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        {!dest && (accounts?.length ?? 0) > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {accounts!.map((a) => {
              const on = (acct ?? data?.accountId) === a.id;
              return (
                <Pressable key={a.id} onPress={() => setAcct(a.main ? null : a.id)}
                  style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
                  <Text variant="caption" color={on ? colors.accent : colors.text}>{a.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        <Field icon="cash-outline" placeholder={`Monto (${cur.symbol})`} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
        {!dest ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {cats.map((c) => {
            const on = cat === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => setCat(on ? null : c.id)}
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: on ? colors.accent : colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
                <Text variant="caption" style={{ color: on ? colors.accentText : colors.text }}>{c.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView> : null}
        <Field icon="create-outline" placeholder="Nota (opcional)" value={note} onChangeText={setNote} />
        {error ? <Text variant="caption" color={colors.danger}>{error}</Text> : null}
        <Button label="Guardar" onPress={save} loading={add.isPending} />
      </View>
    </SolidPanel>
  );
}
