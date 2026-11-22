// A browser-only interaction proposal. No API, clinical write, camera, permission,
// notification, PDF export, persistent account or production navigation is implemented here.
import { createDiscovery } from "./discovery.js";
const params = new URLSearchParams(location.search);
const role = ["patient", "doctor", "caregiver"].includes(params.get("role"))
  ? params.get("role")
  : "patient";
const lang = params.get("lang") === "en" ? "en" : "ar";
const w = (en, ar) => (lang === "ar" ? ar : en);
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = {
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  map: '<path d="m3 5 6-3 6 3 6-3v17l-6 3-6-3-6 3Zm6-3v17m6-14v17"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
  locate:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  phone:
    '<path d="m8 3 3 5-3 3a13 13 0 0 0 5 5l3-3 5 3c0 4-3 6-6 4A27 27 0 0 1 4 9C2 6 4 3 8 3Z"/>',
  pill: '<path d="m9 5 10 10M5 19a6 6 0 0 1 0-8l6-6a5.7 5.7 0 0 1 8 8l-6 6a6 6 0 0 1-8 0Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  people:
    '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 5v1"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-12 0 0-1m4 13h4"/>',
  back: '<path d="m14 5-7 7 7 7"/>',
  more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  file: '<path d="M14 3H5v18h14V8Zm0 0v5h5M8 12h8m-8 4h6"/>',
  qr: '<path d="M3 3h6v6H3Zm12 0h6v6h-6ZM3 15h6v6H3Zm12 0h2v2h-2Zm4 0h2v6h-6v-2m-3-7h3m4 0h2M12 3v5m0 9v4M3 12h5"/>',
  shield: '<path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6Zm-4 9 3 3 5-6"/>',
  link: '<path d="m9 15 6-6m-5-3 2-2a5 5 0 0 1 7 7l-2 2m-3 5-2 2a5 5 0 0 1-7-7l2-2"/>',
  settings:
    '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  wifi: '<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 4h0M2 2l20 20"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M5 11v10h14V11"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10M7 4l10 6"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 5h1m4 0h1"/>',
};
const icon = (name, cls = "") =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.info}</svg>`;
const button = (label, action, style = "", glyph = "") =>
  `<button class="button ${style}" data-action="${action}">${glyph ? icon(glyph) : ""}${label}</button>`;
const go = (label, route, style = "", glyph = "") =>
  `<a class="button ${style}" href="#${route}">${glyph ? icon(glyph) : ""}${label}</a>`;
const textLink = (label, route) =>
  `<a class="text-button" href="#${route}">${label}${icon("back", "chevron")}</a>`;
const note = (text, style = "", glyph = "info") =>
  `<div class="note ${style}">${icon(glyph)}<span>${text}</span></div>`;
const tag = (text, style = "", glyph = "") =>
  `<span class="tag ${style}">${glyph ? icon(glyph) : ""}${text}</span>`;
const avatar = (initial, style = "") =>
  `<span class="avatar ${style}" aria-hidden="true">${initial}</span>`;
const patientName = w("Layla Ahmed", "ليلى أحمد");
const doctorName = w("Dr Omar Hassan", "د. عمر حسن");
const patientStrip = () =>
  `<div class="patient-strip">${avatar(w("L", "ل"))}<div><strong>${patientName}</strong><br><small>${w("Patient record · sharing accepted", "ملف المريض · المشاركة مقبولة")}</small></div></div>`;
const field = (name, label, value = "", hint = "", type = "text", attrs = "") =>
  `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${escape(value)}" ${attrs}>${hint ? `<span class="hint">${hint}</span>` : ""}</label>`;
const state = {
  taken: false,
  queued: false,
  reminders: true,
  consent: false,
  declined: false,
  requestSent: false,
  drugTab: "medicines",
  step: 0,
  selectedTime: [],
  draft: {
    diagnosis: "",
    drug: "",
    dosage: "",
    instructions: "",
    hour: "8",
    minute: "00",
    period: "am",
  },
  draftDrugs: [],
  offline: params.get("state") === "offline",
  scenario: params.get("state") || "normal",
};
const root = role === "patient" ? "today" : "patients";
const roots =
  role === "patient"
    ? ["today", "medicines", "discover", "space"]
    : role === "doctor"
      ? ["patients", "space"]
      : ["patients", "inbox", "space"];
const rootNames = {
  today: w("Today", "النهارده"),
  medicines: w("My medicines", "أدويتي"),
  discover: w("Find a doctor", "ابحث عن طبيب"),
  space: w("My space", "حسابي"),
  patients: w("Patients", "المرضى"),
  inbox: w("Alerts", "التنبيهات"),
};
const routeTitles = {
  record: w("Treatment record", "السجل العلاجي"),
  rx: w("Prescription", "الروشتة"),
  report: w("Dose report", "تقرير الجرعات"),
  patient: w("Patient record", "ملف المريض"),
  request: w("Add a patient", "إضافة مريض"),
  qr: w("My sharing QR", "رمز المشاركة"),
  team: w("Doctors and family", "الأطباء والمرافقون"),
  settings: w("Settings", "الإعدادات"),
  add: w("Personal reminder", "تذكير شخصي"),
  compose: w("New prescription", "روشتة جديدة"),
  saved: w("Prescription saved", "تم حفظ الروشتة"),
  health: w("Health information", "البيانات الصحية"),
};
const parents = {
  patient: "patients",
  record: role === "patient" ? "medicines" : "patient",
  rx: role === "patient" ? "medicines" : "record",
  report: role === "patient" ? "today" : "patient",
  request: "patients",
  qr: "space",
  team: "space",
  settings: "space",
  add: "medicines",
  compose: "patient",
  saved: "patient",
  health: role === "patient" ? "space" : "patient",
};
document.documentElement.lang = lang;
document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
if (params.get("embed") === "1") document.body.classList.add("embedded");
if (params.get("large") === "1")
  document.documentElement.classList.add("large-text");
document
  .getElementById("navigation")
  .setAttribute("aria-label", w("Main navigation", "التنقل الرئيسي"));
const screen = document.getElementById("screen");
const sheet = document.getElementById("sheet");
let toastTimer;
function toast(message) {
  const box = document.getElementById("toast");
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.hidden = true), 5500);
}
function dialog(title, body, actions) {
  sheet.innerHTML = `<h2 id="sheet-title">${title}</h2><div>${body}</div><div class="sheet-actions">${actions}${button(w("Close", "إغلاق"), "close", "outline")}</div>`;
  sheet.showModal();
}
function close() {
  if (sheet.open) sheet.close();
}
function listItem(title, description, route, glyph = "file", extra = "") {
  return `<a class="list-item" href="#${route}"><span class="pill-square">${icon(glyph)}</span><span class="grow"><strong>${title}</strong>${description ? `<p>${description}</p>` : ""}</span>${extra || icon("back", "chevron")}</a>`;
}
function today() {
  if (state.scenario === "empty")
    return `<div class="stack"><h1>${w("Today", "النهارده")}</h1><div class="empty-state"><div class="empty-icon">${icon("pill")}</div><h2>${w("Start with one medicine", "ابدأ بإضافة دواء")}</h2><p>${w("Add a reminder from your existing medicine instructions. You don’t need to connect with a doctor.", "أضف تذكيرًا من تعليمات دوائك الحالية. مش لازم تربط حسابك بطبيب.")}</p>${go(w("Add a medicine", "إضافة دواء"), "add", "", "plus")}${go(w("See my prescriptions", "عرض روشتاتي"), "medicines", "outline", "file")}</div></div>`;
  if (state.scenario === "error")
    return `<div class="stack"><h1>${w("Today", "النهارده")}</h1><div class="empty-state"><div class="empty-icon">${icon("wifi")}</div><h2>${w("We couldn’t load today", "تعذّر تحميل جرعات اليوم")}</h2><p>${w("We can’t show whether a dose was recorded until the connection returns.", "مش قادرين نعرض حالة تسجيل الجرعات لحد ما الاتصال يرجع.")}</p>${button(w("Try again", "حاول مرة تانية"), "retry")}${note(w("This preview does not check actual phone alarms.", "النموذج لا يفحص منبّهات الهاتف الفعلية."))}</div></div>`;
  if (!state.reminders)
    return `<div class="stack"><h1>${w("Today", "النهارده")}</h1><div class="empty-state"><div class="empty-icon">${icon("bell")}</div><h2>${w("No reminders selected", "لا توجد تذكيرات مختارة")}</h2><p>${w("Your prescription stays available. Choose its reminders from the prescription menu.", "روشتتك ما زالت متاحة. تقدر تختار تذكيراتها من قائمة خيارات الروشتة.")}</p>${go(w("Open prescription", "فتح الروشتة"), "rx")}</div></div>`;
  return `<div class="stack"><div class="greeting"><div><p class="muted small">${w("Good morning, Layla", "صباح الخير، ليلى")}</p><h1>${w("A little care, every day.", "يومك، خطوة بخطوة.")}</h1></div>${avatar(w("L", "ل"))}</div><div class="date-row">${icon("calendar")}<span>${w("Friday, 20 November · Cairo time", "الجمعة، ٢٠ نوفمبر · بتوقيت القاهرة")}</span></div>${state.offline ? note(w("Offline preview · new confirmations wait on this phone.", "تجربة بدون اتصال · التسجيل الجديد ينتظر الإرسال."), "warm", "wifi") : ""}
  <section class="next-dose stack compact" aria-labelledby="dose-heading"><div class="row between wrap"><span class="eyebrow">${w("YOUR 8 AM DOSE", "جرعة الساعة ٨ صباحًا")}</span>${tag(state.taken ? (state.queued ? w("Waiting to sync", "بانتظار الإرسال") : w("Recorded", "تم التسجيل")) : w("Due now", "موعدها الآن"), "", state.taken ? "check" : "clock")}</div><div><div class="time-hero numeric">8:00 <small>${w("AM", "صباحًا")}</small></div><h2 id="dose-heading">${w("Amlodipine", "أملوديبين")}</h2><p class="drug-line">${w("One 5 mg tablet", "قرص واحد · ٥ مجم")}</p></div><p class="dose-caption">${w("Follow the prescription’s instructions.", "اتبع تعليمات الروشتة الخاصة بك.")}</p>${state.taken ? `<div class="row">${icon("check")}<span>${state.queued ? w("Saved on this phone, not sent yet.", "محفوظ على الهاتف، ولم يُرسل بعد.") : w("You recorded this dose at 8:00 AM.", "سجّلت تناول الجرعة الساعة ٨:٠٠ صباحًا.")}</span></div>` : button(w("I took this dose", "سجّل تناول الجرعة"), "take", "white", "check")}${go(w("Medicine details", "تفاصيل الدواء"), "rx", "quiet")}</section>
  <section class="stack compact"><div class="section-title"><h2>${w("The rest of today", "باقي اليوم")}</h2><span class="small muted">${w("1 dose", "جرعة واحدة")}</span></div><div class="list"><a class="list-item" href="#rx"><span class="time-box numeric">2:00<small>${w("PM", "مساءً")}</small></span><span class="grow"><strong>${w("Metformin", "ميتفورمين")}</strong><p>${w("One tablet · prescribed instructions", "قرص واحد · حسب تعليمات الروشتة")}</p></span>${tag(w("Later", "لاحقًا"), "neutral")}</a></div></section><div class="section-title"><span class="small muted">${w("Your dose recording history", "سجل تسجيل الجرعات")}</span>${textLink(w("View history", "عرض السجل"), "report")}</div></div>`;
}
function prescriptionCard() {
  return `<article class="card prescription"><div class="row between align-start"><a class="card-link grow" href="#rx"><span class="eyebrow">${w("DOCTOR’S PRESCRIPTION", "روشتة من الطبيب")}</span><h3>${doctorName}</h3><p class="source">${w("Internal medicine", "باطنة")}</p></a>${role === "patient" ? `<button class="menu-button" data-action="rx-menu" aria-label="${w("Prescription options", "خيارات الروشتة")}">${icon("more")}</button>` : tag(w("Active", "سارية"))}</div><a class="card-link" href="#rx"><p class="diagnosis">${w("Blood pressure follow-up", "متابعة ضغط الدم")}</p><p class="source">${w("12 November 2026 · 2 medicines", "١٢ نوفمبر ٢٠٢٦ · دواءان")}</p><div class="footer">${tag(w("Active", "سارية"))}${role === "patient" ? `<span class="status-line">${icon("bell")}${state.reminders ? w("Reminders selected", "التذكيرات مختارة") : w("Reminders off", "التذكيرات متوقفة")}</span>` : `<span class="text-button">${w("Open prescription", "فتح الروشتة")}${icon("back", "chevron")}</span>`}</div></a></article>`;
}
function medicineList() {
  return `<div class="list">${listItem(w("Amlodipine", "أملوديبين"), w("One 5 mg tablet · 8:00 AM", "قرص واحد · ٥ مجم · ٨ صباحًا"), "rx", "pill")}${listItem(w("Metformin", "ميتفورمين"), w("One tablet · 2:00 PM", "قرص واحد · ٢ مساءً"), "rx", "pill")}</div>`;
}
function medicines() {
  return `<div class="stack"><div class="section-title"><h1>${w("My medicines", "أدويتي")}</h1><a class="icon-button" href="#add" aria-label="${w("Add a personal medicine", "إضافة دواء شخصي")}">${icon("plus")}</a></div><div class="segmented" role="group" aria-label="${w("Medicines or prescriptions", "الأدوية أو الروشتات")}"><button data-action="tab-medicines" class="${state.drugTab === "medicines" ? "selected" : ""}" aria-pressed="${state.drugTab === "medicines"}">${w("My medicines", "أدويتي")}</button><button data-action="tab-rx" class="${state.drugTab === "rx" ? "selected" : ""}" aria-pressed="${state.drugTab === "rx"}">${w("My prescriptions", "روشتاتي")}</button></div>${state.drugTab === "rx" ? `<p class="small muted">${w("Your prescriptions stay here whether you enable reminders or not.", "روشتاتك محفوظة هنا، سواء فعّلت تذكيراتها أو لا.")}</p>${prescriptionCard()}` : `<p class="small muted">${w("Current medicines, with their original instructions.", "أدويتك الحالية وتعليماتها الأصلية.")}</p>${medicineList()}${note(w("A personal medicine is a reminder you add yourself. It doesn’t create a doctor’s prescription.", "الدواء الشخصي تذكير تضيفه بنفسك، وليس روشتة من طبيب."))}${go(w("Add a personal medicine", "إضافة دواء شخصي"), "add", "outline", "plus")}`}</div>`;
}
function patients() {
  return `<div class="stack"><div class="greeting"><div><p class="muted small">${role === "doctor" ? w("Welcome, Dr Omar", "أهلًا، دكتور عمر") : w("Care, together", "متابعة تطمّنكم")}</p><h1>${role === "doctor" ? w("Your patients, in focus.", "كل مريض، بصورة أوضح.") : w("Who are you following?", "بتتابع مين النهارده؟")}</h1></div>${avatar(role === "doctor" ? w("O", "ع") : w("M", "م"), "blue")}</div><label class="search-field">${icon("search")}<span class="sr-only">${role === "doctor" ? w("Search all linked patients", "ابحث في كل المرضى المرتبطين بك") : w("Search this example list", "ابحث في القائمة التجريبية")}</span><input name="patient-search" type="search" placeholder="${w("Search by patient name", "ابحث باسم المريض")}" autocomplete="off"></label><div class="section-title"><h2>${w("Shared records", "الملفات المشاركة")}</h2>${textLink(w("Add a patient", "إضافة مريض"), "request")}</div><div id="patient-results" class="list">${patientResults("")}</div>${note(role === "doctor" ? w("Prescriptions and dose reports are inside each patient’s record.", "الروشتات وتقرير الجرعات موجودين داخل ملف كل مريض.") : w("You can view shared records. Only the patient records their own doses.", "تقدر تشوف السجل المشارك. المريض وحده بيسجّل تناول جرعاته."))}${state.requestSent ? `<div class="card"><span class="tag warn">${w("Waiting for approval", "بانتظار الموافقة")}</span><p class="small muted">${w("Request reference: DEMO01 · record hidden", "مرجع الطلب: DEMO01 · السجل غير متاح")}</p></div>` : ""}<a class="button outline" href="#request">${icon("qr")}${w("Scan a patient’s QR", "مسح رمز مريض")}</a></div>`;
}
function patientResults(query) {
  const q = query.trim().toLocaleLowerCase();
  const rows = [
    {
      name: patientName,
      initial: w("L", "ل"),
      style: "",
      detail: w("Shared patient record", "ملف المريض المشارك"),
    },
  ];
  const visible = rows.filter((p) => p.name.toLocaleLowerCase().includes(q));
  return visible.length
    ? visible
        .map(
          (p) =>
            `<a class="list-item" href="#patient" data-patient-name="${escape(p.name)}">${avatar(p.initial, p.style)}<span class="grow"><strong>${p.name}</strong><p>${p.detail}</p></span>${icon("back", "chevron")}</a>`,
        )
        .join("")
    : `<div class="empty-state"><h3>${w("No matching patient", "لا يوجد مريض بهذا الاسم")}</h3><p>${w("Try a different name.", "جرّب اسمًا آخر.")}</p></div>`;
}
function patient() {
  if (state.scenario === "revoked")
    return `<div class="empty-state"><div class="empty-icon">${icon("shield")}</div><h1>${w("Sharing has ended", "المشاركة انتهت")}</h1><p>${w("This record is hidden because access is no longer available.", "الملف مخفي لأن صلاحية المشاركة لم تعد متاحة.")}</p>${go(w("Back to patients", "العودة للمرضى"), "patients")}</div>`;
  return `<div class="stack patient-overview"><div class="profile-head">${avatar(w("L", "ل"), "lg")}<div><h1>${patientName}</h1><p class="muted small">${w("61 years · Cairo time", "٦١ سنة · بتوقيت القاهرة")}</p></div></div><div class="row wrap">${tag(w("2 current medicines", "دواءان حاليان"))}${tag(w("2 prescriptions in record", "روشتتان في السجل"), "neutral")}</div><section class="stack compact"><div class="section-title"><h2>${w("Current treatment", "العلاج الحالي")}</h2>${textLink(w("Full record", "كل السجل"), "record")}</div>${medicineList()}</section><section class="stack compact"><div class="section-title"><h2>${w("Dose recordings", "تسجيل الجرعات")}</h2>${textLink(w("View report", "عرض التقرير"), "report")}</div><a class="card card-link" href="#report"><div class="row between"><div><strong>${w("11 of 14 doses recorded as taken", "١١ من ١٤ جرعة مسجّلة كمتناولة")}</strong><p class="small muted">${w("7 days ending 19 November", "٧ أيام تنتهي في ١٩ نوفمبر")}</p></div>${icon("back", "chevron")}</div><p class="small muted" style="margin-top:9px">${w("2 without confirmation · 1 recorded not taken", "جرعتان بدون تأكيد · جرعة مسجّلة لم تُؤخذ")}</p></a></section><div class="list">${listItem(w("Health information", "البيانات الصحية"), w("Patient-entered medical history", "تاريخ مرضي أدخله المريض"), "health", "person")}${listItem(w("Treatment record", "السجل العلاجي"), w("Prescriptions, authors and dates", "الروشتات وأطباؤها وتواريخها"), "record", "file")}</div>${role === "doctor" ? `<div class="floating-action">${go(w("Write a prescription", "كتابة روشتة"), "compose", "", "plus")}</div>` : note(w("Shared access · viewing only", "مشاركة السجل · عرض فقط"), "soft", "shield")}</div>`;
}
function record() {
  return `<div class="stack">${role !== "patient" ? patientStrip() : ""}<h1>${w("Treatment record", "السجل العلاجي")}</h1><p class="small muted">${w("Each prescription keeps its author, specialty and original instructions.", "كل روشتة بمصدرها وتخصص طبيبها وتعليماتها الأصلية.")}</p>${prescriptionCard()}<article class="card prescription"><span class="eyebrow">${w("PREVIOUS PRESCRIPTION", "روشتة سابقة")}</span><h3>${w("Dr Salma Adel", "د. سلمى عادل")}</h3><p class="source">${w("Dermatology · 12 September 2026", "جلدية · ١٢ سبتمبر ٢٠٢٦")}</p><p class="diagnosis">${w("Previous treatment follow-up", "متابعة علاج سابق")}</p>${tag(w("Completed", "منتهية"), "neutral")}<details><summary>${w("Prescription overview", "ملخص الروشتة")}</summary><p class="small muted">${w("A completed fictional course. Original medicine instructions and history remain readable.", "علاج افتراضي منتهٍ. تظل تعليماته وسجله محفوظين للقراءة.")}</p></details></article></div>`;
}
function rx() {
  return `<div class="stack">${role !== "patient" ? patientStrip() : ""}<section><div class="row between"><span class="eyebrow">${w("DOCTOR’S PRESCRIPTION", "روشتة من الطبيب")}</span>${role === "patient" ? `<button class="menu-button" data-action="rx-menu" aria-label="${w("Prescription options", "خيارات الروشتة")}">${icon("more")}</button>` : tag(w("Active", "سارية"))}</div><h1>${w("Blood pressure follow-up", "متابعة ضغط الدم")}</h1><p class="muted">${doctorName} · ${w("Internal medicine", "باطنة")}</p><p class="small muted">${w("12 November 2026 · Patient: Layla Ahmed", "١٢ نوفمبر ٢٠٢٦ · المريضة: ليلى أحمد")}</p></section><div class="card"><div class="row"><span class="pill-square">${icon("pill")}</span><div><h2>${w("Amlodipine", "أملوديبين")}</h2><p>${w("One 5 mg tablet", "قرص واحد · ٥ مجم")}</p></div></div><hr class="divider"><div class="stack compact"><div class="row">${icon("clock")}<span>${w("Every day · 8:00 AM", "كل يوم · ٨ صباحًا")}</span></div><p class="small muted">${w("Follow the original prescribed instructions. No end date is recorded.", "اتبع التعليمات الأصلية للطبيب. تاريخ النهاية غير مسجّل.")}</p></div></div><div class="card"><div class="row"><span class="pill-square">${icon("pill")}</span><div><h2>${w("Metformin", "ميتفورمين")}</h2><p>${w("One tablet · see prescribed strength", "قرص واحد · حسب التركيز الموصوف")}</p></div></div><hr class="divider"><div class="row">${icon("clock")}<span>${w("Every day · 2:00 PM", "كل يوم · ٢ مساءً")}</span></div></div>${role === "patient" ? `<div class="note soft">${icon("bell")}<div><strong>${state.reminders ? w("Reminder selection is on", "تذكيرات الروشتة مختارة") : w("This prescription’s reminders are off", "تذكيرات الروشتة متوقفة")}</strong><br>${w("Use ⋮ to choose reminders or share a PDF. Phone setup is a separate step.", "من ⋮ اختار التذكيرات أو مشاركة PDF. إعداد منبّه الهاتف خطوة مستقلة.")}</div></div>` : ""}${note(w("Fictional example. The prototype does not prescribe or calculate doses.", "مثال افتراضي. النموذج لا يصف علاجًا ولا يحسب جرعات."))}</div>`;
}
function report() {
  return `<div class="stack">${role !== "patient" ? patientStrip() : ""}<div><h1>${w("A clearer dose history", "صورة أوضح للجرعات")}</h1><p class="muted small">${w("13–19 November · 7 days · Cairo time", "١٣–١٩ نوفمبر · ٧ أيام · بتوقيت القاهرة")}</p></div><section class="report-hero"><p class="eyebrow">${w("RECORDED AS TAKEN", "مسجّلة كمتناولة")}</p><p class="report-number numeric">11 <small>${w("of 14 doses", "من ١٤ جرعة")}</small></p><div class="bar" aria-hidden="true"><span class="taken" style="flex:10"></span><span class="late" style="flex:1"></span><span class="unconfirmed" style="flex:2"></span><span class="skipped" style="flex:1"></span></div><div class="legend"><div><span><i style="background:#0b6354"></i>${w("On time", "في موعدها")}</span><strong>10</strong></div><div><span><i style="background:#a76227"></i>${w("Late recording", "مسجّلة متأخرة")}</span><strong>1</strong></div><div><span><i style="background:#697b74"></i>${w("Unconfirmed", "بدون تأكيد")}</span><strong>2</strong></div><div><span><i style="background:#bc655e"></i>${w("Recorded not taken", "مسجّلة لم تُؤخذ")}</span><strong>1</strong></div></div></section>${note(w("These are patient recordings, not proof that medicine was swallowed. An unconfirmed dose does not prove it was missed.", "دي تسجيلات المريض، وليست إثباتًا لتناول الدواء. عدم التأكيد لا يعني بالضرورة أن الجرعة لم تُؤخذ."))}<section class="stack compact"><h2>${w("By medicine", "كل دواء على حدة")}</h2><div class="report-list">${reportMedicine(w("Amlodipine", "أملوديبين"), 6, 7, "6 / 0 / 1 / 0", w("1 unconfirmed", "جرعة بدون تأكيد"))}${reportMedicine(w("Metformin", "ميتفورمين"), 5, 7, "4 / 1 / 1 / 1", w("1 unconfirmed · 1 not taken", "جرعة بدون تأكيد · جرعة لم تُؤخذ"))}</div></section></div>`;
}
function reportMedicine(name, taken, total, breakdown, gap) {
  const labels = [
    w("On time", "في موعدها"),
    w("Late recording", "مسجّلة متأخرة"),
    w("Unconfirmed", "بدون تأكيد"),
    w("Recorded not taken", "مسجّلة لم تُؤخذ"),
  ];
  const counts = breakdown.split("/").map((value) => Number(value.trim()));
  const time =
    name === w("Amlodipine", "أملوديبين")
      ? w("8:00 AM", "٨ صباحًا")
      : w("2:00 PM", "٢ مساءً");
  return `
    <article class="card">
      <div class="row between wrap-large">
        <h3>${name}</h3><strong>${w(`${taken} of ${total}`, `${taken} من ${total}`)}</strong>
      </div>
      <p class="small muted">${w("Recorded as taken · Dr Omar Hassan’s prescription", "مسجّلة كمتناولة · روشتة د. عمر حسن")}</p>
      <p class="small" style="margin-top:8px;color:var(--amber)">${gap}</p>
      <details>
        <summary>${w("Show recording details", "عرض تفاصيل التسجيل")}</summary>
        <div class="legend">${labels.map((label, index) => `<div><span>${label}</span><strong>${counts[index]}</strong></div>`).join("")}</div>
        <div class="file-row">${icon("clock")}<div><strong>${w("19 November", "١٩ نوفمبر")} · ${time}</strong><p class="small muted">${w("No confirmation recorded", "لا يوجد تأكيد مسجّل")}</p></div></div>
        ${textLink(w("Source prescription", "الروشتة الأصلية"), "rx")}
      </details>
    </article>`;
}

function request() {
  return `<div class="stack"><h1>${w("Connect with a patient", "إضافة مريض بسهولة")}</h1><p class="muted">${w("Ask the patient to open My sharing QR on their phone.", "اطلب من المريض يفتح رمز المشاركة من حسابه.")}</p><div class="scan-area">${icon("qr")}</div><p class="small muted">${w("Camera position preview. This browser prototype does not access the camera or scan real codes.", "معاينة مكان الكاميرا. النموذج لا يفتح الكاميرا ولا يمسح رمزًا حقيقيًا.")}</p>${button(w("Preview a scanned request", "معاينة طلب بعد المسح"), "scanned", "", "qr")}<details><summary>${w("Enter patient ID instead", "إدخال معرّف المريض بدلًا من المسح")}</summary><form id="manual-request" class="stack compact">${field("patient-id", w("Patient identifier", "معرّف المريض"), "", "", "text", 'required maxlength="100"')}${button(w("Preview request", "معاينة الطلب"), "submit-request", "secondary")}</form></details>${note(w("Scanning prepares a request. The patient decides whether to share their record.", "المسح يجهّز طلب مشاركة. المريض هو اللي بيوافق على فتح سجله."), "soft", "shield")}</div>`;
}
function space() {
  return `<div class="stack"><div class="profile-head">${avatar(role === "patient" ? w("L", "ل") : w("O", "ع"), "lg")}<div><h1>${role === "patient" ? patientName : role === "doctor" ? doctorName : w("Mona Ahmed", "منى أحمد")}</h1><p class="small muted">${role === "patient" ? w("Patient account", "حساب مريض") : role === "doctor" ? w("Approved doctor · internal medicine", "طبيب معتمَد · باطنة") : w("Caregiver account", "حساب مرافق")}</p></div></div>${role === "patient" ? `<div class="list">${listItem(w("My sharing QR", "رمز المشاركة الخاص بي"), w("Let a doctor or caregiver request access", "لطلب مشاركة السجل مع طبيب أو مرافق"), "qr", "qr")}${listItem(w("Doctors and family", "الأطباء والمرافقون"), w("Manage who can view your record", "تحكّم في الأشخاص اللي يقدروا يشوفوا سجلك"), "team", "people")}${listItem(w("My health information", "بياناتي الصحية"), w("Optional information and treatment timezone", "بيانات اختيارية وتوقيت العلاج"), "health", "person")}</div>` : ""}<div class="list">${role === "doctor" ? listItem(w("My clinics and public profile", "عياداتي وملفي العام"), w("Locations and hours at each clinic", "أماكن العيادات ومواعيدك في كل عيادة"), "clinics", "pin") : ""}${listItem(w("Reminders and settings", "التذكيرات والإعدادات"), w("Phone permissions, language and account", "صلاحيات الهاتف واللغة والحساب"), "settings", "settings")}${listItem(w("Alerts", "التنبيهات"), w("Sharing requests and account updates", "طلبات المشاركة وتحديثات الحساب"), "inbox", "bell")}</div><details><summary>${w("Optional smart medication box", "صندوق الدواء الذكي · اختياري")}</summary><p class="small muted">${w("Pairing remains an optional feature in the existing app. This proposal does not redesign its hardware workflow yet.", "الربط بالصندوق ميزة اختيارية موجودة في التطبيق الحالي. رحلة الهاردوير خارج هذه الجولة من التصميم.")}</p></details><p class="small muted">${w("Dawak · proposed design · fictional account", "دواك · تصميم مقترح · حساب افتراضي")}</p></div>`;
}
function settings() {
  return `<div class="stack"><h1>${w("Clear, simple settings", "إعدادات واضحة وبسيطة")}</h1><div class="card stack compact"><div class="row">${icon("bell")}<h2>${w("Medicine reminders", "تذكيرات الدواء")}</h2></div><p class="muted small">${w("Android alarm playback requires notification and exact-alarm access. iPhone currently supports notifications, not looping alarms.", "منبّه أندرويد يحتاج صلاحيات الإشعارات والمنبّهات الدقيقة. iPhone حاليًا يستخدم إشعارات، وليس منبّهًا متكرر الصوت.")}</p>${button(w("Preview phone setup", "معاينة إعداد الهاتف"), "phone-setup", "secondary")}${note(w("Permission requests and test alarms run only in the native app.", "طلب الصلاحيات وتجربة المنبّه يعملان داخل التطبيق الفعلي فقط."))}</div><div class="list">${listItem(w("Language and text size", "اللغة وحجم الخط"), w("Available in the design review controls", "متاحة في أدوات مراجعة التصميم"), "settings", "person")}${listItem(w("Security and privacy", "الأمان والخصوصية"), w("Account deletion stays available", "حذف الحساب يظل متاحًا"), "settings", "shield")}</div></div>`;
}
function qr() {
  return `<div class="stack"><h1>${w("Your record, your choice.", "سجلك، بموافقتك أنت.")}</h1><p class="muted">${w("Show your sharing QR to a doctor or caregiver. They send a request; you decide.", "ورّي رمز المشاركة للطبيب أو المرافق. هو يرسل طلب، وأنت تختار توافق أو لا.")}</p><div class="card" style="text-align:center"><div class="qr-place" aria-label="${w("QR position placeholder, not a scannable code", "مكان رمز المشاركة، وليس رمزًا قابلًا للمسح")}">${icon("qr")}</div><h2>${patientName}</h2><p class="small muted">${w("QR placeholder · design only", "مكان الرمز · للتصميم فقط")}</p></div>${go(w("Manage sharing requests", "إدارة طلبات المشاركة"), "team", "secondary", "people")}${note(w("A QR contains a patient identifier. It never grants record access on its own.", "الرمز يحتوي على معرّف المريض. امتلاكه وحده لا يتيح فتح السجل."), "", "shield")}</div>`;
}
function team() {
  return `<div class="stack"><h1>${w("Who can see your record?", "مين يقدر يشوف سجلك؟")}</h1><p class="muted small">${w("You control record sharing. Caregiver alerts are a separate choice.", "أنت المتحكّم في مشاركة السجل. تنبيهات المرافق اختيار منفصل.")}</p><div class="card stack compact"><div class="row">${avatar(w("S", "س"), "blue")}<div><h2>${w("Dr Salma Adel", "د. سلمى عادل")}</h2><p class="small muted">${w("Dermatology · requests record access", "جلدية · تطلب الاطّلاع على السجل")}</p></div></div>${state.declined ? tag(w("Request declined", "تم رفض الطلب"), "neutral") : state.consent ? tag(w("Sharing accepted", "تمت الموافقة"), "", "check") : `<p class="small muted">${w("Can view your shared health information, prescriptions and dose report while sharing is active.", "تقدر تشوف بياناتك الصحية وروشتاتك وتقرير الجرعات ما دامت المشاركة مفعّلة.")}</p>${button(w("Allow record sharing", "السماح بمشاركة السجل"), "consent")}${button(w("Decline", "رفض الطلب"), "decline", "outline")}`}</div><div class="list">${listItem(doctorName, w("Internal medicine · sharing accepted", "باطنة · المشاركة مقبولة"), "record", "person")}</div>${note(w("Revoking sharing removes future access; your prescriptions stay in your record.", "إلغاء المشاركة يمنع الوصول للسجل، وروشتاتك تفضل محفوظة عندك."))}</div>`;
}
function health() {
  return `<div class="stack">${role !== "patient" ? patientStrip() : ""}<h1>${w("Recorded health information", "البيانات الصحية المسجّلة")}</h1><div class="card stack"><div><span class="eyebrow">${w("PATIENT-ENTERED HISTORY", "تاريخ مرضي أدخله المريض")}</span><p>${w("Follow-up for high blood pressure. Fictional example, not verified clinical history.", "متابعة ضغط الدم. مثال افتراضي، وليس تاريخًا مرضيًا موثّقًا من طبيب.")}</p></div><div><span class="eyebrow">${w("BLOOD TYPE", "فصيلة الدم")}</span><p>${w("Not provided", "غير مسجّلة")}</p></div><div><span class="eyebrow">${w("TREATMENT TIMEZONE", "توقيت العلاج")}</span><p>${w("Cairo · Africa/Cairo", "القاهرة · Africa/Cairo")}</p></div></div>${note(w("Structured allergy and vital-sign records are not available in the current API. Missing data is not a negative clinical finding.", "النسخة الحالية لا توفر سجلًا منظّمًا للحساسية أو القياسات الحيوية. عدم وجود البيانات لا يعني عدم وجود الحالة."))}</div>`;
}
function inbox() {
  return `<div class="stack"><h1>${w("Alerts", "التنبيهات")}</h1><div class="list">${role === "patient" ? listItem(w("A new sharing request", "طلب مشاركة جديد"), w("Review who is asking to see your record", "راجع مين بيطلب الاطّلاع على سجلك"), "team", "people") : listItem(w("Record sharing is available", "مشاركة السجل متاحة"), w("Open an accepted patient’s record", "افتح ملف مريض وافق على المشاركة"), "patient", "shield")}</div>${note(w("A visual example only. Remote alert delivery depends on provider configuration and patient permissions.", "مثال بصري فقط. وصول التنبيهات عن بُعد يحتاج إعداد الخدمة وصلاحيات المريض."))}</div>`;
}
function composer(personal = false) {
  const step = personal ? 1 : state.step;
  return `<div class="stack">${personal ? "" : patientStrip()}<div><p class="eyebrow">${personal ? w("FROM YOUR EXISTING INSTRUCTIONS", "من تعليمات دوائك الحالية") : w(`STEP ${step + 1} OF 3`, `الخطوة ${step + 1} من ٣`)}</p><h1>${personal ? w("Add a personal reminder", "أضف تذكيرًا شخصيًا") : step === 0 ? w("Prescription details", "تفاصيل الروشتة") : step === 1 ? w("Medicine and its times", "الدواء ومواعيده معًا") : w("Review before saving", "راجع قبل الحفظ")}</h1>${!personal ? `<div class="stepper" aria-hidden="true">${[0, 1, 2].map((n) => `<span class="${n <= step ? "on" : ""}"></span>`).join("")}</div>` : ""}</div><form id="composer" class="stack" data-personal="${personal}">${step === 0 ? `${field("diagnosis", w("Diagnosis or reason for visit", "التشخيص أو سبب الزيارة"), state.draft.diagnosis, w("Optional, as recorded by the doctor", "اختياري، حسب ما يكتبه الطبيب"), "text", 'maxlength="255"')}<div class="note soft">${icon("calendar")}<span>${w("Starts today · no end date selected", "بداية العلاج اليوم · لم يُحدد تاريخ نهاية")}<br>${w("Date editing is shown in the existing app; this slice focuses on medicine entry.", "تعديل التواريخ موجود بالتطبيق؛ هذه المعاينة تركز على إدخال الأدوية.")}</span></div>` : step === 1 ? `${state.draftDrugs.map((d, i) => `<div class="card row between"><div><h3>${escape(d.drug)}</h3><p class="small muted">${escape(d.dosage)} · ${escape(d.times.join(" · "))}</p></div>${tag(w("Added", "مضاف"), "", "check")}</div>`).join("")}<section class="medicine-form stack"><div class="section-title"><h2>${personal ? w("Medicine instructions", "تعليمات الدواء") : w(`Medicine ${state.draftDrugs.length + 1}`, `الدواء ${state.draftDrugs.length + 1}`)}</h2><span class="pill-square">${icon("pill")}</span></div>${field("drug", w("Medicine name", "اسم الدواء"), state.draft.drug, "", "text", 'required maxlength="255"')}${field("dosage", w("Dose as instructed", "الجرعة حسب التعليمات"), state.draft.dosage, w("The app does not calculate doses.", "التطبيق لا يحسب الجرعات."), "text", 'required maxlength="255"')}<div class="field"><span>${w("Dose times", "مواعيد الجرعات")}</span><p class="hint">${w("Daily times in the patient’s Cairo timezone.", "مواعيد يومية بتوقيت المريض في القاهرة.")}</p></div><div class="time-input-row">${field("hour", w("Hour", "الساعة"), state.draft.hour, "", "number", 'min="1" max="12" required')}${field("minute", w("Minute", "الدقيقة"), state.draft.minute, "", "number", 'min="0" max="59" required')}<label class="field"><span>${w("AM / PM", "صباحًا / مساءً")}</span><select name="period"><option value="am" ${state.draft.period === "am" ? "selected" : ""}>${w("AM", "صباحًا")}</option><option value="pm" ${state.draft.period === "pm" ? "selected" : ""}>${w("PM", "مساءً")}</option></select></label></div>${button(w("Add this time", "إضافة الموعد"), "add-time", "outline", "plus")}<div class="row wrap" id="selected-times">${state.selectedTime.map((t) => `<span class="time-badge">${icon("clock")}${escape(t)}</span>`).join("")}</div><label class="field"><span>${w("Additional instructions", "تعليمات إضافية")}</span><textarea name="instructions" maxlength="4000">${escape(state.draft.instructions)}</textarea></label></section>${!personal ? button(w("Save medicine and add another", "حفظ الدواء وإضافة دواء آخر"), "add-another", "outline", "plus") : note(w("Follow existing instructions. This creates a reminder, not a doctor’s prescription.", "اتبع التعليمات الموجودة لديك. ده تذكير، وليس روشتة من طبيب."))}` : `<div class="card"><span class="eyebrow">${w("DIAGNOSIS", "التشخيص")}</span><h2>${escape(state.draft.diagnosis) || w("Not recorded", "غير مسجّل")}</h2>${state.draftDrugs.map((d) => `<div class="medicine-preview"><span class="pill-square">${icon("pill")}</span><div><h3>${escape(d.drug)}</h3><p>${escape(d.dosage)}</p><p class="small muted">${escape(d.times.join(" · "))}</p>${d.instructions ? `<p class="small muted">${escape(d.instructions)}</p>` : ""}</div></div>`).join("")}</div>${note(w("Saving sends a prescription. It does not enable patient reminders automatically.", "الحفظ يرسل الروشتة للمريض، ولا يفعّل التذكيرات تلقائيًا."), "soft", "bell")}`}<p id="form-error" class="error-text" role="alert" hidden></p><div class="floating-action">${button(personal ? w("Preview saving reminder", "معاينة حفظ التذكير") : step === 2 ? w("Preview sending prescription", "معاينة إرسال الروشتة") : step === 0 ? w("Continue to medicines", "التالي: الأدوية") : w("Review prescription", "مراجعة الروشتة"), "submit-composer", "", "check")}${!personal && step > 0 ? button(w("Previous step", "الخطوة السابقة"), "previous", "quiet") : ""}</div></form></div>`;
}
function saved() {
  return `<div class="stack"><div class="empty-state"><div class="empty-icon">${icon("check")}</div><span class="tag neutral">${w("Prototype simulation", "محاكاة في النموذج")}</span><h1>${w("Prescription preview complete", "معاينة الروشتة اكتملت")}</h1><p>${w("In the app, Layla will receive the prescription and choose whether to enable its reminders. No record was saved here.", "في التطبيق، الروشتة تظهر لليلى وهي تختار تفعيل التذكيرات. لم يُحفظ أي سجل فعلي هنا.")}</p>${go(w("Back to patient record", "العودة لملف المريض"), "patient")}${go(w("View treatment record", "عرض السجل العلاجي"), "record", "outline")}</div></div>`;
}
const discovery = createDiscovery({
  w,
  escape,
  icon,
  tag,
  avatar,
  go,
  note,
  button,
  field,
  dialog,
  close,
  toast,
  lang,
  role,
  render: () => {
    const top = screen.scrollTop;
    render();
    screen.scrollTop = top;
  },
});
Object.assign(routeTitles, discovery.titles);
const renderers = {
  ...discovery.pages,
  today,
  medicines,
  patients,
  patient,
  record,
  rx,
  report,
  request,
  space,
  settings,
  qr,
  team,
  health,
  inbox,
  compose: () => composer(false),
  add: () => composer(true),
  saved,
};
function route() {
  return location.hash.slice(1).split("?")[0] || root;
}
function render(focus = false) {
  let name = route();
  if (!renderers[name]) {
    location.hash = root;
    return;
  }
  if (Object.hasOwn(discovery.pages, name) && !discovery.allowed(name)) {
    location.hash = root;
    return;
  }
  if (role !== "doctor" && ["compose", "saved"].includes(name)) {
    location.hash = root;
    return;
  }
  if (
    role !== "patient" &&
    ["today", "medicines", "add", "qr", "team"].includes(name)
  ) {
    location.hash = root;
    return;
  }
  close();
  const heading = routeTitles[name] || rootNames[name] || w("Dawak", "دواك");
  document.title = `${heading} · ${w("Dawak design preview", "معاينة تصميم دواك")}`;
  document.getElementById("app-header").innerHTML =
    `${roots.includes(name) ? `<div class="brand"><span class="brand-mark">${icon("pill")}</span>${w("Dawak", "دواك")}</div>` : `<button class="icon-button bare back" data-action="back" aria-label="${w("Back", "رجوع")}">${icon("back")}<small>${w("Back", "رجوع")}</small></button><span class="header-title">${heading}</span>`}<a class="icon-button bare ${name === "inbox" ? "" : "dot"}" href="#inbox" aria-label="${w("Alerts", "التنبيهات")}">${icon("bell")}</a>`;
  screen.innerHTML = renderers[name]();
  screen.scrollTop = 0;
  const patientRoutes = [
    "patient",
    "record",
    "rx",
    "report",
    "request",
    "compose",
    "saved",
    "health",
  ];
  const active = roots.includes(name)
    ? name
    : role === "patient"
      ? name === "doctor-public"
        ? "discover"
        : ["rx", "record", "add"].includes(name)
          ? "medicines"
          : name === "report"
            ? "today"
            : "space"
      : patientRoutes.includes(name)
        ? "patients"
        : "space";
  document.getElementById("navigation").innerHTML = roots
    .map(
      (n) =>
        `<a class="nav-item ${active === n ? "active" : ""}" ${active === n ? 'aria-current="page"' : ""} href="#${n}">${icon({ today: "sun", medicines: "pill", discover: "pin", patients: "people", space: "person", inbox: "bell" }[n])}<span>${rootNames[n]}</span></a>`,
    )
    .join("");
  if (focus) screen.focus({ preventScroll: true });
}
function capture() {
  const f = document.getElementById("composer");
  if (f)
    for (const [key, value] of new FormData(f))
      if (key in state.draft) state.draft[key] = String(value);
}
function timeValue() {
  const d = state.draft;
  const hour = Number(d.hour),
    minute = Number(d.minute);
  if (
    !Number.isInteger(hour) ||
    hour < 1 ||
    hour > 12 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59
  )
    return null;
  return `${hour}:${String(minute).padStart(2, "0")} ${d.period === "pm" ? w("PM", "مساءً") : w("AM", "صباحًا")}`;
}
function formError(text) {
  const e = document.getElementById("form-error");
  e.textContent = text;
  e.hidden = false;
  e.scrollIntoView({ block: "nearest" });
}
function rememberDrug() {
  capture();
  if (!state.draft.drug.trim() || !state.draft.dosage.trim()) {
    formError(
      w(
        "Enter the medicine name and prescribed dose.",
        "اكتب اسم الدواء والجرعة حسب التعليمات.",
      ),
    );
    return false;
  }
  const time = timeValue();
  if (!state.selectedTime.length && time) state.selectedTime.push(time);
  if (!state.selectedTime.length) {
    formError(
      w(
        "Choose at least one valid time.",
        "اختار موعدًا صحيحًا واحدًا على الأقل.",
      ),
    );
    return false;
  }
  state.draftDrugs.push({ ...state.draft, times: [...state.selectedTime] });
  state.draft.drug = "";
  state.draft.dosage = "";
  state.draft.instructions = "";
  state.selectedTime = [];
  return true;
}
document.addEventListener("input", (event) => {
  if (event.target.name === "patient-search")
    document.getElementById("patient-results").innerHTML = patientResults(
      event.target.value,
    );
});
document.addEventListener("submit", (event) => {
  event.preventDefault();
  if (discovery.submit(event.target)) return;
  if (event.target.id === "manual-request") {
    dialog(
      w("Request preview", "معاينة الطلب"),
      `<p>${w("No patient data is disclosed before acceptance. This demo does not validate a real identifier.", "لا تظهر بيانات المريض قبل الموافقة. النموذج لا يتحقق من معرّف حقيقي.")}</p>`,
      button(
        w("Simulate sending request", "محاكاة إرسال الطلب"),
        "send-request",
      ),
    );
    return;
  }
  if (event.target.id !== "composer") return;
  capture();
  const personal = event.target.dataset.personal === "true";
  if (!personal && state.step === 0) {
    state.step = 1;
    render();
    return;
  }
  if (personal) {
    if (!rememberDrug()) return;
    dialog(
      w("Personal reminder preview", "معاينة التذكير الشخصي"),
      `<p>${w("No medicine or alarm was saved. The native app will save the existing instructions and ask for phone permissions.", "لم يُحفظ دواء أو منبّه. التطبيق الفعلي يحفظ التعليمات ويطلب صلاحيات الهاتف.")}</p>`,
      go(w("Back to medicines", "العودة للأدوية"), "medicines"),
    );
    return;
  }
  if (state.step === 1) {
    if (
      state.draft.drug.trim() ||
      state.draft.dosage.trim() ||
      !state.draftDrugs.length
    ) {
      if (!rememberDrug()) return;
    }
    state.step = 2;
    render();
    return;
  }
  location.hash = "saved";
});
document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  if (action.startsWith("submit-")) {
    target.closest("form")?.requestSubmit();
    return;
  }
  event.preventDefault();
  if (discovery.action(action, target)) return;
  switch (action) {
    case "back":
      if (route() === "clinic-edit") {
        discovery.action("directory-leave", target);
        break;
      }
      if (route() === "compose" && state.step > 0) {
        capture();
        state.step--;
        render();
      } else if (["compose", "add"].includes(route()))
        dialog(
          w("Leave this draft?", "الخروج من المسودة؟"),
          `<p>${w("This browser-only draft has not been saved.", "المسودة دي موجودة في النموذج فقط ولم تُحفظ.")}</p>`,
          button(
            w("Leave draft", "الخروج من المسودة"),
            "leave-draft",
            "danger",
          ),
        );
      else
        location.hash = Object.hasOwn(discovery.pages, route())
          ? discovery.parent(route())
          : parents[route()] || root;
      break;
    case "leave-draft":
      close();
      state.step = 0;
      state.draftDrugs = [];
      state.selectedTime = [];
      for (const key of ["diagnosis", "drug", "dosage", "instructions"])
        state.draft[key] = "";
      location.hash = parents[route()] || root;
      break;
    case "close":
      close();
      break;
    case "retry":
      state.scenario = "normal";
      render();
      break;
    case "take":
      dialog(
        w("Record this dose?", "تسجيل تناول الجرعة؟"),
        `<p>${w("Amlodipine · your 8:00 AM dose. Confirm only if you took it. This is a fictional preview.", "أملوديبين · جرعة ٨ صباحًا. أكّد فقط إذا تناولتها. هذه معاينة افتراضية.")}</p>`,
        button(
          w("Yes, I took it", "نعم، تناولت الجرعة"),
          "confirm-take",
          "",
          "check",
        ),
      );
      break;
    case "confirm-take":
      close();
      state.taken = true;
      state.queued = state.offline;
      render();
      toast(
        state.queued
          ? w(
              "Preview: saved locally, waiting to sync.",
              "معاينة: محفوظ محليًا وبانتظار الإرسال.",
            )
          : w(
              "Preview: dose recording confirmed.",
              "معاينة: تم تأكيد تسجيل الجرعة.",
            ),
      );
      break;
    case "tab-rx":
      state.drugTab = "rx";
      render();
      break;
    case "tab-medicines":
      state.drugTab = "medicines";
      render();
      break;
    case "rx-menu":
      dialog(
        w("Prescription options", "خيارات الروشتة"),
        `<p>${doctorName} · ${w("12 November 2026", "١٢ نوفمبر ٢٠٢٦")}</p>`,
        button(
          state.reminders
            ? w("Stop this prescription’s reminders", "إيقاف تذكيرات الروشتة")
            : w("Turn medicines into reminders", "تحويل الأدوية إلى تذكيرات"),
          "reminders",
          "secondary",
          "bell",
        ) +
          button(
            w("Share as PDF", "مشاركة بصيغة PDF"),
            "share",
            "outline",
            "share",
          ),
      );
      break;
    case "reminders":
      close();
      dialog(
        w("Your reminder choice", "اختيار تذكيرات الروشتة"),
        `<p>${state.reminders ? w("Stop reminders for this prescription only. Its instructions stay in your record.", "إيقاف تذكيرات هذه الروشتة فقط. تعليماتها تظل محفوظة في سجلك.") : w("Use the prescribed times for this prescription. Phone permissions and alarm availability must be checked in the native app.", "استخدام مواعيد هذه الروشتة. صلاحيات الهاتف وتفعيل المنبّه يتم التحقق منها داخل التطبيق الفعلي.")}</p>`,
        button(
          w("Confirm preview choice", "تأكيد الاختيار في النموذج"),
          "confirm-reminders",
        ),
      );
      break;
    case "confirm-reminders":
      state.reminders = !state.reminders;
      close();
      render();
      toast(
        w(
          "Preview preference changed. No alarm was scheduled.",
          "تغيّر الاختيار في النموذج. لم تتم جدولة منبّه.",
        ),
      );
      break;
    case "share":
      close();
      dialog(
        w("Share prescription", "مشاركة الروشتة"),
        `<p>${w("The app creates a PDF on your phone, then opens the system share sheet. No real PDF or share action runs in this proposal.", "التطبيق ينشئ PDF على هاتفك ثم يفتح قائمة المشاركة. النموذج لا ينشئ ملفًا ولا يشاركه فعليًا.")}</p>`,
        "",
      );
      break;
    case "scanned":
      dialog(
        w("Sharing request", "طلب مشاركة السجل"),
        `<p>${w("The patient identifier has been read in this simulated step. Their name and record stay hidden before acceptance.", "تمت قراءة معرّف المريض في هذه الخطوة الافتراضية. الاسم والسجل يظلان مخفيين قبل الموافقة.")}</p>${role === "caregiver" ? `<label class="field"><span>${w("Relationship", "صلة العلاقة")}</span><select name="relationship"><option>${w("Family", "من العائلة")}</option><option>${w("Friend", "صديق")}</option><option>${w("Caregiver", "مرافق")}</option></select></label><br>` : ""}`,
        button(
          w("Simulate sending request", "محاكاة إرسال الطلب"),
          "send-request",
        ),
      );
      break;
    case "send-request":
      state.requestSent = true;
      close();
      location.hash = "patients";
      toast(
        w(
          "Preview: request pending. No patient record access.",
          "معاينة: الطلب بانتظار الموافقة. لا يتيح فتح السجل.",
        ),
      );
      break;
    case "consent":
      dialog(
        w("Share with Dr Salma?", "مشاركة السجل مع د. سلمى؟"),
        `<p>${w("She will be able to read your shared health information, prescriptions and dose report. You can revoke access later.", "ستتمكن من قراءة بياناتك الصحية وروشتاتك وتقرير الجرعات. تقدر تلغي المشاركة لاحقًا.")}</p>`,
        button(
          w("Confirm sharing preview", "تأكيد المشاركة في النموذج"),
          "confirm-consent",
        ),
      );
      break;
    case "confirm-consent":
      state.consent = true;
      close();
      render();
      break;
    case "decline":
      dialog(
        w("Decline this request?", "رفض طلب المشاركة؟"),
        `<p>${w("This doctor will not gain access from this request.", "الطبيبة لن تحصل على صلاحية من هذا الطلب.")}</p>`,
        button(
          w("Confirm decline preview", "تأكيد الرفض في النموذج"),
          "confirm-decline",
          "danger",
        ),
      );
      break;
    case "confirm-decline":
      state.declined = true;
      close();
      render();
      toast(w("Preview: request declined.", "معاينة: تم رفض الطلب."));
      break;
    case "phone-setup":
      dialog(
        w("Phone permission handoff", "الانتقال لصلاحيات الهاتف"),
        `<p>${w("The native app requests notification and alarm access. The browser preview cannot check permissions or ring an alarm.", "التطبيق الفعلي يطلب صلاحيات الإشعارات والمنبّه. النموذج لا يفحص الصلاحيات ولا يشغّل منبّهًا.")}</p>`,
        "",
      );
      break;
    case "previous":
      capture();
      state.step = Math.max(0, state.step - 1);
      render();
      break;
    case "add-time":
      capture();
      {
        const time = timeValue();
        if (!time) {
          formError(
            w(
              "Use hours 1–12 and minutes 0–59.",
              "الساعة من ١ إلى ١٢ والدقيقة من ٠ إلى ٥٩.",
            ),
          );
          break;
        }
        if (!state.selectedTime.includes(time)) state.selectedTime.push(time);
        render();
      }
      break;
    case "add-another":
      if (state.draftDrugs.length >= 9) {
        formError(
          w(
            "This preview supports up to 10 medicines.",
            "المعاينة تدعم حتى ١٠ أدوية.",
          ),
        );
        break;
      }
      if (rememberDrug()) render();
      break;
  }
});
document.addEventListener("change", (event) => discovery.change(event.target));
window.addEventListener("hashchange", () => render(true));
render();
