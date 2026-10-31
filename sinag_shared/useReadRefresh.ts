import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';

/** Refresh only the visible screen on focus/foreground; reads deduplicate below. */
export function useReadRefresh(effect: () => void | (() => void)) {
  useFocusEffect(useCallback(() => {
    let appState = AppState.currentState;
    let cleanup = appState !== 'background' && appState !== 'inactive' ? effect() : undefined;
    const subscription = AppState.addEventListener('change', state => {
      if (state === appState) return;
      appState = state;
      cleanup?.(); cleanup = undefined;
      if (state === 'active') cleanup = effect();
    });
    return () => { cleanup?.(); subscription.remove(); };
  }, [effect]));
}
