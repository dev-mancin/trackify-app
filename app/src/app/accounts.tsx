import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ACCOUNT_TYPES, useAccounts, useArchiveAccount, useCreateAccount, useTransfer, useTransfers, type AccountType } from '@/lib/accounts';
import { money, useCurrency } from '@/lib/currency';
import { useTheme } from '@/theme';
import { Button, Card, Cols, Field, Row, Screen, Text } from '@/ui';
import { PageHead } from '@/ui/page';
import { locale } from '@/lib/i18n';

const fmtDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)' }}>
      <Text variant="caption" color={on ? colors.accent : colors.text}>{label}</Text>
    </Pressable>
  );
}

export default function Accounts() {
  useCurrency();
  const { colors } = useTheme();
  const { data: accounts, isLoading, error } = useAccounts();
  const { data: transfers } = useTransfers();
  const create = useCreateAccount();
  const archive = useArchiveAccount();
  const transfer = useTransfer();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [initial, setInitial] = useState('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const total = (accounts ?? []).reduce((s, a) => s + a.balance, 0);

  const doCreate = () => {
    setMsg(null);
    const n = Number(initial.replace(',', '.') || '0');
    if (isNaN(n)) return setMsg({ ok: false, text: 'El saldo inicial no es un número.' });
    create.mutate({ name, type, initial: n }, {
      onSuccess: () => { setName(''); setInitial(''); setMsg({ ok: true, text: 'Cuenta creada.' }); },
      onError: (e) => setMsg({ ok: false, text: (e as Error).message }),
    });
  };
  const doTransfer = () => {
    setMsg(null);
    const n = Number(amt.replace(',', '.'));
    if (!from || !to) return setMsg({ ok: false, text: 'Elige la cuenta de origen y la de destino.' });
    if (!(n > 0)) return setMsg({ ok: false, text: 'Escribe un monto mayor a 0.' });
    transfer.mutate({ from, to, amount: n, note }, {
      onSuccess: () => { setAmt(''); setNote(''); setMsg({ ok: true, text: 'Transferencia registrada.' }); },
      onError: (e) => setMsg({ ok: false, text: (e as Error).message }),
    });
  };

  const list = (
    <View style={{ gap: 16 }}>
      <Card>
        <Text variant="caption" muted>SALDO TOTAL</Text>
        <Text variant="title">{money(total)}</Text>
        <Text variant="caption" muted>Suma de todas tus cuentas. Las transferencias no cambian el total.</Text>
      </Card>
      {isLoading ? <Text muted>Cargando…</Text> : null}
      {error ? <Text color={colors.danger}>{(error as Error).message}</Text> : null}
      {accounts?.map((a) => {
        const t = ACCOUNT_TYPES.find((x) => x.value === a.type)!;
        return (
          <Card key={a.id}>
            <Row style={{ gap: 12 }}>
              <Ionicons name={t.icon as never} size={24} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700' }}>{a.name}{a.main ? ' · principal' : ''}</Text>
                <Text variant="caption" muted>{t.label}</Text>
              </View>
              <Text style={{ fontWeight: '700' }} color={a.balance < 0 ? colors.danger : colors.text}>{money(a.balance)}</Text>
            </Row>
            {!a.main ? <Button label="Archivar cuenta" icon="archive-outline" variant="glass" onPress={() => archive.mutate(a.id)} /> : null}
          </Card>
        );
      })}
      {transfers?.length ? (
        <Card>
          <Text variant="heading">Últimas transferencias</Text>
          {transfers.map((t) => (
            <Row key={t.id} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1}>{t.from} → {t.to}</Text>
                <Text variant="caption" muted>{fmtDate(t.date)}{t.note ? ` · ${t.note}` : ''}</Text>
              </View>
              <Text style={{ fontWeight: '700' }}>{money(t.amount)}</Text>
            </Row>
          ))}
        </Card>
      ) : null}
    </View>
  );

  const forms = (
    <View style={{ gap: 16 }}>
      <Card>
        <Text variant="heading">Transferir entre cuentas</Text>
        <Text variant="caption" muted>Desde</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{accounts?.map((a) => <Chip key={a.id} label={a.name} on={from === a.id} onPress={() => setFrom(a.id)} />)}</View>
        <Text variant="caption" muted>Hacia</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{accounts?.map((a) => <Chip key={a.id} label={a.name} on={to === a.id} onPress={() => setTo(a.id)} />)}</View>
        <Field icon="cash-outline" placeholder="Monto" keyboardType="decimal-pad" value={amt} onChangeText={setAmt} />
        <Field icon="create-outline" placeholder="Nota (opcional)" value={note} onChangeText={setNote} />
        <Button label="Transferir" icon="swap-horizontal-outline" onPress={doTransfer} loading={transfer.isPending} />
      </Card>
      <Card>
        <Text variant="heading">Nueva cuenta</Text>
        <Field icon="pricetag-outline" placeholder="Nombre (ej. Cuenta BCP)" value={name} onChangeText={setName} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{ACCOUNT_TYPES.map((t) => <Chip key={t.value} label={t.label} on={type === t.value} onPress={() => setType(t.value)} />)}</View>
        <Field icon="cash-outline" placeholder="Saldo inicial (opcional)" keyboardType="decimal-pad" value={initial} onChangeText={setInitial} />
        <Button label="Crear cuenta" icon="add" onPress={doCreate} loading={create.isPending} />
      </Card>
      {msg ? <Text variant="caption" color={msg.ok ? colors.income : colors.danger}>{msg.text}</Text> : null}
    </View>
  );

  return (
    <Screen tabs={false}>
      <PageHead title="Cuentas" subtitle="Efectivo, banco, tarjeta o ahorros: cada una con su saldo, y transferencias entre ellas." />
      <Cols ratios={[1.2, 1]}>
        {list}
        {forms}
      </Cols>
    </Screen>
  );
}
