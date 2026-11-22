import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EGYPT_TIMEZONE,
  GOVERNORATES,
  SPECIALTIES,
  referenceOption,
  specialtyLabel,
} from '../src/reference/catalog.ts';
test('mobile packaged reference data exactly matches the authoritative backend resource', () => {
  const source = readFileSync(
    new URL('../../src/main/resources/reference-data/egypt-care.json', import.meta.url),
    'utf8',
  );
  const packaged = readFileSync(
    new URL('../src/reference/egypt-care.json', import.meta.url),
    'utf8',
  );
  assert.equal(packaged, source);
  assert.equal(GOVERNORATES.length, 27);
  assert.equal(new Set(GOVERNORATES.map((v) => v.code)).size, 27);
  assert.equal(EGYPT_TIMEZONE, 'Africa/Cairo');
  for (const option of [...SPECIALTIES, ...GOVERNORATES])
    assert.ok(option.ar && option.en && option.code);
});
test('Arabic and English spellings resolve to one stable specialty selection', () => {
  for (const value of ['باطنه', 'باطنة', 'internal-medicine', 'Internal medicine'])
    assert.equal(referenceOption(SPECIALTIES, value)?.code, 'internal-medicine');
  assert.equal(specialtyLabel('Cardiology', 'ar'), 'قلب وأوعية دموية');
  assert.equal(referenceOption(SPECIALTIES, 'أمراض القلب')?.code, 'cardiology');
  assert.equal(referenceOption(SPECIALTIES, 'not a specialty'), undefined);
});
