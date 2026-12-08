import { create } from 'zustand';

import type { Tx } from '@/lib/finance';

/** Movimiento abierto en el panel de editar/eliminar (se muestra sobre la barra flotante). */
export const useMovementSheet = create<{ tx: Tx | null; open: (t: Tx) => void; close: () => void }>((set) => ({
  tx: null,
  open: (tx) => set({ tx }),
  close: () => set({ tx: null }),
}));
