import { Platform } from 'react-native';
import * as NativeSecureStore from 'expo-secure-store';

const key = (name: string) => `@sinag:teacher:auth:${name}`;
function webStorage(name: string): Storage | null {
  if (typeof window === 'undefined') return null;
  // Tokens survive refresh in this tab, but do not become a remembered login.
  // Only the explicitly remembered public account identifier persists longer.
  return name === 'remembered_identifier' ? window.localStorage : window.sessionStorage;
}

export async function getItemAsync(name: string): Promise<string | null> {
  return Platform.OS === 'web' ? webStorage(name)?.getItem(key(name)) ?? null : NativeSecureStore.getItemAsync(name);
}
export async function setItemAsync(name: string, value: string): Promise<void> {
  if (Platform.OS !== 'web') return NativeSecureStore.setItemAsync(name, value);
  const storage = webStorage(name);
  if (!storage) throw new Error('Browser session storage is unavailable.');
  storage.setItem(key(name), value);
}
export async function deleteItemAsync(name: string): Promise<void> {
  if (Platform.OS !== 'web') return NativeSecureStore.deleteItemAsync(name);
  webStorage(name)?.removeItem(key(name));
}
