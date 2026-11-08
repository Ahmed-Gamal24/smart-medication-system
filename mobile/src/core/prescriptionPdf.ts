import type { Treatment } from './types.ts';
import { displayTime } from './time.ts';
import { medicationEnd } from './product.ts';

const escape = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );

/** Self-contained, escaped HTML: no remote fonts, images, scripts or patient URLs. */
export function prescriptionHtml(
  rx: Treatment,
  language: 'ar' | 'en',
  fontBase64: string,
  timezone: string,
  exportedAt: Date,
): string {
  const ar = language === 'ar',
    w = (en: string, arabic: string) => (ar ? arabic : en);
  const days = ar
    ? ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
    : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const date = (value?: string | null) => (value ? escape(value) : w('Not specified', 'غير محدد'));
  const field = (label: string, value: unknown) =>
    `<div class="field"><small>${label}</small><div dir="auto">${escape(value || w('Not recorded', 'غير مسجّل'))}</div></div>`;
  // Font bytes are supplied by bundled assets, never by prescription content.
  if (!/^[A-Za-z0-9+/=]+$/.test(fontBase64)) throw new Error('Invalid bundled PDF font');
  const rows = rx.medications
    .map((drug, index) => {
      const schedules = drug.schedules
        .map((slot) => {
          if (slot.frequency === 'as_needed')
            return w(
              'As needed — follow the recorded instructions',
              'عند اللزوم — اتبع التعليمات المسجّلة',
            );
          const pattern =
            slot.frequency === 'daily'
              ? w('Every day', 'كل يوم')
              : slot.days.map((day) => escape(days[day - 1] || '')).join('، ');
          return escape(displayTime(slot.time, language)) + ' · ' + pattern;
        })
        .join('<br>');
      return `<section class="medicine"><h2><span>${index + 1}.</span> <bdi>${escape(drug.drugName)}</bdi></h2>
      <div class="dose" dir="auto">${escape(drug.dosage)}</div>
      <p>${escape(drug.instructions || w('No additional instructions', 'لا توجد تعليمات إضافية'))}</p>
      <p>${schedules || w('No schedule recorded', 'لا يوجد جدول مسجّل')}</p>
      <p class="sub">${w('Medicine end', 'نهاية الدواء')}: ${date(medicationEnd(rx, drug))}
      ${!drug.active ? ' · ' + w('Stopped', 'متوقف') : ''}</p></section>`;
    })
    .join('');
  return `<!doctype html><html lang="${language}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'">
    <title>Dawak — ${w('Prescription', 'روشتة')}</title><style>
    @font-face{font-family:Dawak;src:url(data:font/ttf;base64,${fontBase64}) format('truetype');font-weight:100 900}
    @page{size:A4;margin:18mm}*{box-sizing:border-box}body{font-family:Dawak,sans-serif;color:#172c48;font-size:12px;line-height:1.8;margin:0}
    header{border-bottom:3px solid #225bd1;padding-bottom:14px;margin-bottom:18px}h1{font-size:25px;margin:0}header small{color:#58677b}
    .meta{display:flex;flex-wrap:wrap;width:100%;margin-bottom:12px}.field{display:inline-block;width:50%;vertical-align:top;padding:8px 12px;overflow-wrap:anywhere}
    small,.sub{color:#58677b}.field small{display:block}.field div{unicode-bidi:plaintext;white-space:pre-wrap;overflow-wrap:anywhere}.medicine{border:1px solid #dce3ed;border-radius:10px;padding:14px 18px;margin:14px 0;break-inside:avoid}
    h2{font-size:18px;margin:0 0 5px}h2 span{color:#225bd1}.dose{font-size:15px;font-weight:bold}p{margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere}
    footer{border-top:1px solid #dce3ed;margin-top:22px;padding-top:10px;font-size:10px;color:#58677b}.note{padding:10px 0}
    </style></head><body><header><small>Dawak · دواك</small><h1>${rx.source === 'personal' ? w('Patient-entered medication plan', 'خطة دواء أضافها المريض') : w('Prescription', 'روشتة طبية')}</h1></header>
    <div class="meta">${field(w('Patient', 'المريض'), rx.patientName)}${field(rx.source === 'doctor' ? w('Prescribing doctor', 'الطبيب صاحب الروشتة') : w('Reported prescriber', 'الطبيب المذكور بواسطة المريض'), rx.source === 'doctor' ? rx.doctorName : rx.reportedPrescriber)}
    ${field(w('Record status', 'حالة الروشتة'), rx.status === 'active' ? w('Active', 'نشط') : rx.status === 'completed' ? w('Completed', 'مكتمل') : rx.status === 'cancelled' ? w('Cancelled', 'ملغي') : rx.status)}${field(w('Diagnosis', 'التشخيص'), rx.diagnosis)}${field(w('Treatment starts', 'بداية العلاج'), rx.startDate)}
    ${field(w('Treatment ends', 'نهاية العلاج'), rx.endDate)}${field(w('Schedule timezone', 'المنطقة الزمنية للمواعيد'), timezone)}</div>
    ${rows || '<p>' + w('No medicines recorded', 'لا توجد أدوية مسجّلة') + '</p>'}
    ${rx.notes ? `<div class="note">${field(w('Notes', 'ملاحظات'), rx.notes)}</div>` : ''}
    <footer><p>${w('Exported from the patient’s Dawak record. This copy has no digital signature.', 'نسخة مُصدّرة من سجل المريض في دواك، ولا تحمل توقيعًا إلكترونيًا.')}</p>
    ${rx.source === 'personal' ? '<p>' + w('Entered by the patient; not a doctor-issued prescription.', 'أدخلها المريض؛ ليست روشتة صادرة من طبيب داخل التطبيق.') + '</p>' : ''}
    <p>${w('Record ID', 'رقم السجل')}: <bdi>${escape(rx.id)}</bdi> · ${w('Exported at', 'وقت التصدير')}: <bdi>${escape(exportedAt.toISOString())}</bdi></p></footer></body></html>`;
}
