import { Platform, useWindowDimensions } from 'react-native';

import { useAuth } from '@/auth';

/** Ancho mínimo para el diseño de escritorio (barra lateral + rejilla). Solo en la web. */
export const DESKTOP_MIN = 1024;

/** true en la web con pantalla ancha y sesión iniciada (las pantallas de acceso siguen centradas). */
export function useDesktop() {
  const { width } = useWindowDimensions();
  const { signedIn } = useAuth();
  return Platform.OS === 'web' && width >= DESKTOP_MIN && signedIn;
}
