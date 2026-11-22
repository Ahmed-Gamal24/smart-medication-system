import data from './egypt-care.json' with { type: 'json' };
export type ReferenceOption = { code: string; en: string; ar: string; aliases: string[] };
export const EGYPT_TIMEZONE = data.timezone;
export const SPECIALTIES: ReferenceOption[] = data.specialties;
export const GOVERNORATES: ReferenceOption[] = data.governorates;
const key = (value: string) => value.trim().toLocaleLowerCase();
export function referenceOption(options: ReferenceOption[], value?: string | null) {
  return options.find((option) =>
    [option.code, option.en, option.ar, ...option.aliases].some(
      (entry) => key(entry) === key(value ?? ''),
    ),
  );
}
export function specialtyLabel(value: string, language: 'en' | 'ar') {
  return referenceOption(SPECIALTIES, value)?.[language] ?? value;
}
export function governorateLabel(value: string | null | undefined, language: 'en' | 'ar') {
  return referenceOption(GOVERNORATES, value)?.[language] ?? '';
}
