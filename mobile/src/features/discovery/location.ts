import * as Location from 'expo-location';
import type { Coordinates } from './types';

/** Requested only from an explicit tap; never watches or requests background location. */
export async function currentLocation(): Promise<Coordinates | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return null;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const position = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Location unavailable')), 20000);
    }),
  ]).finally(() => {
    if (timeout) clearTimeout(timeout);
  });
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}
