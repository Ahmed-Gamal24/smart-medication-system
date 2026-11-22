import type { Destination, RouteParams } from './navigation';
import type { Notification, Role } from './types';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Only trusted, owner-authorized API notifications choose a clinical route. */
export function notificationDestination(
  item: Notification,
  role: Role,
): { name: Destination; params: RouteParams } {
  if (
    role === 'patient' &&
    item.type === 'doctor_request' &&
    UUID.test(item.doctorRelationId || '')
  )
    return { name: 'team', params: { relationId: item.doctorRelationId! } };
  return { name: 'inbox', params: {} };
}
export function notificationId(data: Record<string, unknown>): string | null {
  return typeof data.notificationId === 'string' && UUID.test(data.notificationId)
    ? data.notificationId
    : null;
}
