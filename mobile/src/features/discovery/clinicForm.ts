import { ApiError } from '../../core/client.ts';
import { normalizeDigits } from '../../core/treatment.ts';
import { EGYPT_TIMEZONE } from '../../reference/catalog.ts';
import type { ClinicWrite } from './types';

export function clinicPayload(value: ClinicWrite): ClinicWrite {
  return {
    ...value,
    name: value.name.trim(),
    area: value.area.trim(),
    address: value.address.trim(),
    // Arabic keyboards and copied phone numbers can contain invisible direction marks.
    phone: normalizeDigits(value.phone)
      .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .trim(),
    timezone: EGYPT_TIMEZONE,
    hours: value.hours.map((hour) => ({
      ...hour,
      from: normalizeDigits(hour.from),
      to: normalizeDigits(hour.to),
    })),
  };
}
export function clinicFailure(error: unknown, arabic: boolean): string {
  const w = (en: string, ar: string) => (arabic ? ar : en);
  if (!(error instanceof ApiError))
    return w(
      'Unable to save this clinic. Your input is still here.',
      'تعذر حفظ العيادة. البيانات التي أدخلتها ما زالت موجودة.',
    );
  const fieldLabels: Record<string, string> = arabic
    ? {
        name: 'اسم العيادة',
        governorate: 'المحافظة',
        area: 'الحي / المدينة',
        address: 'العنوان',
        phone: 'هاتف العيادة',
        latitude: 'موقع العيادة',
        longitude: 'موقع العيادة',
        hours: 'أيام ومواعيد العمل',
        timezone: 'توقيت العيادة',
      }
    : {
        name: 'Clinic name',
        governorate: 'Governorate',
        area: 'District / city',
        address: 'Address',
        phone: 'Clinic phone',
        latitude: 'Clinic location',
        longitude: 'Clinic location',
        hours: 'Visiting days and hours',
        timezone: 'Clinic timezone',
      };
  const fields = [
    ...new Set(error.fields.map((field) => fieldLabels[field.split(/[.\[]/)[0]]).filter(Boolean)),
  ];
  if (error.status === 400 && fields.length)
    return w('Please check: ', 'راجع البيانات التالية: ') + fields.join('، ');
  if (error.status === 0)
    return w(
      'No connection. Your clinic has not been confirmed saved. Reconnect and retry; your input is still here.',
      'لا يوجد اتصال. لم نتأكد من حفظ العيادة. اتصل بالإنترنت وأعد المحاولة؛ بياناتك ما زالت موجودة.',
    );
  if (error.status === 403)
    return w(
      'An approved doctor account with verified email is required. Check your account status.',
      'إضافة العيادة تحتاج حساب طبيب معتمد وبريدًا مؤكدًا. راجع حالة حسابك.',
    );
  if (error.status === 404)
    return w(
      'The clinic service is unavailable on this server. Update the backend together with the app.',
      'خدمة العيادات غير متاحة على هذا السيرفر. يجب تحديث الباك إند مع التطبيق.',
    );
  if (error.status === 409)
    return w(
      'This clinic changed, the previous save completed, or your practice reached its clinic limit. Reload the saved version before retrying.',
      'قد تكون العيادة اتعدلت، أو الحفظ السابق تم، أو وصلت للحد الأقصى للفروع. أعد تحميل البيانات المحفوظة قبل المحاولة.',
    );
  if (error.status === 400)
    return w(
      'The server rejected the clinic details. Check the location, contact number and opening hours, and that the backend is up to date.',
      'السيرفر رفض بيانات العيادة. راجع الموقع والهاتف والمواعيد، وتأكد من تحديث الباك إند.',
    );
  return w(
    'The clinic service is temporarily unavailable. Your input is still here. Try again after the server recovers.',
    'خدمة العيادات غير متاحة حاليًا. بياناتك ما زالت موجودة؛ أعد المحاولة بعد عودة الخدمة.',
  );
}
