import { create } from 'zustand';

import type { Tx } from '@/lib/finance';

type SheetState = {
  tx: Tx | null;
  open: (t: Tx) => void;
  close: () => void;
  /** Panel "Nuevo movimiento" (lo abre la barra flotante en móvil y la barra lateral en PC). */
  newOpen: boolean;
  openNew: () => void;
  closeNew: () => void;
};

/** Movimiento abierto en el panel de editar/eliminar (se muestra sobre la barra flotante). */
export const useMovementSheet = create<SheetState>((set) => ({
  tx: null,
  open: (tx) => set({ tx }),
  close: () => set({ tx: null }),
  newOpen: false,
  openNew: () => set({ newOpen: true }),
  closeNew: () => set({ newOpen: false }),
}));
