import * as Location from 'expo-location';
import { requestLocation, type Reading } from './locationRequest';
const reading = (value: Location.LocationObject): Reading => ({
  latitude: value.coords.latitude,
  longitude: value.coords.longitude,
  accuracy: value.coords.accuracy,
  timestamp: value.timestamp,
});
/** No background permission, tracking service or persistent watcher. */
export function currentLocation(purpose: 'clinic' | 'search', signal?: AbortSignal) {
  return requestLocation(
    {
      permission: () => Location.requestForegroundPermissionsAsync(),
      servicesEnabled: () => Location.hasServicesEnabledAsync(),
      lastKnown: async (maxAge, requiredAccuracy) => {
        const value = await Location.getLastKnownPositionAsync({ maxAge, requiredAccuracy });
        return value ? reading(value) : null;
      },
      watch: (callback, error) =>
        Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0 },
          (value) => callback(reading(value)),
          error,
        ),
    },
    purpose,
    signal,
  );
}
