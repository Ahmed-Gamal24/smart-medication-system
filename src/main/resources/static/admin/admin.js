import { AdminApi } from "./api.js";

const $ = (selector) => document.querySelector(selector);
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const number = (value) =>
  new Intl.NumberFormat("ar-EG").format(Number(value) || 0);
const date = (value, withTime = false) =>
  value
    ? new Intl.DateTimeFormat("ar-EG", {
        dateStyle: "medium",
        ...(withTime ? { timeStyle: "short" } : {}),
      }).format(new Date(value))
    : "—";
const roleLabels = {
  patient: "مريض",
  doctor: "طبيب",
  caregiver: "مرافق",
  doctor_pending: "طبيب بانتظار الاعتماد",
  admin: "مدير المنصة",
};
const statusLabels = {
  pending: "بانتظار المراجعة",
  approved: "معتمد",
  rejected: "مرفوض",
  active: "نشط",
  suspended: "معلّق",
};
const views = {
  overview: [
    "نظرة عامة",
    "صورة واضحة عن نمو دواك، والمهام التي تحتاج انتباهك اليوم.",
  ],
  applications: [
    "طلبات الأطباء",
    "راجع البيانات المهنية قبل منح صلاحية الطبيب. قبول الطلب لا يمنح الوصول لملفات المرضى دون موافقتهم.",
  ],
  accounts: [
    "الحسابات",
    "ابحث عن الحسابات، راجع حالتها، واتخذ إجراءً عند الحاجة.",
  ],
  devices: [
    "الأجهزة الذكية",
    "إدارة هوية علب الدواء، وحالة الاتصال، ومفاتيح الأجهزة.",
  ],
  activity: [
    "سجل الإجراءات",
    "من فعل ماذا ومتى؟ سجل للمراجعة يشمل قرارات الإدارة وإجراءات الأمان والمشاركة.",
  ],
  operations: [
    "حالة النظام",
    "حالة قاعدة البيانات وطوابير الإرسال والأجهزة، كما يراها السيرفر الآن.",
  ],
};
const paths = {
  overview:
    '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  doctors:
    '<path d="M6 3v5a6 6 0 0 0 12 0V3M4 3h4m8 0h4M12 14v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/>',
  users:
    '<circle cx="9" cy="8" r="4"/><path d="M2 21v-3a7 7 0 0 1 14 0v3m2-17a4 4 0 0 1 0 8m1 3a5 5 0 0 1 3 5"/>',
  device:
    '<rect x="4" y="3" width="16" height="18" rx="4"/><path d="M4 10h16M12 10v11m-4-5h1m6 0h1M9 6h6"/>',
  activity:
    '<path d="M8 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"/><rect x="8" y="2" width="8" height="5" rx="2"/><path d="m7 14 3 3 7-7"/>',
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  logout: '<path d="M9 4H4v16h5m6-12 4 4-4 4m-7-4h11"/>',
  refresh: '<path d="M20 7a9 9 0 1 0 1 9M20 2v6h-6"/>',
  arrow: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};
const icon = (name) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  (paths[name] || paths.activity) +
  "</svg>";
for (const node of document.querySelectorAll("[data-icon]"))
  node.innerHTML = icon(node.dataset.icon);
const badge = (status, label) =>
  '<span class="badge ' +
  escape(status) +
  '">' +
  escape(label || statusLabels[status] || status) +
  "</span>";
const person = (name, sub) =>
  '<div class="person"><span class="person-avatar" aria-hidden="true">' +
  escape((name || "؟").slice(0, 1)) +
  '</span><div><span class="name">' +
  escape(name || "حساب بدون اسم") +
  "</span>" +
  (sub ? '<span class="sub" dir="auto">' + escape(sub) + "</span>" : "") +
  "</div></div>";
const button = (action, id, label, kind = "secondary") =>
  '<button type="button" class="button ' +
  kind +
  '" data-action="' +
  action +
  '" data-id="' +
  escape(id) +
  '">' +
  label +
  "</button>";
const empty = (title, text) =>
  '<div class="empty">' +
  icon("check") +
  "<h3>" +
  title +
  "</h3><p>" +
  text +
  "</p></div>";
const panel = (title, subtitle, body, extra = "") =>
  '<section class="panel"><div class="panel-head"><div><h2>' +
  title +
  "</h2>" +
  (subtitle ? "<p>" + subtitle + "</p>" : "") +
  "</div>" +
  extra +
  "</div>" +
  body +
  "</section>";
const metric = (title, value, subtitle, glyph) =>
  '<div class="metric"><div class="metric-top"><span>' +
  title +
  '</span><span class="metric-icon">' +
  icon(glyph) +
  "</span></div><strong>" +
  (typeof value === "string" && !Number.isFinite(Number(value))
    ? escape(value)
    : number(value)) +
  "</strong><small>" +
  subtitle +
  "</small></div>";
const detail = (label, value, wide = false) =>
  "<div" +
  (wide ? ' class="wide"' : "") +
  "><dt>" +
  label +
  '</dt><dd dir="auto">' +
  escape(value || "—") +
  "</dd></div>";
const healthRow = (label, value, warning = false) =>
  '<div class="health-row"><span class="health-label"><span class="dot' +
  (warning ? " warning" : "") +
  '"></span>' +
  label +
  "</span><strong>" +
  value +
  "</strong></div>";
const state = {
  loggedIn: false,
  view: "overview",
  offset: 0,
  q: "",
  role: "all",
  accountState: "all",
  applicationStatus: "pending",
  items: [],
  total: 0,
  administrator: null,
  busy: false,
  generation: 0,
};
let toastTimer, dialogOpener;
const api = new AdminApi(() =>
  showLogin("انتهت الجلسة أو تغيّرت صلاحياتها. سجّل الدخول من جديد."),
);
const message = (error) =>
  ({
    400: "راجع البيانات المطلوبة وحاول مرة أخرى.",
    401: "تعذّر تسجيل الدخول. راجع البريد وكلمة المرور وصلاحية الحساب.",
    403: "لا يمكن تنفيذ هذا الإجراء بهذه الصلاحية.",
    404: "هذا السجل لم يعد متاحًا. حدّث القائمة.",
    409: "تغيّرت البيانات أو تعارض الإجراء مع الحالة الحالية. أغلق النافذة وحدّث القائمة قبل المحاولة.",
    429: "محاولات كثيرة. انتظر قليلًا قبل المحاولة مجددًا.",
  })[error.status] ||
  "تعذّر الاتصال بالسيرفر. تحقق من الاتصال ثم حدّث البيانات.";

function toast(text) {
  clearTimeout(toastTimer);
  $("#toast").textContent = text;
  $("#toast").hidden = false;
  toastTimer = setTimeout(() => {
    $("#toast").hidden = true;
  }, 6500);
}
function showLogin(error = "") {
  api.clear();
  state.loggedIn = false;
  state.generation++;
  state.items = [];
  state.administrator = null;
  state.busy = false;
  if ($("#action-dialog").open) $("#action-dialog").close();
  $("#dialog-content").replaceChildren();
  $("#view-content").replaceChildren();
  $("#workspace").hidden = true;
  $("#login-view").hidden = false;
  $("#administrator-name").textContent = "مدير المنصة";
  $("#pending-badge").hidden = true;
  $("#login-error").textContent = error;
  $("#login-error").hidden = !error;
  $("#login-form").elements.password.value = "";
  $("#login-form").elements.password.focus();
}
function closeDialog() {
  if (state.busy) return;
  $("#action-dialog").close();
  $("#dialog-content").replaceChildren();
  if (dialogOpener?.isConnected) dialogOpener.focus();
}
function dialog(title, subtitle, body, footer = "") {
  dialogOpener = document.activeElement;
  $("#dialog-content").innerHTML =
    '<div class="dialog-head"><div><h2 id="dialog-title">' +
    escape(title) +
    "</h2><p>" +
    escape(subtitle) +
    '</p></div><button class="icon-button" type="button" data-action="close-dialog" aria-label="إغلاق">' +
    icon("close") +
    "</button></div>" +
    body +
    footer;
  $("#action-dialog").showModal();
}
function pagination() {
  return (
    '<div class="pagination"><span>' +
    (state.total
      ? number(state.offset + 1) +
        "–" +
        number(Math.min(state.offset + 25, state.total)) +
        " من " +
        number(state.total)
      : "لا توجد نتائج") +
    '</span><div><button class="button secondary" type="button" data-action="previous"' +
    (state.offset === 0 ? " disabled" : "") +
    '>السابق</button><button class="button secondary" type="button" data-action="next"' +
    (state.offset + 25 >= state.total ? " disabled" : "") +
    ">التالي</button></div></div>"
  );
}
function searchForm(extra = "", placeholder = "الاسم أو البريد أو رقم الحساب") {
  return (
    '<form id="filter-form" class="toolbar"><label>بحث<input name="q" type="search" value="' +
    escape(state.q) +
    '" maxlength="120" placeholder="' +
    placeholder +
    '" /></label>' +
    extra +
    '<button class="button secondary" type="submit">عرض النتائج</button></form>'
  );
}
function select(name, label, options, selected) {
  return (
    "<label>" +
    label +
    '<select name="' +
    name +
    '">' +
    Object.entries(options)
      .map(
        ([value, text]) =>
          '<option value="' +
          value +
          '"' +
          (value === selected ? " selected" : "") +
          ">" +
          text +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
function table(headers, rows) {
  return (
    '<div class="table-wrap"><table><thead><tr>' +
    headers.map((h) => '<th scope="col">' + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows.join("") +
    "</tbody></table></div>"
  );
}
function chart(rows) {
  const max = Math.max(1, ...rows.map((r) => Number(r.registrations) || 0));
  return (
    '<div class="panel-body"><svg class="bar-plot" viewBox="0 0 420 180" role="img" aria-label="تسجيلات الحسابات يوميًا خلال آخر سبعة أيام">' +
    rows
      .map((r, i) => {
        const count = Number(r.registrations) || 0,
          height = Math.max(2, (count / max) * 115),
          x = i * 59 + 16;
        const label = new Intl.DateTimeFormat("ar-EG", {
          weekday: "short",
          timeZone: "UTC",
        }).format(new Date(r.day));
        return (
          "<g><title>" +
          escape(label + ": " + number(count)) +
          '</title><rect x="' +
          x +
          '" y="' +
          (145 - height) +
          '" width="27" height="' +
          height +
          '" rx="5"/><text x="' +
          (x + 14) +
          '" y="' +
          (136 - height) +
          '">' +
          number(count) +
          '</text><text class="bar-label" x="' +
          (x + 14) +
          '" y="169">' +
          escape(label) +
          "</text></g>"
        );
      })
      .join("") +
    '</svg><p class="chart-caption">عدد الحسابات الجديدة · الأيام بتوقيت UTC</p></div>'
  );
}
function updatePending(count) {
  $("#pending-badge").textContent = number(count);
  $("#pending-badge").hidden = !Number(count);
}
function operationsSummary(o) {
  return (
    healthRow("قاعدة البيانات", "متصلة") +
    healthRow(
      "مهام التذكير والإرسال",
      o.jobsEnabled ? "مفعّلة" : "متوقفة",
      !o.jobsEnabled,
    ) +
    healthRow(
      "خدمة Push",
      o.pushEnabled ? "مفعّلة" : "غير مفعّلة",
      !o.pushEnabled,
    ) +
    healthRow(
      "رسائل بريد فشلت",
      number(o.email.failed),
      Number(o.email.failed) > 0,
    ) +
    healthRow("أجهزة متصلة الآن", number(o.devices.online))
  );
}
function overview(data) {
  state.administrator = data.administrator;
  $("#administrator-name").textContent = data.administrator.fullName;
  updatePending(data.applications.pending);
  const a = data.accounts,
    pending = Number(data.applications.pending);
  return (
    '<div class="stack"><div class="welcome"><div><h2>' +
    (pending
      ? number(pending) + " طلب طبيب بانتظار مراجعتك"
      : "أنت متابع لكل طلبات الأطباء") +
    "</h2><p>" +
    (pending
      ? "ابدأ بمراجعة البيانات المهنية، ثم اتخذ قرار الاعتماد."
      : "ستظهر الطلبات الجديدة هنا بمجرد إرسالها من الأطباء.") +
    '</p></div><a class="button primary" href="#applications">مراجعة الطلبات ' +
    icon("arrow") +
    "</a></div>" +
    '<div class="metrics">' +
    metric("المرضى", a.patients, "إجمالي حسابات المرضى", "users") +
    metric("الأطباء المعتمدون", a.doctors, "حسابات بدور طبيب", "doctors") +
    metric("المرافقون", a.caregivers, "إجمالي حسابات المرافقين", "users") +
    metric("حسابات جديدة", a.new_this_week, "خلال آخر ٧ أيام", "activity") +
    "</div>" +
    '<div class="two-column">' +
    panel(
      "نمو المجتمع",
      "التسجيلات اليومية خلال آخر أسبوع",
      chart(data.registrations),
      badge("active", number(a.total) + " حساب إجمالًا"),
    ) +
    panel(
      "متابعة التشغيل",
      "آخر قراءة من قاعدة البيانات",
      '<div class="panel-body">' +
        operationsSummary(data.operations) +
        "</div>",
      '<a class="text-button" href="#operations">التفاصيل ←</a>',
    ) +
    "</div>" +
    '<div class="queue-grid">' +
    panel(
      "حسابات تحتاج انتباهًا",
      "",
      '<div class="panel-body">' +
        healthRow(
          "البريد غير المؤكد",
          number(a.unverified),
          Number(a.unverified) > 0,
        ) +
        healthRow(
          "الحسابات المعلّقة",
          number(a.suspended),
          Number(a.suspended) > 0,
        ) +
        healthRow("حسابات أطباء قبل الاعتماد", number(a.pending_doctors)) +
        "</div>",
      '<a class="text-button" href="#accounts">عرض الحسابات ←</a>',
    ) +
    panel(
      "صلاحيات واضحة",
      "",
      '<div class="panel-body"><p class="muted">اعتماد الطبيب خطوة مستقلة عن موافقة المريض على مشاركة سجله. تعليق الحساب يلغي جلساته، ولا يحذف سجله أو وصفاته.</p></div>',
    ) +
    "</div></div>"
  );
}
function applications(data) {
  state.items = data.items;
  state.total = data.total;
  if (state.applicationStatus === "pending" && !state.q)
    updatePending(data.total);
  const filters = searchForm(
    select(
      "status",
      "حالة الطلب",
      {
        pending: "بانتظار المراجعة",
        approved: "معتمد",
        rejected: "مرفوض",
        all: "كل الطلبات",
      },
      state.applicationStatus,
    ),
    "اسم الطبيب أو البريد أو الترخيص أو التخصص",
  );
  const rows = data.items.map(
    (a) =>
      "<tr><td>" +
      person(a.fullName, a.email) +
      "</td><td>" +
      escape(a.specialty) +
      '<span class="sub">' +
      escape(a.hospitalName || "لم يحدد جهة عمل") +
      '</span></td><td dir="auto">' +
      escape(a.licenseNumber) +
      "</td><td>" +
      date(a.submittedAt) +
      "</td><td>" +
      badge(a.status) +
      "</td><td>" +
      button(
        "application",
        a.id,
        a.status === "pending" ? "مراجعة الطلب" : "عرض القرار",
      ) +
      "</td></tr>",
  );
  return (
    '<section class="panel">' +
    filters +
    (rows.length
      ? table(
          [
            "الطبيب",
            "التخصص / جهة العمل",
            "رقم الترخيص",
            "تاريخ التقديم",
            "الحالة",
            "الإجراء",
          ],
          rows,
        )
      : empty(
          "لا توجد طلبات بهذه المواصفات",
          "جرّب تغيير البحث أو حالة الطلب.",
        )) +
    pagination() +
    "</section>"
  );
}
function accounts(data) {
  state.items = data.items;
  state.total = data.total;
  const filters = searchForm(
    select(
      "role",
      "نوع الحساب",
      { all: "كل الحسابات", ...roleLabels },
      state.role,
    ) +
      select(
        "state",
        "الحالة",
        {
          all: "كل الحالات",
          active: "نشط",
          suspended: "معلّق",
          unverified: "البريد غير مؤكد",
        },
        state.accountState,
      ),
  );
  const rows = data.items.map(
    (a) =>
      "<tr><td>" +
      person(a.fullName, a.email) +
      "</td><td>" +
      escape(roleLabels[a.role] || a.role) +
      "</td><td>" +
      badge(a.active ? "active" : "suspended") +
      "</td><td>" +
      badge(
        a.emailVerified ? "active" : "pending",
        a.emailVerified ? "مؤكد" : "غير مؤكد",
      ) +
      "</td><td>" +
      date(a.createdAt) +
      "</td><td>" +
      button("account", a.id, "إدارة الحساب") +
      "</td></tr>",
  );
  return (
    '<section class="panel">' +
    filters +
    (rows.length
      ? table(
          [
            "الحساب",
            "النوع",
            "حالة الحساب",
            "البريد الإلكتروني",
            "تاريخ الانضمام",
            "الإجراء",
          ],
          rows,
        )
      : empty("لم نجد حسابات مطابقة", "راجع الاسم أو البريد والفلاتر.")) +
    pagination() +
    "</section>"
  );
}
function devices(data) {
  state.items = data.items;
  state.total = data.total;
  const rows = data.items.map(
    (a) =>
      '<tr><td><span class="name" dir="ltr">' +
      escape(a.serial) +
      '</span><span class="sub">' +
      escape(a.firmwareVersion || "إصدار الجهاز غير متاح") +
      "</span></td><td>" +
      badge(a.active ? "active" : "suspended", a.active ? "مفعّل" : "معطّل") +
      "</td><td>" +
      (a.paired ? "مرتبط بحساب" : "لم يُربط") +
      "</td><td>" +
      number(a.slotCount) +
      "</td><td>" +
      date(a.lastSeenAt, true) +
      "</td><td>" +
      button("device", a.id, "إدارة الجهاز") +
      "</td></tr>",
  );
  return (
    '<div class="stack"><div class="notice">حالة الاتصال في صفحة النظام تعني وصول اتصال من الجهاز خلال آخر ٩٠ ثانية. لا تدل على تناول المريض للدواء.</div>' +
    panel(
      "الأجهزة المُجهّزة",
      "تسجيل الأجهزة ومراجعة هويتها",
      searchForm("", "الرقم التسلسلي للجهاز") +
        (rows.length
          ? table(
              ["الجهاز", "الهوية", "الربط", "الأقسام", "آخر اتصال", "الإجراء"],
              rows,
            )
          : empty(
              "لا توجد أجهزة مطابقة",
              "أضف جهازًا مُجهّزًا عند توفر العلبة الفعلية.",
            )) +
        pagination(),
      button("provision", "", "إضافة جهاز", "primary"),
    ) +
    "</div>"
  );
}
const eventLabels = {
  DOCTOR_APPLICATION_SUBMITTED: "تقديم طلب طبيب",
  DOCTOR_APPLICATION_APPROVED: "اعتماد طبيب",
  DOCTOR_APPLICATION_REJECTED: "رفض طلب طبيب",
  DOCTOR_APPROVAL_REVOKED: "سحب اعتماد طبيب",
  ACCOUNT_SUSPENDED: "تعليق حساب",
  ACCOUNT_REACTIVATED: "إعادة تفعيل حساب",
  ACCOUNT_SESSIONS_REVOKED: "إنهاء جلسات حساب",
  ADMINISTRATOR_BOOTSTRAPPED: "تجهيز حساب المدير",
  ADMINISTRATOR_SIGNED_IN: "دخول المدير",
  HARDWARE_PROVISIONED: "إضافة جهاز",
  HARDWARE_CREDENTIAL_ROTATED: "تجديد مفتاح جهاز",
  HARDWARE_CREDENTIAL_REVOKED: "تعطيل جهاز",
  HARDWARE_MANIFEST_SET: "تعديل أقسام الجهاز",
};
function activity(data) {
  state.items = data.items;
  state.total = data.total;
  const rows = data.items.map(
    (a) =>
      '<tr><td><span class="name">' +
      escape(eventLabels[a.eventType] || "إجراء بالنظام") +
      '</span><span class="sub" dir="ltr">' +
      escape(a.eventType) +
      "</span></td><td>" +
      escape(a.actorName || (a.actorId ? "حساب غير متاح" : "النظام")) +
      "</td><td>" +
      escape(a.targetName || (a.targetId ? "حساب غير متاح" : "—")) +
      "</td><td>" +
      date(a.occurredAt, true) +
      "</td><td>" +
      button("event", a.id, "التفاصيل") +
      "</td></tr>",
  );
  return (
    '<section class="panel">' +
    searchForm("", "نوع الإجراء أو اسم الحساب أو رقمه") +
    (rows.length
      ? table(
          ["الإجراء", "المنفّذ", "الحساب المعني", "التاريخ والوقت", "التفاصيل"],
          rows,
        )
      : empty("لا توجد إجراءات مطابقة", "جرّب كلمات بحث أخرى.")) +
    pagination() +
    "</section>"
  );
}
function operations(o) {
  return (
    '<div class="stack"><div class="metrics">' +
    metric(
      "قاعدة البيانات",
      "متصلة",
      "الاتصال نجح عند قراءة هذه الصفحة",
      "pulse",
    ) +
    metric(
      "بريد قيد الإرسال",
      o.email.queued,
      "رسائل تنتظر أو يجري إرسالها",
      "activity",
    ) +
    metric(
      "Push قيد المعالجة",
      o.push.queued,
      "يشمل انتظار تأكيد مزوّد الخدمة",
      "pulse",
    ) +
    metric(
      "أجهزة متصلة",
      o.devices.online,
      "آخر اتصال خلال ٩٠ ثانية",
      "device",
    ) +
    "</div>" +
    '<div class="queue-grid">' +
    panel(
      "البريد الإلكتروني",
      "قراءة للطابور، وليست تأكيدًا لوصول الرسالة لصندوق المستخدم",
      '<div class="panel-body">' +
        healthRow("قيد الإرسال", number(o.email.queued)) +
        healthRow("أرسله السيرفر خلال ٢٤ ساعة", number(o.email.sent_24h)) +
        healthRow(
          "فشل الإرسال",
          number(o.email.failed),
          Number(o.email.failed) > 0,
        ) +
        healthRow(
          "أقدم رسالة منتظرة",
          date(o.email.oldest_queued_at, true),
          !!o.email.oldest_queued_at,
        ) +
        "</div>",
    ) +
    panel(
      "الإشعارات والأجهزة",
      "",
      '<div class="panel-body">' +
        healthRow(
          "خدمة Push",
          o.pushEnabled ? "مفعّلة" : "غير مفعّلة",
          !o.pushEnabled,
        ) +
        healthRow("Push أُرسل", number(o.push.sent)) +
        healthRow(
          "Push فشل",
          number(o.push.failed),
          Number(o.push.failed) > 0,
        ) +
        healthRow(
          "الأجهزة المفعّلة / الإجمالي",
          number(o.devices.active) + " / " + number(o.devices.total),
        ) +
        healthRow(
          "المهام المجدولة",
          o.jobsEnabled ? "مفعّلة" : "متوقفة",
          !o.jobsEnabled,
        ) +
        "</div>",
    ) +
    "</div>" +
    '<div class="notice warning">هذه مؤشرات تشغيل من قاعدة البيانات وقت التحديث، وليست فحصًا مباشرًا لمزوّد البريد أو Push. التذكيرات المحلية على الهاتف تعمل بمسار منفصل. عند ارتفاع الفشل، راجع إعدادات السيرفر والمزوّد وسجلات التشغيل؛ لا تُعاد الرسائل الحساسة القديمة تلقائيًا من الداشبورد.</div></div>'
  );
}

async function loadView() {
  if (!state.loggedIn) return;
  const generation = ++state.generation,
    view = state.view;
  $("#page-title").textContent = views[view][0];
  $("#page-description").textContent = views[view][1];
  document.title = views[view][0] + " · دواك";
  for (const link of $("#navigation").querySelectorAll("a"))
    link.setAttribute(
      "aria-current",
      link.dataset.view === view ? "page" : "false",
    );
  $("#page-error").hidden = true;
  $("#view-content").setAttribute("aria-busy", "true");
  $("#view-content").innerHTML =
    '<div class="loading" role="status">جارٍ تحميل البيانات…</div>';
  const params = new URLSearchParams({
    q: state.q,
    limit: "25",
    offset: String(state.offset),
  });
  let endpoint = view;
  if (view === "applications") params.set("status", state.applicationStatus);
  if (view === "accounts") {
    params.set("role", state.role);
    params.set("state", state.accountState);
  }
  try {
    const data = await api.request(
      "/api/admin/platform/" +
        endpoint +
        (["overview", "operations"].includes(view) ? "" : "?" + params),
    );
    if (!state.loggedIn || generation !== state.generation) return;
    $("#view-content").innerHTML = {
      overview,
      applications,
      accounts,
      devices,
      activity,
      operations,
    }[view](data);
    $("#update-time").textContent =
      "آخر تحديث " +
      new Intl.DateTimeFormat("ar-EG", { timeStyle: "short" }).format(
        new Date(),
      );
  } catch (error) {
    if (!state.loggedIn || generation !== state.generation) return;
    $("#view-content").replaceChildren();
    $("#page-error").textContent = message(error);
    $("#page-error").hidden = false;
  } finally {
    if (generation === state.generation)
      $("#view-content").setAttribute("aria-busy", "false");
  }
}
function navigate() {
  if (!state.loggedIn || state.busy) return;
  const view = location.hash.slice(1) || "overview";
  state.view = Object.hasOwn(views, view) ? view : "overview";
  state.offset = 0;
  state.q = "";
  state.role = "all";
  state.accountState = "all";
  state.applicationStatus = "pending";
  state.items = [];
  if ($("#action-dialog").open) closeDialog();
  loadView();
}
function reasonForm({
  title,
  subtitle,
  info,
  body,
  action,
  label,
  kind = "primary",
  acknowledgement = "",
}) {
  dialog(
    title,
    subtitle,
    '<form id="mutation-form"><div class="dialog-body">' +
      (info ? '<div class="notice warning">' + info + "</div>" : "") +
      (body || "") +
      '<div class="reason"><label>سبب الإجراء<textarea name="reason" required maxlength="1000" placeholder="اكتب سببًا واضحًا يُحفظ في سجل الإجراءات"></textarea></label>' +
      (acknowledgement
        ? '<label class="check-label"><input type="checkbox" name="acknowledged" required />' +
          acknowledgement +
          "</label>"
        : "") +
      '</div><p id="dialog-error" class="error" role="alert" hidden></p></div><div class="dialog-footer"><button type="button" class="button secondary" data-action="close-dialog">إلغاء</button><button type="submit" class="button ' +
      kind +
      '">' +
      label +
      "</button></div></form>",
  );
  $("#mutation-form").dataset.operation = action;
}
function applicationDialog(a) {
  const body =
    '<dl class="details-grid">' +
    detail("اسم الطبيب", a.fullName) +
    detail("البريد الإلكتروني", a.email) +
    detail("رقم الترخيص", a.licenseNumber) +
    detail("التخصص", a.specialty) +
    detail("جهة العمل", a.hospitalName) +
    detail("تاريخ التقديم", date(a.submittedAt, true)) +
    detail("نبذة مهنية", a.bio, true) +
    "</dl>";
  if (a.status !== "pending") {
    dialog(
      "طلب الطبيب",
      a.fullName,
      '<div class="dialog-body">' +
        badge(a.status) +
        body +
        '<h3 class="section-title">القرار السابق</h3><dl class="details-grid">' +
        detail("تاريخ القرار", date(a.reviewedAt, true)) +
        detail("سبب القرار", a.reviewReason, true) +
        "</dl></div>",
      '<div class="dialog-footer">' +
        button("close-dialog", "", "إغلاق") +
        "</div>",
    );
    return;
  }
  dialog(
    "مراجعة طلب الطبيب",
    "تحقق من الترخيص والبيانات خارج المنصة قبل الاعتماد.",
    '<form id="mutation-form" data-operation="review"><div class="dialog-body">' +
      badge(a.status) +
      body +
      '<div class="reason"><label>القرار<select name="decision"><option value="approved">اعتماد الطبيب</option><option value="rejected">رفض الطلب</option></select></label><label>سبب القرار<textarea name="reason" required maxlength="1000" placeholder="اذكر نتيجة التحقق أو المطلوب تصحيحه"></textarea></label><label class="check-label"><input type="checkbox" name="acknowledged" required />راجعت البيانات. عند الاعتماد، أؤكد التحقق المستقل من الهوية والترخيص.</label></div><p id="dialog-error" class="error" role="alert" hidden></p></div><div class="dialog-footer"><span class="muted">سيحتاج الطبيب لتسجيل الدخول مجددًا.</span><button type="button" class="button secondary" data-action="close-dialog">إلغاء</button><button type="submit" class="button primary">حفظ القرار</button></div></form>',
  );
  $("#mutation-form").dataset.id = a.id;
  $("#mutation-form").dataset.revision = a.revision;
}
function accountDialog(a) {
  dialog(
    "إدارة الحساب",
    a.fullName,
    '<div class="dialog-body">' +
      badge(a.active ? "active" : "suspended") +
      '<dl class="details-grid">' +
      detail("الاسم", a.fullName) +
      detail("البريد", a.email) +
      detail("نوع الحساب", roleLabels[a.role]) +
      detail("تأكيد البريد", a.emailVerified ? "مؤكد" : "غير مؤكد") +
      detail("تاريخ الانضمام", date(a.createdAt, true)) +
      detail("رقم الحساب", a.id) +
      "</dl>" +
      (a.role === "admin"
        ? '<p class="notice">حسابات المديرين محمية من التعليق وتعديل الصلاحية داخل الداشبورد.</p>'
        : '<h3 class="section-title">إجراءات الحساب</h3><div class="action-row">' +
          button(
            "account-status",
            a.id,
            a.active ? "تعليق الحساب" : "إعادة التفعيل",
            a.active ? "danger" : "primary",
          ) +
          button("account-sessions", a.id, "إنهاء كل الجلسات") +
          (a.role === "doctor"
            ? button("doctor-revoke", a.id, "سحب اعتماد الطبيب", "danger")
            : "") +
          '</div><p class="section-title">لا يغيّر المدير كلمة مرور المستخدم أو يؤكد بريده نيابةً عنه.</p>') +
      "</div>",
    '<div class="dialog-footer">' +
      button("close-dialog", "", "إغلاق") +
      "</div>",
  );
}
function accountAction(a, action) {
  closeDialog();
  const status = action === "account-status",
    revoke = action === "doctor-revoke";
  reasonForm({
    title: revoke
      ? "سحب اعتماد الطبيب"
      : status
        ? a.active
          ? "تعليق الحساب"
          : "إعادة تفعيل الحساب"
        : "إنهاء جلسات الحساب",
    subtitle: a.fullName,
    info: revoke
      ? "سيعود الحساب لانتظار الاعتماد، وتُلغى جلساته وروابطه المقبولة مع المرضى. الروشتات السابقة تظل محفوظة."
      : status
        ? a.active
          ? "سيتوقف تسجيل الدخول وتُلغى الجلسات الحالية. تبقى السجلات محفوظة. التذكيرات المحلية الموجودة على الهاتف قد تظل تعمل حتى مزامنة التطبيق."
          : "سيُسمح بتسجيل الدخول مجددًا. الجلسات الملغاة سابقًا لا تعود للعمل."
        : "سيُطلب من المستخدم تسجيل الدخول مجددًا على كل أجهزته. لا تُحذف بياناته.",
    action,
    label: "تأكيد الإجراء",
    kind: status && !a.active ? "primary" : "danger",
    acknowledgement: "فهمت تأثير الإجراء وأرغب في تنفيذه.",
  });
  Object.assign($("#mutation-form").dataset, {
    id: a.id,
    version: a.securityVersion,
    active: String(!a.active),
  });
}
function deviceDialog(a) {
  dialog(
    "إدارة الجهاز",
    a.serial,
    '<div class="dialog-body">' +
      badge(a.active ? "active" : "suspended", a.active ? "مفعّل" : "معطّل") +
      '<dl class="details-grid">' +
      detail("الرقم التسلسلي", a.serial) +
      detail("الأقسام الفعلية", number(a.slotCount)) +
      detail("آخر اتصال", date(a.lastSeenAt, true)) +
      detail("حالة الربط", a.paired ? "مرتبط بحساب" : "لم يُربط") +
      '</dl><h3 class="section-title">أمان الجهاز</h3><div class="action-row">' +
      button(
        "device-rotate",
        a.id,
        a.active ? "تجديد مفتاح الجهاز" : "إعادة التفعيل بمفتاح جديد",
      ) +
      (a.active
        ? button("device-revoke", a.id, "تعطيل الجهاز", "danger")
        : "") +
      "</div></div>",
    '<div class="dialog-footer">' +
      button("close-dialog", "", "إغلاق") +
      "</div>",
  );
}
function provisionDialog() {
  dialog(
    "إضافة جهاز ذكي",
    "سجّل العلبة الفعلية قبل ربطها بحساب المريض.",
    '<form id="mutation-form" data-operation="provision"><div class="dialog-body"><label>الرقم التسلسلي<input name="serial" dir="ltr" required minlength="3" maxlength="96" placeholder="DW-BOX-0001" /></label><label class="section-title">عدد الأقسام الفعلية<input name="slotCount" type="number" min="1" max="64" value="7" required /></label><p class="notice">مفتاح الجهاز يظهر مرة واحدة بعد الإضافة. انقله إلى إعدادات الجهاز واحتفظ به في مكان آمن.</p><p id="dialog-error" class="error" role="alert" hidden></p></div><div class="dialog-footer">' +
      button("close-dialog", "", "إلغاء") +
      '<button class="button primary" type="submit">إضافة الجهاز</button></div></form>',
  );
}
function credentialDialog(value) {
  dialog(
    "مفتاح الجهاز الجديد",
    value.serial,
    '<div class="dialog-body"><div class="notice warning">انسخ المفتاح الآن وانقله إلى الجهاز بطريقة آمنة. لن يمكن استرجاعه بعد إغلاق هذه النافذة. إذا فُقد، جدّد المفتاح.</div><h3 class="section-title">مفتاح المصادقة</h3><pre id="device-credential" class="credential"></pre><label class="check-label"><input id="credential-saved" type="checkbox" />حفظت المفتاح أو فهمت أن استرجاعه يتطلب إنشاء مفتاح جديد.</label></div>',
    '<div class="dialog-footer">' +
      button("copy-credential", "", "نسخ المفتاح", "primary") +
      '<button class="button secondary" id="credential-close" data-action="close-dialog" type="button" disabled>إغلاق</button></div>',
  );
  $("#device-credential").textContent = value.deviceToken;
}

async function mutate(form) {
  if (state.busy || !form.reportValidity()) return;
  const operation = form.dataset.operation,
    data = new FormData(form),
    reason = String(data.get("reason") || "").trim();
  if (operation !== "provision" && !reason) {
    form.elements.reason.setCustomValidity("اكتب سببًا واضحًا.");
    form.elements.reason.reportValidity();
    return;
  }
  const id = form.dataset.id;
  let path, body;
  if (operation === "review") {
    path = "/api/admin/doctor-applications/" + id + "/review";
    body = {
      decision: data.get("decision"),
      reason,
      revision: Number(form.dataset.revision),
    };
  } else if (operation === "account-status") {
    path = "/api/admin/platform/accounts/" + id + "/status";
    body = {
      active: form.dataset.active === "true",
      securityVersion: Number(form.dataset.version),
      reason,
    };
  } else if (operation === "account-sessions") {
    path = "/api/admin/platform/accounts/" + id + "/revoke-sessions";
    body = { securityVersion: Number(form.dataset.version), reason };
  } else if (operation === "doctor-revoke") {
    path = "/api/admin/doctors/" + id + "/revoke";
    body = { reason };
  } else if (operation === "provision") {
    path = "/api/admin/hardware-assets";
    body = {
      serial: String(data.get("serial")).trim(),
      slotCount: Number(data.get("slotCount")),
    };
  } else if (["device-rotate", "device-revoke"].includes(operation)) {
    path =
      "/api/admin/hardware-assets/" +
      id +
      "/" +
      (operation === "device-rotate" ? "rotate" : "revoke");
    body = { reason };
  } else return;
  state.busy = true;
  $("#dialog-error").hidden = true;
  for (const button of $("#action-dialog").querySelectorAll("button"))
    button.disabled = true;
  try {
    const result = await api.request(path, { method: "POST", body });
    state.busy = false;
    closeDialog();
    if (operation === "provision" || operation === "device-rotate")
      credentialDialog(result);
    toast("تم تنفيذ الإجراء وتسجيله بنجاح.");
    await loadView();
  } catch (error) {
    state.busy = false;
    if (state.loggedIn && $("#dialog-error")) {
      $("#dialog-error").textContent =
        message(error) +
        (!error.status
          ? " قد يكون السيرفر نفّذ الإجراء؛ حدّث البيانات قبل تكراره."
          : "");
      $("#dialog-error").hidden = false;
      for (const button of $("#action-dialog").querySelectorAll("button"))
        button.disabled = false;
      if (error.status === 409 || !error.status)
        form.querySelector('button[type="submit"]').disabled = true;
    }
  }
}

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget,
    submit = form.querySelector("button");
  if (submit.disabled) return;
  submit.disabled = true;
  $("#login-error").hidden = true;
  try {
    await api.login(
      form.elements.email.value.trim(),
      form.elements.password.value,
    );
    form.elements.password.value = "";
    state.loggedIn = true;
    $("#login-view").hidden = true;
    $("#workspace").hidden = false;
    // Resolve the administrator name and pending count even when opening a deep link.
    const initial = await api.request("/api/admin/platform/overview");
    if (!state.loggedIn) return;
    state.administrator = initial.administrator;
    $("#administrator-name").textContent = initial.administrator.fullName;
    updatePending(initial.applications.pending);
    navigate();
    $("#content").focus();
  } catch (error) {
    showLogin(message(error));
  } finally {
    submit.disabled = false;
  }
});
$("#logout").addEventListener("click", async () => {
  if (state.busy) return;
  $("#logout").disabled = true;
  try {
    await api.logout();
    showLogin();
  } catch {
    showLogin(
      "تم مسح الجلسة من هذه الصفحة. تعذّر تأكيد إلغائها على السيرفر؛ عند الاتصال يمكنك إنهاء الجلسات من حسابك.",
    );
  } finally {
    $("#logout").disabled = false;
  }
});
$("#refresh").addEventListener("click", () => {
  if (!state.busy) {
    state.items = [];
    loadView();
  }
});
window.addEventListener("hashchange", navigate);
window.addEventListener("pagehide", () => {
  api.clear();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) showLogin();
});
$("#action-dialog").addEventListener("cancel", (event) => {
  if (state.busy || ($("#credential-saved") && !$("#credential-saved").checked))
    event.preventDefault();
  else {
    event.preventDefault();
    closeDialog();
  }
});
document.addEventListener("input", (event) => {
  if (event.target.name === "reason") event.target.setCustomValidity("");
});
document.addEventListener("change", (event) => {
  if (event.target.id === "credential-saved")
    $("#credential-close").disabled = !event.target.checked;
});
document.addEventListener("submit", (event) => {
  if (event.target.id === "filter-form") {
    event.preventDefault();
    if (state.busy) return;
    const data = new FormData(event.target);
    state.q = String(data.get("q") || "").trim();
    state.offset = 0;
    if (data.has("role")) state.role = data.get("role");
    if (data.has("state")) state.accountState = data.get("state");
    if (data.has("status")) state.applicationStatus = data.get("status");
    loadView();
  } else if (event.target.id === "mutation-form") {
    event.preventDefault();
    mutate(event.target);
  }
});
document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target || target.disabled || state.busy) return;
  const { action, id } = target.dataset,
    item = state.items.find((x) => x.id === id);
  if (action === "close-dialog") {
    if ($("#credential-saved") && !$("#credential-saved").checked) return;
    closeDialog();
  } else if (action === "previous" || action === "next") {
    state.offset = Math.max(0, state.offset + (action === "next" ? 25 : -25));
    loadView();
  } else if (action === "application" && item) applicationDialog(item);
  else if (action === "account" && item) accountDialog(item);
  else if (
    ["account-status", "account-sessions", "doctor-revoke"].includes(action) &&
    item
  )
    accountAction(item, action);
  else if (action === "device" && item) deviceDialog(item);
  else if (action === "provision") provisionDialog();
  else if (["device-rotate", "device-revoke"].includes(action) && item) {
    closeDialog();
    reasonForm({
      title: action === "device-rotate" ? "تجديد مفتاح الجهاز" : "تعطيل الجهاز",
      subtitle: item.serial,
      info:
        action === "device-rotate"
          ? "يتوقف المفتاح السابق فورًا ويظهر المفتاح الجديد مرة واحدة. يلزم تحديث إعدادات الجهاز. هذا الإجراء يعيد تفعيل الهوية المعطّلة."
          : "سيتوقف الجهاز عن المصادقة والمزامنة. لا يحذف ذلك بيانات المريض.",
      action,
      label: "تأكيد الإجراء",
      kind: "danger",
      acknowledgement: "فهمت تأثير الإجراء على الجهاز.",
    });
    $("#mutation-form").dataset.id = id;
  } else if (action === "event" && item) {
    dialog(
      eventLabels[item.eventType] || "تفاصيل الإجراء",
      date(item.occurredAt, true),
      '<div class="dialog-body"><dl class="details-grid">' +
        detail("المنفّذ", item.actorName || "النظام") +
        detail("الحساب المعني", item.targetName) +
        detail("نوع الإجراء", item.eventType, true) +
        detail("رقم المنفّذ", item.actorId) +
        detail("رقم الحساب المعني", item.targetId) +
        '</dl><h3 class="section-title">البيانات المسجلة</h3><pre id="event-details" class="audit-detail" dir="auto"></pre></div>',
      '<div class="dialog-footer">' +
        button("close-dialog", "", "إغلاق") +
        "</div>",
    );
    $("#event-details").textContent = JSON.stringify(item.details, null, 2);
  } else if (action === "copy-credential") {
    if (!navigator.clipboard) {
      toast("حدد المفتاح وانسخه يدويًا.");
      return;
    }
    navigator.clipboard.writeText($("#device-credential").textContent).then(
      () => toast("تم نسخ المفتاح. احفظه في مكان آمن."),
      () => toast("حدد المفتاح وانسخه يدويًا."),
    );
  }
});
