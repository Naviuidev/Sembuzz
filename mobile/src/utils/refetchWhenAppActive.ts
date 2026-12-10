import { useEffect } from 'react';
import { AppState } from 'react-native';

/** Refetch when the app returns to foreground (complements refetchOnWindowFocus on RN). */
export function useRefetchWhenAppActive(refetch: () => void, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refetch();
    });
    return () => sub.remove();
  }, [enabled, refetch]);
}