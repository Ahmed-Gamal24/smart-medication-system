import * as SecureStore from 'expo-secure-store';
import type { PrivateStorage } from '../core/types';
const options: SecureStore.SecureStoreOptions = {
  keychainService: 'smart-medication',
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
export const privateStorage: PrivateStorage = {
  get: (key) => SecureStore.getItemAsync(key, options),
  set: (key, value) => SecureStore.setItemAsync(key, value, options),
  remove: (key) => SecureStore.deleteItemAsync(key, options),
};
