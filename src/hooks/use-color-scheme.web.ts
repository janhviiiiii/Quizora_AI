import { useColorScheme as useRNColorScheme } from 'react-native';

import { useHasMounted } from './use-has-mounted';

/**
 * To support static rendering, this value needs to be re-calculated on the client side for web
 */
export function useColorScheme() {
  const hasHydrated = useHasMounted();
  const colorScheme = useRNColorScheme();

  if (hasHydrated) {
    return colorScheme;
  }

  return 'light';
}
