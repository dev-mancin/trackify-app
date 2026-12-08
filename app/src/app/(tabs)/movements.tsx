import { useSummary } from '@/lib/finance';
import { useMovementSheet } from '@/lib/sheet';
import { Card, Screen, Text } from '@/ui';
import { TxRow } from './index';

export default function Movements() {
  const { data, isLoading } = useSummary();
  const open = useMovementSheet((s) => s.open);
  return (
    <Screen>
      <Text variant="title">Movimientos</Text>
      <Card>
        {isLoading ? <Text muted>Cargando…</Text> : null}
        {!isLoading && !data?.recent.length ? <Text variant="caption" muted>Sin movimientos todavía.</Text> : null}
        {data?.recent.map((t) => <TxRow key={t.id} t={t} onPress={data.demo ? undefined : () => open(t)} />)}
        {data?.recent.length ? <Text variant="caption" muted>Toca un movimiento para editarlo o eliminarlo. Los cambios quedan marcados para todos. El historial se conserva 4 meses.</Text> : null}
      </Card>
    </Screen>
  );
}
