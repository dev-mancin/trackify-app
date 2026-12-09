import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useCreateCategory, useUpdateCategory, type Category } from '@/lib/finance';
import { useTheme } from '@/theme';
import { Button, Field, Segmented, Text } from '@/ui';

const COLORS = ['#EF4444', '#F97316', '#F59E0B', '#22C55E', '#10B981', '#06B6D4', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#64748B'];
const ICONS = ['pricetag', 'cart', 'restaurant', 'cafe', 'car', 'bus', 'home', 'medkit', 'school', 'game-controller', 'airplane', 'gift', 'shirt', 'fitness', 'paw', 'phone-portrait', 'flash', 'cash', 'briefcase', 'heart'] as const;

/** Lista de categorías con edición de nombre, color e icono, y creación de nuevas (gasto o ingreso). */
export function CategoryManager({ cats }: { cats: Category[] }) {
  const { colors } = useTheme();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[10]);
  const [icon, setIcon] = useState<string>('pricetag');
  const [error, setError] = useState<string | null>(null);

  const list = cats.filter((c) => c.kind === kind);
  const pick = (c: Category | null) => {
    setError(null);
    setEditing(c);
    setName(c?.name ?? '');
    setColor(c?.color ?? COLORS[10]);
    setIcon(c?.icon ?? 'pricetag');
  };
  const save = async () => {
    setError(null);
    try {
      if (editing) await update.mutateAsync({ id: editing.id, name, icon, color });
      else await create.mutateAsync({ name, kind, color, icon });
      pick(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const chip = colors.dark ? 'rgba(255,255,255,0.07)' : 'rgba(22,28,36,0.06)';

  return (
    <View style={{ gap: 12 }}>
      <Text variant="caption" muted>Toca una categoría para cambiar su nombre, color o icono. No se pueden borrar para conservar el historial.</Text>
      <Segmented<'expense' | 'income'> value={kind} onChange={(k) => { setKind(k); pick(null); }} options={[{ value: 'expense', label: 'Gastos' }, { value: 'income', label: 'Ingresos' }]} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map((c) => {
          const on = editing?.id === c.id;
          return (
            <Pressable key={c.id} onPress={() => pick(on ? null : c)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1.5, borderColor: on ? colors.accent : 'transparent', backgroundColor: chip }}>
              <Ionicons name={c.icon as never} size={14} color={c.color} />
              <Text variant="caption">{c.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" style={{ fontWeight: '700' }}>{editing ? `Editar “${editing.name}”` : 'Nueva categoría'}</Text>
      <Field icon="pricetag-outline" placeholder="Nombre" value={name} onChangeText={setName} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {COLORS.map((c) => (
          <Pressable key={c} onPress={() => setColor(c)} accessibilityLabel={`Color ${c}`} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c, borderWidth: 2.5, borderColor: color === c ? colors.text : 'transparent' }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ICONS.map((i) => (
          <Pressable key={i} onPress={() => setIcon(i)} accessibilityLabel={`Icono ${i}`} style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: chip, borderWidth: 1.5, borderColor: icon === i ? colors.accent : 'transparent' }}>
            <Ionicons name={i} size={18} color={color} />
          </Pressable>
        ))}
      </View>
      {error ? <Text variant="caption" color={colors.danger}>{error}</Text> : null}
      <Button label={editing ? 'Guardar cambios' : 'Crear categoría'} icon={editing ? 'checkmark' : 'add'} onPress={save} loading={create.isPending || update.isPending} />
      {editing ? <Button label="Cancelar" variant="glass" onPress={() => pick(null)} /> : null}
    </View>
  );
}
