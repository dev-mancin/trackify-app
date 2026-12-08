// Datos de ejemplo mientras no hay Supabase conectado.
export type DemoTx = { id: string; title: string; category: string; amount: number; icon: string; date: string };

export const demoTransactions: DemoTx[] = [
  { id: '1', title: 'Supermercado', category: 'Comida', amount: -126.4, icon: 'cart', date: 'Hoy' },
  { id: '2', title: 'Sueldo', category: 'Ingresos', amount: 3200, icon: 'cash', date: 'Hoy' },
  { id: '3', title: 'Netflix', category: 'Suscripciones', amount: -44.9, icon: 'tv', date: 'Ayer' },
  { id: '4', title: 'Gasolina', category: 'Transporte', amount: -85, icon: 'car', date: 'Ayer' },
  { id: '5', title: 'Cena familiar', category: 'Salidas', amount: -210, icon: 'restaurant', date: 'Lun' },
  { id: '6', title: 'Freelance', category: 'Ingresos', amount: 650, icon: 'laptop', date: 'Dom' },
];

export const demoBudgets = [
  { name: 'Comida', spent: 640, limit: 900, color: '#F59E0B' },
  { name: 'Transporte', spent: 210, limit: 300, color: '#3B82F6' },
  { name: 'Salidas', spent: 410, limit: 400, color: '#EF4444' },
];

export const demoGroups = [
  { id: 'g1', name: 'Familia Mancin', members: 4, balance: -120.5, icon: 'home' },
  { id: 'g2', name: 'Viaje a Cusco', members: 3, balance: 85, icon: 'airplane' },
];

export { money } from '@/lib/currency';
