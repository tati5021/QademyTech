import * as SecureStore from 'expo-secure-store';

/** Small values in the phone's keychain (iOS) or keystore (Android), never in a backup to another phone. */
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
export const readSecret = (key: string) => SecureStore.getItemAsync(key, options);
export const writeSecret = (key: string, value: string | null) => (value === null ? SecureStore.deleteItemAsync(key, options) : SecureStore.setItemAsync(key, value, options));
