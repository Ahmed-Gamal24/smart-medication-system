import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { prescriptionHtml } from '../core/prescriptionPdf';
import { UserFacingError } from '../core/client';
import type { Treatment } from '../core/types';

export async function sharePrescription(
  rx: Treatment,
  language: 'ar' | 'en',
  timezone: string,
  stillCurrent: () => boolean,
): Promise<void> {
  const w = (en: string, ar: string) => (language === 'ar' ? ar : en);
  if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync()))
    throw new UserFacingError(
      w(
        'PDF sharing is available in the installed mobile app.',
        'مشاركة PDF متاحة من تطبيق الموبايل المثبّت.',
      ),
    );
  if (!stillCurrent()) return;
  const asset = Asset.fromModule(require('../../assets/fonts/NotoSansArabicUI-Regular.ttf'));
  await asset.downloadAsync();
  if (!asset.localUri)
    throw new UserFacingError(w('Unable to prepare the PDF font.', 'تعذّر تجهيز خط ملف PDF.'));
  const base64 = await new File(asset.localUri).base64();
  if (!stillCurrent()) return;
  const directory = new Directory(Paths.cache, 'dawak-prescription-exports');
  directory.create({ intermediates: true, idempotent: true });
  for (const file of directory.list()) {
    if (
      file instanceof File &&
      file.modificationTime &&
      Date.now() - file.modificationTime > 86400000
    )
      try {
        file.delete();
      } catch {
        /* OS cache cleanup can race this pass. */
      }
  }
  const result = await Print.printToFileAsync({
    html: prescriptionHtml(rx, language, base64, timezone, new Date()),
    width: 595,
    height: 842,
  });
  const generated = new File(result.uri);
  if (!stillCurrent()) {
    generated.delete();
    return;
  }
  const pdf = new File(
    directory,
    'Dawak-prescription-' + rx.id.slice(0, 8) + '-' + Date.now() + '.pdf',
  );
  generated.move(pdf);
  if (!stillCurrent()) {
    pdf.delete();
    return;
  }
  // Keep the cache file after Android's chooser returns: the receiving app may read it later.
  await Sharing.shareAsync(pdf.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: w('Share prescription', 'مشاركة الروشتة'),
  });
}
