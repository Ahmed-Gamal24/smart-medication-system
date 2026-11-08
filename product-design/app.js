/* Independent mobile design prototype. Fictional data, no API or external requests. */
import {
  reportPeriods,
  reportCourses,
  reportOccurrences,
  occurrencesInPeriod,
  summarize,
} from "./report-data.mjs";
(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const role = ["patient", "doctor", "caregiver"].includes(params.get("role"))
    ? params.get("role")
    : "patient";
  const lang = params.get("lang") === "en" ? "en" : "ar",
    ar = lang === "ar";
  if (params.get("embed") === "1") document.body.classList.add("embedded");
  const t = (en, arabic) => (ar ? arabic : en);
  const esc = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const latin = (value) => '<bdi dir="ltr">' + esc(value) + "</bdi>";
  const key = "smart-medication-original-mobile-v1:" + role;
  let state;
  try {
    state = JSON.parse(sessionStorage.getItem(key) || "{}");
  } catch {
    state = {};
  }
  if (!state || typeof state !== "object" || Array.isArray(state)) state = {};
  const persist = () => {
    try {
      sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* Browsing remains usable. */
    }
  };
  const paths = {
    today:
      '<rect x="4" y="5" width="16" height="16" rx="4"/><path d="M8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5"/>',
    pill: '<path d="m8 4-5 5a6 6 0 0 0 8 8l5-5a6 6 0 0 0-8-8Z"/><path d="m7 5 8 8"/>',
    more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-8 15-8 16 0"/>',
    people:
      '<circle cx="9" cy="8" r="3"/><path d="M2 21v-2c0-7 14-7 14 0v2M16 5a3 3 0 0 1 0 6m3 3c3 0 3 5 3 7"/>',
    file: '<path d="M6 3h8l4 4v14H6V3m8 0v5h4M9 12h6m-6 4h6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bell: '<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zm4 5h4"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    back: ar
      ? '<path d="m9 5 7 7-7 7M16 12H3"/>'
      : '<path d="m15 5-7 7 7 7M8 12h13"/>',
    next: ar ? '<path d="m15 5-7 7 7 7"/>' : '<path d="m9 5 7 7-7 7"/>',
    shield:
      '<path d="m12 3 8 3v6c0 5-8 9-8 9S4 17 4 12V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
    settings:
      '<path d="M3 7h18M3 17h18"/><circle cx="8" cy="7" r="3"/><circle cx="16" cy="17" r="3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 1-1 1-1 3m0 3v.1"/>',
    box: '<path d="m12 3 9 5v10l-9 4-9-4V8l9-5m-9 5 9 5 9-5M12 13v9M7 5l9 5"/>',
    wifi: '<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 4v.1"/>',
  };
  const icon = (name, cls = "") =>
    '<svg class="' +
    cls +
    '" viewBox="0 0 24 24" aria-hidden="true">' +
    (paths[name] || paths.file) +
    "</svg>";
  const link = (route, label, cls = "text-action", extra = "") =>
    '<a href="#' +
    route +
    '" class="' +
    cls +
    '" ' +
    extra +
    ">" +
    label +
    "</a>";
  const button = (act, label, cls = "primary", extra = "") =>
    '<button type="button" class="' +
    cls +
    '" data-act="' +
    act +
    '" ' +
    extra +
    ">" +
    label +
    "</button>";
  const badge = (label, cls = "") =>
    '<span class="badge ' + cls + '">' + label + "</span>";
  const card = (body, cls = "") =>
    '<section class="card ' + cls + '">' + body + "</section>";
  const note = (body, cls = "") =>
    '<p class="notice ' +
    cls +
    '">' +
    icon("info") +
    "<span>" +
    body +
    "</span></p>";
  const opt = (label, body) =>
    '<details class="optional"><summary>' +
    label +
    '</summary><div class="optional-body">' +
    body +
    "</div></details>";
  const step = (n, total) =>
    '<div class="step-label"><span class="step-dots" aria-hidden="true">' +
    Array.from(
      { length: total },
      (_, i) => '<span class="' + (i < n ? "active" : "") + '"></span>',
    ).join("") +
    "</span>" +
    t("Step " + n + " of " + total, "الخطوة " + n + " من " + total) +
    "</div>";
  const form = (action, body) =>
    '<form id="active-form" data-form="' +
    action +
    '" novalidate><div class="error-box" role="alert" tabindex="-1" hidden></div>' +
    body +
    "</form>";
  const submit = (label) =>
    '<button class="primary" type="submit" form="active-form">' +
    label +
    "</button>";
  const field = (
    name,
    label,
    value = "",
    type = "text",
    required = false,
    extra = "",
  ) =>
    '<div class="field"><label for="' +
    name +
    '">' +
    label +
    "</label>" +
    (type === "textarea"
      ? '<textarea id="' +
        name +
        '" name="' +
        name +
        '" maxlength="4000" ' +
        extra +
        ">" +
        esc(value) +
        "</textarea>"
      : '<input id="' +
        name +
        '" name="' +
        name +
        '" type="' +
        type +
        '" value="' +
        esc(value) +
        '" ' +
        (required ? "required " : "") +
        (type === "search"
          ? 'placeholder="' +
            esc(
              name === "recordSearch"
                ? t("Search the record", "ابحث في السجل")
                : label,
            ) +
            '" '
          : "") +
        (type === "text" ? 'maxlength="255" ' : "") +
        extra +
        ">") +
    "</div>";
  const select = (name, label, options, value) =>
    '<div class="field"><label for="' +
    name +
    '">' +
    label +
    '</label><select id="' +
    name +
    '" name="' +
    name +
    '">' +
    options
      .map(
        ([v, l]) =>
          '<option value="' +
          v +
          '" ' +
          (v === value ? "selected" : "") +
          ">" +
          l +
          "</option>",
      )
      .join("") +
    "</select></div>";
  const facts = (items) =>
    '<dl class="facts">' +
    items
      .map(
        ([label, value]) =>
          "<div><dt>" + label + "</dt><dd>" + value + "</dd></div>",
      )
      .join("") +
    "</dl>";
  const row = (route, label, detail, glyph = "file", extra = "") =>
    link(
      route,
      '<span class="list-symbol">' +
        icon(glyph) +
        '</span><span class="list-copy"><strong>' +
        label +
        "</strong>" +
        (detail ? "<small>" + detail + "</small>" : "") +
        "</span>" +
        icon("next", "chevron"),
      "list-row",
      extra,
    );
  const result = (title, body, glyph = "check") =>
    '<div class="result"><span class="result-icon">' +
    icon(glyph) +
    "</span><h2>" +
    title +
    "</h2><p>" +
    body +
    "</p></div>";
  const patient = t("Layla Hassan", "ليلى حسن"),
    doctor = t("Dr. Omar Nabil", "د. عمر نبيل"),
    previousDoctor = t("Dr. Hala Adel", "د. هالة عادل");
  const connectionName = () =>
    state.connection === "hala"
      ? previousDoctor
      : state.connection === "maha"
        ? t("Dr. Maha Samir", "د. مها سمير")
        : doctor;
  const sharingRevoked = () => !!state.revoked?.[state.connection || "omar"];
  const instructions = t(
    "With water. Follow your prescribing doctor’s instructions.",
    "مع الماء. اتبع تعليمات الطبيب.",
  );
  const makeDrug = () => ({
    name: "",
    dose: "",
    instructions: "",
    duration: "",
    frequency: "daily",
    days: [],
    times: ["08:00"],
  });
  const personal = () =>
    state.personal || {
      name: "Sample Cream",
      dose: t("Existing instructed amount", "الكمية المكتوبة لك"),
      instructions: t(
        "Example instructions copied from an existing label.",
        "مثال لتعليمات من ملصق دواء موجود.",
      ),
      source: "paper",
      claimedDoctor: "",
      start: "2026-10-19",
      end: "",
      frequency: "daily",
      time: "08:00",
      days: [],
    };
  const fixtureRxs = [
    {
      id: "RX-1036",
      author: doctor,
      owner: true,
      date: "2026-10-18",
      start: "2026-10-19",
      end: "2026-10-25",
      diagnosis: t("Fictional follow-up", "متابعة تجريبية"),
      name: "Samplecillin",
      dose: "500 mg",
      instructions,
      times: ["08:00", "20:00"],
      frequency: "daily",
      days: [],
      status: "active",
    },
    {
      id: "RX-1019",
      author: previousDoctor,
      owner: false,
      date: "2026-10-16",
      start: "2026-10-16",
      end: "2026-10-29",
      diagnosis: t("Fictional medication review", "مراجعة دوائية تجريبية"),
      name: "Sample Vitamin",
      dose: t("1 tablet", "قرص واحد"),
      instructions: t(
        "Fictional directions entered by the prescribing doctor.",
        "تعليمات تجريبية أدخلتها الطبيبة.",
      ),
      times: ["14:00"],
      frequency: "days",
      days: ["1", "3", "5"],
      status: "active",
    },
    {
      id: "RX-1024",
      author: doctor,
      owner: true,
      date: "2026-10-12",
      start: "2026-10-13",
      end: "2026-10-18",
      diagnosis: t("Fictional previous course", "دورة علاجية سابقة تجريبية"),
      name: "Samplecillin",
      dose: "500 mg",
      instructions,
      times: ["08:00", "20:00"],
      frequency: "daily",
      days: [],
      status: "archived",
    },
    {
      id: "RX-0742",
      author: previousDoctor,
      owner: false,
      date: "2025-11-05",
      start: "2025-11-05",
      end: "2025-11-18",
      diagnosis: t("Fictional prior course", "دورة علاجية سابقة تجريبية"),
      name: "Example Prior Medicine",
      dose: "500 mg",
      instructions: t(
        "Historical fictional instructions.",
        "تعليمات تاريخية تجريبية.",
      ),
      times: ["09:00"],
      frequency: "daily",
      days: [],
      status: "archived",
    },
  ];
  const rxs = () => [...(state.created || []), ...fixtureRxs];
  const activeDrugs = () =>
    rxs()
      .filter((rx) => rx.status === "active")
      .flatMap((rx) => (rx.medications || [rx]).map((m) => ({ ...rx, ...m })));
  const selectedRx = () =>
    rxs().find((rx) => rx.id === state.selectedRx) || fixtureRxs[0];
  const dayNames = [
    t("Mon", "الاثنين"),
    t("Tue", "الثلاثاء"),
    t("Wed", "الأربعاء"),
    t("Thu", "الخميس"),
    t("Fri", "الجمعة"),
    t("Sat", "السبت"),
    t("Sun", "الأحد"),
  ];
  const schedule = (d) =>
    d.frequency === "prn"
      ? t("As needed · no timed reminders", "عند الحاجة · بلا تذكيرات بمواعيد")
      : (d.frequency === "days"
          ? (d.days || []).map((n) => dayNames[Number(n) - 1]).join("، ")
          : t("Every day", "كل يوم")) +
        " · " +
        (d.times || [d.time]).map((time) => latin(time)).join(" / ");
  const clinicalSegments = (current) =>
    '<nav class="segment" aria-label="' +
    t("Patient record", "ملف المريض") +
    '">' +
    link(
      "patient",
      t("Overview", "الملخص"),
      "",
      'aria-current="' + (current === "patient" ? "page" : "false") + '"',
    ) +
    link(
      "record",
      t("Treatment record", "السجل العلاجي"),
      "",
      'aria-current="' + (current === "record" ? "page" : "false") + '"',
    ) +
    "</nav>";
  const routes = {};
  const add = (name, config) => {
    routes[name] = config;
  };
  const root = () =>
    role === "doctor"
      ? "patients"
      : role === "caregiver"
        ? "caregiver-home"
        : "today";
  const current = () => location.hash.slice(1) || root();
  const rxCard = (rx) =>
    link(
      "prescription",
      '<div class="inline"><span class="record-date">' +
        latin(rx.date) +
        "</span>" +
        badge(
          rx.status === "archived"
            ? t("Past treatment", "علاج سابق")
            : t("Current", "حالية"),
          rx.status === "archived" ? "neutral" : "",
        ) +
        "</div><h2>" +
        esc(rx.author) +
        "</h2><p>" +
        esc(rx.diagnosis) +
        '</p><p class="record-meds">' +
        latin(
          rx.medications
            ? rx.medications.map((m) => m.name).join(" + ")
            : rx.name,
        ) +
        '</p><span class="source-line">' +
        icon("file") +
        (rx.id.startsWith("RX-DEMO-")
          ? t("New prescription", "روشتة جديدة")
          : latin(rx.id)) +
        icon("next", "chevron") +
        "</span>",
      "record-card",
      'data-rx="' + esc(rx.id) + '"',
    );
  const drugCard = (rx, clinical = false) =>
    clinical
      ? link(
          "prescription",
          '<span class="list-copy"><strong>' +
            latin(rx.name) +
            "</strong><small>" +
            schedule(rx) +
            "</small><small>" +
            esc(rx.author) +
            '</small></span><span class="clinical-dose">' +
            latin(rx.dose) +
            "</span>" +
            icon("next", "chevron"),
          "clinical-medicine",
          'data-rx="' + esc(rx.id) + '"',
        )
      : link(
          "medicine",
          '<div class="inline"><h2>' +
            latin(rx.name) +
            "</h2>" +
            icon("next", "chevron") +
            "</div><strong>" +
            latin(rx.dose) +
            '</strong><span class="schedule-label">' +
            schedule(rx) +
            '</span><span class="source-line">' +
            icon("person") +
            esc(rx.author) +
            "</span>",
          "drug-card",
          'data-rx="' + esc(rx.id) + '"',
        );

  add("today", {
    title: () => t("Hello, Layla", "أهلًا يا ليلى"),
    subtitle: () => t("Dawak", "دواك"),
    root: true,
    bell: true,
    body: () => {
      const status = state.dose;
      const day =
        '<div class="day-line"><span>' +
        icon("today") +
        t("Monday, 19 October", "الاثنين، 19 أكتوبر") +
        "</span><span>" +
        t("Cairo", "القاهرة") +
        "</span></div>";
      const success = status === "taken" || status === "skipped";
      const body = success
        ? result(
            status === "taken"
              ? t("Your dose is recorded", "تم تسجيل جرعتك")
              : t("Recorded as skipped", "سُجّل عدم تناول الجرعة"),
            t("Saved in your dose history.", "حُفظ التأكيد في سجل الجرعات."),
          )
        : card(
            '<div class="due-heading">' +
              badge(
                status === "queued"
                  ? t("Waiting to sync", "بانتظار الإرسال")
                  : t("Dose due now", "موعد الجرعة الآن"),
                status === "queued" ? "amber" : "",
              ) +
              '<div class="due-time">8:00 <small>' +
              t("AM", "صباحًا") +
              '</small></div></div><div class="medicine-heading"><span class="medicine-mark">' +
              icon("pill") +
              "</span><span><h2>" +
              latin("Samplecillin") +
              '</h2><span class="dose-text">' +
              latin("500 mg") +
              '</span></span></div><p class="instructions">' +
              esc(instructions) +
              "</p>" +
              (status === "queued"
                ? note(
                    t(
                      "Saved on this phone. It is not yet in the shared record. Do not take another dose because sending failed.",
                      "محفوظ على هذا الهاتف ولم يصل للسجل المشترك بعد. لا تتناول جرعة أخرى بسبب تعذّر الإرسال.",
                    ),
                  ) +
                  link(
                    "queue",
                    t("Review pending record", "مراجعة التأكيد المنتظر"),
                    "secondary",
                  )
                : '<div class="due-actions">' +
                  button(
                    "take",
                    icon("check") + t("I took this dose", "أخذت الجرعة"),
                  ) +
                  "<small>" +
                  t("Tap only after taking it.", "اضغط بعد تناولها فقط.") +
                  "</small>" +
                  link(
                    "skip",
                    t("I did not take this dose", "لم آخذ هذه الجرعة"),
                    "text-action quiet-action",
                  ) +
                  "</div>"),
            "due-card",
          );
      return (
        day +
        body +
        '<section class="stack"><h2>' +
        t("Later today", "لاحقًا اليوم") +
        '</h2><div class="next-list">' +
        link(
          "medicine",
          '<span class="time-block">2:00<small>' +
            t("Afternoon", "ظهرًا") +
            '</small></span><span class="next-copy"><strong>' +
            latin("Sample Vitamin") +
            "</strong><small>" +
            t("1 tablet", "قرص واحد") +
            "</small></span>" +
            icon("next", "chevron"),
          "next-row",
          'data-rx="RX-1019"',
        ) +
        link(
          "upcoming",
          '<span class="time-block">8:00<small>' +
            t("Evening", "مساءً") +
            '</small></span><span class="next-copy"><strong>' +
            latin("Samplecillin") +
            "</strong><small>" +
            latin("500 mg") +
            "</small></span>" +
            icon("next", "chevron"),
          "next-row",
        ) +
        "</div></section>"
      );
    },
  });
  add("dose-saved", {
    title: () => t("Confirmation saved", "تم حفظ التأكيد"),
    back: "today",
    body: () =>
      result(
        t("Dose recorded", "تم تسجيل الجرعة"),
        t(
          "Samplecillin · 500 mg. Accepted into your history at 08:12.",
          "Samplecillin · 500 mg. قُبل التأكيد في سجلك الساعة 08:12.",
        ),
      ),
    footer: () =>
      link("today", t("Back to Today", "العودة إلى اليوم"), "primary"),
  });
  add("skip", {
    title: () => t("Record as skipped?", "لم تتناول هذه الجرعة؟"),
    back: "today",
    body: () =>
      card(
        "<h2>" +
          latin("Samplecillin") +
          "</h2><strong>" +
          latin("500 mg") +
          "</strong><p>" +
          t("19 October · 08:00 · Cairo", "19 أكتوبر · 08:00 · القاهرة") +
          "</p>",
      ) +
      note(
        t(
          "This saves that you did not take this dose. You cannot undo the record here.",
          "سيُحفظ أنك لم تتناول هذه الجرعة. لا يمكن التراجع عن التأكيد من هنا.",
        ),
      ),
    footer: () =>
      button(
        "skip",
        t("Confirm: I did not take it", "تأكيد: لم أتناول الجرعة"),
        "danger",
      ) + link("today", t("Go back", "رجوع"), "text-action"),
  });
  add("queue", {
    title: () => t("Pending record", "تأكيد ينتظر الإرسال"),
    back: "today",
    body: () =>
      card(
        badge(t("Saved on this phone", "محفوظ على هذا الهاتف"), "amber") +
          "<h2>" +
          latin("Samplecillin") +
          "</h2><p>" +
          latin("500 mg · 19 Oct · 08:00") +
          "</p>",
      ) +
      note(
        t(
          "Not included in shared history or totals yet. Reconnect and send the same record. Do not record it again.",
          "لم يُضم للسجل المشترك أو الإجماليات بعد. اتصل بالإنترنت لإرسال نفس التأكيد، ولا تسجله مرة أخرى.",
        ),
      ),
    footer: () => button("sync", t("Try sending", "محاولة الإرسال")),
  });
  add("upcoming", {
    title: () => t("Next scheduled dose", "جرعة قادمة"),
    back: "today",
    body: () =>
      card(
        badge(t("Upcoming · 20:00", "قادمة · 20:00")) +
          "<h2>" +
          latin("Samplecillin") +
          "</h2><strong>" +
          latin("500 mg") +
          '</strong><p class="instructions">' +
          esc(instructions) +
          "</p>",
      ) +
      note(
        t(
          "Recording is not available for this future dose. Follow the prescribed schedule.",
          "تسجيل هذه الجرعة القادمة غير متاح الآن. اتبع الجدول الموصوف.",
        ),
        "blue",
      ),
  });
  add("medicines", {
    title: () => t("My medicines", "أدويتي"),
    root: true,
    body: () =>
      '<p class="eyebrow">' +
      t(
        "Current medicines and their instructions",
        "أدويتك الحالية وتعليماتها",
      ) +
      "</p>" +
      activeDrugs()
        .map((rx) => drugCard(rx))
        .join("") +
      (!state.personalArchived
        ? link(
            "personal",
            '<div class="inline"><h2>' +
              latin(personal().name) +
              "</h2>" +
              icon("next", "chevron") +
              "</div><strong>" +
              esc(personal().dose) +
              "</strong>" +
              badge(t("Added by me", "أضفته بنفسي"), "neutral"),
            "drug-card",
          )
        : "") +
      link(
        "record",
        t("Past prescriptions and treatment", "الروشتات والعلاجات السابقة"),
      ),
    footer: () =>
      link(
        "self-name",
        icon("plus") + t("Add a medicine", "إضافة دواء"),
        "primary",
      ),
  });
  add("medicine", {
    title: () => t("Medicine details", "تفاصيل الدواء"),
    back: "medicines",
    body: () => {
      const rx = selectedRx();
      return (
        card(
          '<div class="medicine-heading"><span class="medicine-mark">' +
            icon("pill") +
            "</span><span><h2>" +
            latin(rx.name) +
            "</h2><strong>" +
            latin(rx.dose) +
            '</strong></span></div><p class="source-line">' +
            icon("person") +
            esc(rx.author) +
            "</p><p>" +
            schedule(rx) +
            "</p>",
        ) +
        card(
          "<h2>" +
            t("Prescribed instructions", "تعليمات الطبيب") +
            '</h2><p class="instructions">' +
            esc(rx.instructions) +
            "</p>" +
            facts([
              [t("Starts", "البداية"), latin(rx.start)],
              [t("Planned end", "النهاية الموصوفة"), latin(rx.end)],
            ]),
        ) +
        link(
          "prescription",
          t("View the full prescription", "عرض الروشتة كاملة"),
        )
      );
    },
  });
  add("more", {
    title: () => t("My space", "حسابي"),
    root: true,
    body: () =>
      '<div class="patient-summary"><span class="avatar">' +
      t("L", "ل") +
      "</span><span><h2>" +
      patient +
      "</h2><small>" +
      t("Your information, your choice", "بياناتك ومشاركتها بإيدك") +
      '</small></span></div><div class="list">' +
      row(
        "profile",
        t("My health information", "بياناتي الصحية"),
        "",
        "person",
      ) +
      row(
        "record",
        t("My treatment record", "سجلي العلاجي"),
        t(
          "Prescriptions, visits and past treatment",
          "روشتاتي وزياراتي والعلاجات السابقة",
        ),
        "file",
      ) +
      row(
        "care",
        t("Doctors and family", "الأطباء والعائلة"),
        t("Choose who can see your record", "تحكّم في مشاركة سجلك"),
        "people",
      ) +
      row(
        "settings",
        t("Settings", "الإعدادات"),
        t("Language, reminders and account", "اللغة والتذكيرات والحساب"),
        "settings",
      ) +
      row("help", t("Help", "المساعدة"), "", "help") +
      "</div>",
  });

  add("patients", {
    title: () => t("My patients", "المرضى"),
    subtitle: () => doctor,
    root: true,
    body: () =>
      '<div class="search-wrap">' +
      icon("search") +
      field(
        "patientSearch",
        t("Find a patient", "ابحث باسم المريض"),
        "",
        "search",
      ) +
      '</div><div class="list" data-patient-list>' +
      link(
        "patient",
        '<span class="avatar">' +
          t("L", "ل") +
          '</span><span class="list-copy"><strong>' +
          patient +
          "</strong><small>" +
          t("57 years · sharing accepted", "57 سنة · المشاركة مقبولة") +
          "</small></span>" +
          icon("next", "chevron"),
        "patient-row",
        'data-patient-name="' + patient + '"',
      ) +
      link(
        "patient-other",
        '<span class="avatar sand">' +
          t("Y", "ي") +
          '</span><span class="list-copy"><strong>' +
          t("Youssef Adel", "يوسف عادل") +
          "</strong><small>" +
          t("No treatment recorded", "لا علاج مسجّل") +
          "</small></span>" +
          icon("next", "chevron"),
        "patient-row",
        'data-patient-name="' + t("Youssef Adel", "يوسف عادل") + '"',
      ) +
      '</div><p class="patient-search-count" data-patient-empty hidden>' +
      t("No patient matches this name.", "لا يوجد مريض بهذا الاسم.") +
      "</p>" +
      link(
        "requests",
        t("Pending access requests", "طلبات بانتظار موافقة المريض"),
      ),
    footer: () =>
      link(
        "request-access",
        icon("plus") + t("Add a patient", "إضافة مريض"),
        "primary",
      ),
  });
  add("patient", {
    title: () => patient,
    subtitle: () => t("57 years · Cairo time", "57 سنة · توقيت القاهرة"),
    back: "patients",
    clinical: true,
    body: () =>
      clinicalSegments("patient") +
      '<section class="stack"><div class="section-title"><h2>' +
      t("Current medicines", "الأدوية الحالية") +
      '</h2></div><div class="clinical-medicines">' +
      activeDrugs()
        .map((rx) => drugCard(rx, true))
        .join("") +
      (!state.personalArchived
        ? link(
            "personal",
            '<span class="list-copy"><strong>' +
              latin(personal().name) +
              "</strong><small>" +
              t(
                "Patient-added · not doctor-reviewed",
                "أضافه المريض · لم يراجعه طبيب",
              ) +
              "</small></span>" +
              icon("next", "chevron"),
            "clinical-medicine",
          )
        : "") +
      '</div></section><p class="source-line">' +
      icon("info") +
      t("Allergy information is not recorded.", "بيانات الحساسية غير مسجّلة.") +
      '</p><div class="list">' +
      row(
        "patient-info",
        t("Patient information", "معلومات المريض"),
        t(
          "Profile and recorded medical history",
          "البيانات والتاريخ الطبي المسجّل",
        ),
        "person",
      ) +
      row(
        "dose-history",
        t("Dose follow-up", "متابعة الجرعات"),
        t(
          "Summary, medicines and daily details",
          "ملخص واضح وتفاصيل كل دواء ويوم",
        ),
        "clock",
      ) +
      "</div>",
    footer: () =>
      '<p class="footer-identity">' +
      t("For Layla Hassan", "للمريضة ليلى حسن") +
      "</p>" +
      button(
        "start-rx",
        icon("plus") + t("Write a prescription", "كتابة روشتة"),
      ),
  });
  add("patient-other", {
    title: () => t("Youssef Adel", "يوسف عادل"),
    back: "patients",
    body: () =>
      result(
        t("No treatment recorded", "لا يوجد علاج مسجّل"),
        t(
          "No prescriptions have been recorded in this service for this patient.",
          "لا توجد روشتات مسجّلة لهذا المريض داخل التطبيق.",
        ),
        "file",
      ),
  });
  add("record", {
    title: () => t("Treatment record", "السجل العلاجي"),
    subtitle: () => (role === "doctor" ? patient : ""),
    back: () =>
      role === "doctor"
        ? "patients"
        : role === "caregiver"
          ? "caregiver-home"
          : "more",
    clinical: true,
    body: () =>
      (role === "doctor" ? clinicalSegments("record") : "") +
      '<div class="search-wrap">' +
      icon("search") +
      field(
        "recordSearch",
        t(
          "Find medicine, diagnosis or doctor",
          "ابحث بالدواء أو التشخيص أو الطبيب",
        ),
        "",
        "search",
      ) +
      "</div>" +
      opt(
        t("Filter by doctor or date", "تصفية بالطبيب أو التاريخ"),
        select(
          "recordDoctor",
          t("Doctor", "الطبيب"),
          [
            ["all", t("All doctors", "كل الأطباء")],
            ["own", doctor],
            ["other", previousDoctor],
          ],
          "all",
        ) +
          field("recordFrom", t("From date", "من تاريخ"), "", "date") +
          field("recordTo", t("To date", "إلى تاريخ"), "", "date"),
      ) +
      '<p class="eyebrow" data-record-count></p><div class="stack" data-records>' +
      rxs()
        .map(
          (rx) =>
            '<div data-record data-doctor="' +
            (rx.owner ? "own" : "other") +
            '" data-date="' +
            rx.date +
            '">' +
            rxCard(rx) +
            "</div>",
        )
        .join("") +
      '</div><p class="muted" data-record-empty hidden>' +
      t(
        "No matching prescriptions. Try a wider period.",
        "لا روشتات مطابقة. جرّب فترة أوسع.",
      ) +
      "</p>" +
      opt(
        t("Visits and personal reminders", "الزيارات والتذكيرات الشخصية"),
        '<div class="list">' +
          row(
            "visit",
            t("18 October · visit with Dr. Omar", "18 أكتوبر · زيارة د. عمر"),
            t("Recorded by patient", "سجّلها المريض"),
            "person",
          ) +
          row(
            "personal",
            esc(personal().name),
            state.personalArchived
              ? t("Archived personal reminder", "تذكير شخصي مؤرشف")
              : t("Personal reminder", "تذكير شخصي"),
            "pill",
          ) +
          (state.visits || [])
            .map((v) =>
              row(
                "visit",
                esc(v.date) + " · " + esc(v.doctor),
                t("Patient-reported", "أبلغ بها المريض"),
                "person",
                'data-visit="' + v.id + '"',
              ),
            )
            .join("") +
          "</div>",
      ) +
      (role === "patient"
        ? '<div class="list">' +
          row("dose-history", t("My dose history", "سجل جرعاتي"), "", "clock") +
          row("visit-new", t("Record a visit", "تسجيل زيارة"), "", "plus") +
          "</div>"
        : ""),
    footer: () =>
      role === "doctor"
        ? button(
            "start-rx",
            icon("plus") + t("Write a prescription", "كتابة روشتة"),
          )
        : "",
  });
  add("prescription", {
    title: () => t("Prescription", "الروشتة"),
    subtitle: () =>
      role === "patient" ? t("Your treatment record", "سجلك العلاجي") : patient,
    back: "record",
    clinical: true,
    body: () => {
      const rx = selectedRx();
      const overview = card(
        '<div class="inline">' +
          badge(
            rx.status === "archived"
              ? t("Archived", "مؤرشفة")
              : t("Doctor-authored prescription", "وصفة كتبها طبيب"),
            rx.status === "archived" ? "neutral" : "",
          ) +
          '<span class="eyebrow">' +
          (rx.id.startsWith("RX-DEMO-")
            ? t("New prescription", "روشتة جديدة")
            : latin(rx.id)) +
          "</span></div><h2>" +
          esc(rx.author) +
          "</h2><p>" +
          esc(rx.diagnosis) +
          "</p>" +
          facts([
            [t("Written", "تاريخ الكتابة"), latin(rx.date)],
            [t("Starts", "بداية العلاج"), latin(rx.start)],
            [
              t("Planned end", "النهاية الموصوفة"),
              rx.end ? latin(rx.end) : t("Not entered", "غير محددة"),
            ],
          ]),
      );
      const medicines = (rx.medications || [rx])
        .map((m) =>
          card(
            "<h2>" +
              latin(m.name) +
              "</h2><strong>" +
              esc(m.dose) +
              "</strong><p>" +
              schedule(m) +
              "</p>" +
              (m.duration
                ? "<p>" +
                  t(
                    "Duration: " + esc(m.duration) + " days",
                    "المدة: " + esc(m.duration) + " أيام",
                  ) +
                  "</p>"
                : "") +
              "<h3>" +
              t("Full instructions", "التعليمات كاملة") +
              '</h3><p class="instructions">' +
              esc(
                m.instructions ||
                  t(
                    "No additional instructions entered.",
                    "لم تُدخل تعليمات إضافية.",
                  ),
              ) +
              "</p>",
          ),
        )
        .join("");
      return (
        overview +
        medicines +
        (rx.id === "RX-1036"
          ? link(
              "versions",
              t("View prescription changes", "عرض تعديلات الروشتة"),
              "secondary",
            )
          : "") +
        (rx.status === "archived"
          ? note(
              t(
                "The planned course ended. This does not prove that every dose was taken.",
                "انتهت المدة الموصوفة. هذا لا يثبت تناول كل الجرعات.",
              ),
              "blue",
            )
          : "") +
        (role === "doctor" && !rx.owner
          ? note(
              t(
                "This prescription was written by another doctor. You can read it; its original cannot be changed by you.",
                "كتب هذه الروشتة طبيب آخر. يمكنك الاطلاع عليها دون تعديل أصلها.",
              ),
              "blue",
            )
          : "")
      );
    },
  });
  add("versions", {
    title: () => t("Prescription changes", "تعديلات الروشتة"),
    back: "prescription",
    clinical: true,
    body: () =>
      card(
        badge(t("Current · version 2", "الحالي · الإصدار 2")) +
          "<h2>" +
          t("Dose times updated", "تعديل مواعيد الجرعات") +
          "</h2><p>" +
          doctor +
          "</p><small>" +
          t(
            "19 October 2026 · 07:00 · Cairo",
            "19 أكتوبر 2026 · 07:00 · القاهرة",
          ) +
          "</small><p>" +
          t(
            "Reason: correction before the first scheduled dose. Effective 19 October.",
            "السبب: تصحيح المواعيد قبل أول جرعة مجدولة. يسري من 19 أكتوبر.",
          ) +
          "</p>",
      ) +
      card(
        "<h2>" +
          t("Before · version 1", "قبل · الإصدار 1") +
          "</h2><p>" +
          latin("09:00 / 21:00") +
          "</p>" +
          link(
            "original",
            t("Open the preserved original", "فتح النسخة الأصلية المحفوظة"),
          ),
      ) +
      card(
        "<h2>" +
          t("After · version 2", "بعد · الإصدار 2") +
          "</h2><p>" +
          latin("08:00 / 20:00") +
          "</p>",
        "soft-card",
      ) +
      note(
        t(
          "Medicine, dose and instructions are unchanged. Historical dose records keep their applicable version.",
          "لم يتغيّر الدواء أو الجرعة أو التعليمات. يحتفظ سجل كل جرعة بالإصدار الذي ينطبق عليها.",
        ),
        "blue",
      ),
  });
  add("original", {
    title: () => t("Original prescription", "الروشتة الأصلية"),
    back: "versions",
    clinical: true,
    body: () =>
      card(
        badge(t("Version 1 · read only", "الإصدار 1 · للعرض فقط"), "neutral") +
          "<h2>" +
          doctor +
          "</h2><p>" +
          t(
            "Fictional follow-up · 18 October 2026",
            "متابعة تجريبية · 18 أكتوبر 2026",
          ) +
          "</p>" +
          facts([
            [t("Medicine", "الدواء"), latin("Samplecillin")],
            [t("Dose", "الجرعة"), latin("500 mg")],
            [t("Original times", "المواعيد الأصلية"), latin("09:00 / 21:00")],
            [
              t("Planned period", "الفترة الموصوفة"),
              latin("2026-10-19 — 2026-10-25"),
            ],
          ]) +
          '<p class="instructions">' +
          esc(instructions) +
          "</p>",
      ),
  });
  add("prescriptions", {
    title: () => t("My prescriptions", "روشتاتي"),
    root: true,
    body: () =>
      rxs()
        .filter((rx) => rx.owner)
        .map((rx) => rxCard(rx))
        .join(""),
    footer: () =>
      link(
        "patients",
        icon("person") +
          t("Choose a patient to prescribe", "اختيار مريض لكتابة روشتة"),
        "primary",
      ),
  });

  // Additional task flows are declared below; the renderer is shared across roles.
  const homeNav = () =>
    role === "doctor"
      ? [
          ["patients", t("Patients", "المرضى"), "people"],
          ["prescriptions", t("Prescriptions", "روشتاتي"), "file"],
          ["doctor-more", t("My space", "حسابي"), "more"],
        ]
      : role === "caregiver"
        ? [
            ["caregiver-home", t("Patients", "المرضى"), "people"],
            ["alerts", t("Alerts", "التنبيهات"), "bell"],
            ["caregiver-more", t("My space", "حسابي"), "more"],
          ]
        : [
            ["today", t("Today", "اليوم"), "today"],
            ["medicines", t("Medicines", "أدويتي"), "pill"],
            ["more", t("My space", "حسابي"), "more"],
          ];
  const go = (route) => {
    if (current() === route) render();
    else location.hash = route;
  };
  function error(message, fieldName) {
    const box = document.querySelector(".error-box");
    if (!box) return;
    box.hidden = false;
    box.textContent = message;
    const input = fieldName
      ? document.querySelector('[name="' + fieldName + '"]')
      : null;
    if (input) {
      input.setAttribute("aria-invalid", "true");
      for (
        let ancestor = input.parentElement;
        ancestor;
        ancestor = ancestor.parentElement
      )
        if (ancestor.tagName === "DETAILS") ancestor.open = true;
    }
    box.focus();
    box.scrollIntoView({ block: "nearest" });
  }
  function render() {
    let route = current();
    if (route === "rx-schedule") {
      history.replaceState(null, "", "#rx-medicine");
      route = "rx-medicine";
    }
    let config = routes[route] || routes[root()];
    const protectedClinical = [
      "patient",
      "record",
      "prescription",
      "versions",
      "original",
      "patient-info",
      "dose-history",
      "dose-day",
      "dose-medicine",
      "dose-loading",
      "dose-error",
      "dose-partial",
      "rx-basics",
      "rx-medicine",
      "rx-review",
      "rx-saved",
      "rx-uncertain",
      "visit",
      "personal",
      "caregiver-patient",
    ];
    if (
      role !== "patient" &&
      state.accessLost &&
      protectedClinical.includes(route)
    ) {
      config = routes["access-lost"];
      route = "access-lost";
    }
    if (
      role !== "patient" &&
      [
        "today",
        "queue",
        "skip",
        "dose-saved",
        "self-name",
        "self-time",
        "self-review",
        "self-saved",
        "archive-personal",
        "visit-new",
        "visit-saved",
        "profile",
        "revoke",
        "care-request",
        "family-revoke",
        "family",
        "connection",
        "care",
        "share-id",
        "box",
      ].includes(route)
    ) {
      config = routes["read-only"];
      route = "read-only";
    }
    if (role !== "doctor" && route.startsWith("rx-")) {
      config = routes["read-only"];
      route = "read-only";
    }
    if (
      role !== "doctor" &&
      [
        "patients",
        "patient",
        "patient-other",
        "prescriptions",
        "doctor-more",
      ].includes(route)
    ) {
      config = routes["read-only"];
      route = "read-only";
    }
    if (role === "patient" && ["request-access", "requests"].includes(route)) {
      config = routes["read-only"];
      route = "read-only";
    }
    if (
      role === "doctor" &&
      state.rxUncertain &&
      route.startsWith("rx-") &&
      route !== "rx-uncertain"
    ) {
      config = routes["rx-uncertain"];
      route = "rx-uncertain";
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = ar ? "rtl" : "ltr";
    document.documentElement.dataset.large = String(!!state.large);
    document.title =
      t("Dawak · ", "دواك · ") + config.title();
    document.body.dataset.route = route;
    document.body.dataset.role = role;
    const back =
      typeof config.back === "function" ? config.back() : config.back;
    document.querySelector("#app-header").className =
      "app-header" + (back ? " detail-header" : "");
    document.querySelector("#app-header").innerHTML =
      (back
        ? link(
            back,
            icon("back") + "<span>" + t("Back", "رجوع") + "</span>",
            "icon-button back-button",
            'aria-label="' + t("Go back", "رجوع") + '"',
          )
        : role === "patient"
          ? '<span class="header-avatar">' + t("L", "ل") + "</span>"
          : "") +
      '<div class="header-copy">' +
      (config.subtitle && config.subtitle()
        ? "<small>" + esc(config.subtitle()) + "</small>"
        : "") +
      '<h1 id="page-title">' +
      esc(config.title()) +
      "</h1></div>" +
      (config.bell
        ? link(
            "notifications",
            icon("bell"),
            "icon-button",
            'aria-label="' + t("Notifications", "الإشعارات") + '"',
          )
        : "");
    const main = document.querySelector("#screen");
    main.innerHTML = config.body();
    main.setAttribute("aria-labelledby", "page-title");
    main.scrollTop = 0;
    const footer = document.querySelector("#app-footer");
    footer.innerHTML = config.footer ? config.footer() : "";
    footer.hidden = !footer.innerHTML;
    const nav = document.querySelector("#app-nav");
    nav.hidden = !config.root;
    nav.setAttribute("aria-label", t("Main navigation", "التنقل الرئيسي"));
    nav.innerHTML = config.root
      ? homeNav()
          .map(([target, label, glyph]) =>
            link(
              target,
              icon(glyph) + "<span>" + label + "</span>",
              "nav-item",
              target === route ? 'aria-current="page"' : "",
            ),
          )
          .join("")
      : "";
    document.querySelector("#review-role").value = role;
    document.querySelector("#review-language").value = lang;
    document.querySelector("#review-large").checked = !!state.large;
    document.querySelector("#review-offline").checked = !!state.offline;
    document.querySelector("#review-access").checked = !!state.accessLost;
    if (state.flash) {
      const live = document.querySelector("#announcement");
      live.textContent = state.flash;
      state.flash = "";
    }
    bindLocalControls();
    main.focus({ preventScroll: true });
  }

  function frequencyFields(data, personalMode = false) {
    const frequency = data.frequency || "daily",
      days = data.days || [],
      times = data.times?.length ? data.times : [data.time || "08:00"];
    const radios =
      '<div class="field"><span id="frequency-label">' +
      t("Repeat", "التكرار") +
      '</span><div class="choice-row" role="group" aria-labelledby="frequency-label">' +
      [
        ["daily", t("Every day", "كل يوم")],
        ["days", t("Some days", "أيام محددة")],
        ["prn", t("As needed", "عند الحاجة")],
      ]
        .map(
          ([value, label]) =>
            '<label class="choice"><input type="radio" name="frequency" value="' +
            value +
            '" ' +
            (value === frequency ? "checked" : "") +
            "><span>" +
            label +
            "</span></label>",
        )
        .join("") +
      "</div></div>";
    return (
      radios +
      "<div data-frequency-days " +
      (frequency !== "days" ? "hidden" : "") +
      "><p>" +
      t("Which days?", "أي أيام؟") +
      '</p><div class="weekdays">' +
      dayNames
        .map(
          (name, n) =>
            '<label class="check-row"><input type="checkbox" name="days" value="' +
            (n + 1) +
            '" ' +
            (days.map(String).includes(String(n + 1)) ? "checked" : "") +
            "><span>" +
            name +
            "</span></label>",
        )
        .join("") +
      '</div></div><div class="stack" data-frequency-times ' +
      (frequency === "prn" ? "hidden" : "") +
      ">" +
      times
        .map((time, n) =>
          field(
            "time" + n,
            personalMode
              ? t("Reminder time", "موعد التذكير")
              : t("Dose time " + (n + 1), "موعد الجرعة " + (n + 1)),
            time,
            "time",
            true,
          ),
        )
        .join("") +
      (!personalMode && times.length < 6
        ? button(
            "add-time",
            icon("plus") + t("Add a dose time", "إضافة موعد جرعة"),
            "text-action",
          )
        : "") +
      '</div><p class="notice blue" data-frequency-prn ' +
      (frequency !== "prn" ? "hidden" : "") +
      ">" +
      t(
        "As-needed instructions stay available. No timed dose reminders will be created.",
        "تبقى تعليمات الاستخدام عند الحاجة متاحة. لن تُنشأ تذكيرات بموعد جرعة.",
      ) +
      "</p>"
    );
  }
  add("self-name", {
    title: () => t("Add a medicine", "إضافة دواء"),
    back: "medicines",
    body: () => {
      const d = state.personalDraft || {};
      return (
        step(1, 3) +
        '<p class="muted">' +
        t(
          "Record a medicine you already use, from your existing instructions.",
          "سجّل دواءً تستخدمه بالفعل وفق التعليمات الموجودة معك.",
        ) +
        "</p>" +
        form(
          "self-name",
          field(
            "name",
            t("Medicine name", "اسم الدواء"),
            d.name || "",
            "text",
            true,
            'dir="auto" autocomplete="off"',
          ) +
            field(
              "dose",
              t("Dose written for you", "الجرعة المكتوبة لك"),
              d.dose || "",
              "text",
              true,
              'dir="auto"',
            ) +
            opt(
              t(
                "Instructions and source · optional",
                "التعليمات والمصدر · اختياري",
              ),
              field(
                "instructions",
                t("Your existing instructions", "التعليمات الموجودة معك"),
                d.instructions || "",
                "textarea",
                false,
                'dir="auto"',
              ) +
                select(
                  "source",
                  t("Instruction source", "مصدر التعليمات"),
                  [
                    [
                      "paper",
                      t(
                        "Existing prescription or label",
                        "روشتة أو ملصق دواء موجود",
                      ),
                    ],
                    ["self", t("My own entry", "إدخال شخصي")],
                  ],
                  d.source || "paper",
                ) +
                field(
                  "claimedDoctor",
                  t("Doctor name on paper", "اسم الطبيب على الورقة"),
                  d.claimedDoctor || "",
                ) +
                "<small>" +
                t(
                  "A typed name does not verify a prescription or doctor.",
                  "كتابة الاسم لا تجعل الطبيب أو الوصفة موثّقين داخل التطبيق.",
                ) +
                "</small>",
            ),
        )
      );
    },
    footer: () => submit(t("Next: reminder time", "التالي: موعد التذكير")),
  });
  add("self-time", {
    title: () => t("Choose a reminder", "اختيار موعد التذكير"),
    back: "self-name",
    body: () => {
      const d = state.personalDraft || {};
      return (
        step(2, 3) +
        "<h2>" +
        latin(d.name || t("Your medicine", "دواؤك")) +
        "</h2>" +
        form(
          "self-time",
          frequencyFields(
            {
              frequency: d.frequency || "daily",
              days: d.days || [],
              times: [d.time || "08:00"],
            },
            true,
          ) +
            note(
              t(
                "Treatment time: Cairo · Africa/Cairo. Starts 19 October unless changed below.",
                "توقيت العلاج: القاهرة · Africa/Cairo. يبدأ 19 أكتوبر ما لم تعدّل التاريخ أدناه.",
              ),
              "blue",
            ) +
            opt(
              t("Start and end dates", "تاريخ البداية والنهاية"),
              field(
                "start",
                t("Start date", "تاريخ البداية"),
                d.start || "2026-10-19",
                "date",
                true,
              ) +
                field(
                  "end",
                  t("End date · optional", "تاريخ النهاية · اختياري"),
                  d.end || "",
                  "date",
                ),
            ),
        )
      );
    },
    footer: () => submit(t("Review reminder", "مراجعة التذكير")),
  });
  add("self-review", {
    title: () => t("Review your reminder", "مراجعة التذكير"),
    back: "self-time",
    body: () => {
      const d = state.personalDraft || {};
      return (
        step(3, 3) +
        card(
          badge(t("Personal reminder", "تذكير شخصي"), "neutral") +
            "<h2>" +
            latin(d.name) +
            "</h2><strong>" +
            esc(d.dose) +
            "</strong><p>" +
            schedule(d) +
            "</p>" +
            facts([
              [t("Starts", "يبدأ"), latin(d.start)],
              [
                t("Ends", "ينتهي"),
                d.end ? latin(d.end) : t("Not entered", "غير محدد"),
              ],
            ]) +
            (d.instructions
              ? '<p class="instructions">' + esc(d.instructions) + "</p>"
              : "") +
            (d.claimedDoctor
              ? "<small>" +
                t("Doctor named by you: ", "اسم طبيب أدخلته: ") +
                esc(d.claimedDoctor) +
                "</small>"
              : ""),
        ) +
        note(
          t(
            "This is your reminder, not a prescription issued or approved by a doctor in this app.",
            "هذا تذكير أدخلته أنت، وليس وصفة صدرت أو اعتُمدت من طبيب داخل التطبيق.",
          ),
          "blue",
        )
      );
    },
    footer: () => button("save-personal", t("Save reminder", "حفظ التذكير")),
  });
  add("self-saved", {
    title: () => t("Reminder saved", "تم حفظ التذكير"),
    back: "medicines",
    body: () =>
      result(
        t("Your reminder is ready", "تم حفظ تذكيرك"),
        t(
          "You can manage it from My medicines. Notification delivery needs reminder permissions.",
          "تقدر تراجعه من أدويتي. وصول التنبيهات يحتاج إذن التذكيرات.",
        ),
      ),
    footer: () =>
      link("personal", t("View my medicine", "عرض دوائي"), "primary"),
  });
  add("personal", {
    title: () => t("Personal medicine", "دواء سجّله المريض"),
    back: () =>
      role === "patient"
        ? "medicines"
        : role === "caregiver"
          ? "caregiver-patient"
          : "patient",
    clinical: true,
    body: () => {
      const d = personal();
      return (
        card(
          badge(
            state.personalArchived
              ? t("Archived personal reminder", "تذكير شخصي مؤرشف")
              : t(
                  "Patient-added · not reviewed",
                  "أضافه المريض · لم يراجعه طبيب",
                ),
            state.personalArchived ? "neutral" : "amber",
          ) +
            "<h2>" +
            latin(d.name) +
            "</h2><strong>" +
            esc(d.dose) +
            "</strong><p>" +
            schedule(d) +
            '</p><p class="instructions">' +
            esc(
              d.instructions ||
                t("Instructions not entered", "لم تُدخل تعليمات"),
            ) +
            "</p>" +
            facts([
              [t("Starts", "البداية"), latin(d.start)],
              [
                t("Ends", "النهاية"),
                d.end ? latin(d.end) : t("Not entered", "غير محددة"),
              ],
            ]) +
            (d.claimedDoctor
              ? "<p>" +
                t(
                  "Doctor name supplied by patient: ",
                  "اسم طبيب أدخله المريض: ",
                ) +
                esc(d.claimedDoctor) +
                "</p>"
              : ""),
        ) +
        note(
          t(
            "This remains patient-entered information. Reading it does not turn it into a doctor-approved prescription.",
            "تظل هذه معلومات أدخلها المريض. الاطلاع عليها لا يحوّلها إلى وصفة معتمدة من طبيب.",
          ),
          "blue",
        ) +
        (role === "patient" && !state.personalArchived
          ? link(
              "archive-personal",
              t("Archive this reminder", "أرشفة هذا التذكير"),
              "text-action quiet-action",
            )
          : "")
      );
    },
    footer: () =>
      role === "patient" && !state.personalArchived
        ? button(
            "edit-personal",
            t("Edit my reminder", "تعديل تذكيري"),
            "secondary",
          )
        : "",
  });
  add("archive-personal", {
    title: () => t("Archive reminder?", "أرشفة التذكير؟"),
    back: "personal",
    body: () =>
      card(
        "<h2>" +
          latin(personal().name) +
          "</h2><p>" +
          t(
            "Future reminders stop. The entry and its past confirmation record stay in your treatment history.",
            "تتوقف التذكيرات المقبلة، ويبقى الدواء وسجل تأكيداته السابقة في سجلك العلاجي.",
          ) +
          "</p>",
      ),
    footer: () =>
      button(
        "archive-personal",
        t("Archive reminder", "أرشفة التذكير"),
        "danger",
      ) +
      link("personal", t("Keep active", "الإبقاء عليه نشطًا"), "text-action"),
  });
  add("visit-new", {
    title: () => t("Record a visit", "تسجيل زيارة"),
    back: "record",
    body: () =>
      note(
        t(
          "Record a visit that already happened. This is not an appointment booking.",
          "سجّل زيارة حدثت بالفعل. هذا ليس حجز موعد.",
        ),
        "blue",
      ) +
      form(
        "visit",
        field(
          "date",
          t("Visit date", "تاريخ الزيارة"),
          "2026-10-18",
          "date",
          true,
          'max="2026-10-19"',
        ) +
          field(
            "doctor",
            t("Doctor name as known to you", "اسم الطبيب كما تعرفه"),
            "",
            "text",
            true,
          ) +
          field("place", t("Clinic · optional", "العيادة · اختياري")) +
          field(
            "notes",
            t("Reason or notes · optional", "السبب أو ملاحظات · اختياري"),
            "",
            "textarea",
          ) +
          select(
            "rx",
            t("Linked prescription · optional", "روشتة مرتبطة · اختياري"),
            [
              ["", t("No link", "دون ربط")],
              ...rxs().map((rx) => [rx.id, rx.id + " · " + rx.author]),
            ],
            "",
          ),
      ),
    footer: () => submit(t("Save visit record", "حفظ تسجيل الزيارة")),
  });
  add("visit-saved", {
    title: () => t("Visit recorded", "تم تسجيل الزيارة"),
    back: "record",
    body: () =>
      result(
        t("Added to your record", "أُضيفت لسجلك"),
        t(
          "It is labeled as a visit reported by you, not verified attendance or doctor approval.",
          "تظهر كزيارة أبلغت بها أنت، دون إثبات حضور موثّق أو اعتماد الطبيب.",
        ),
      ),
    footer: () =>
      link("record", t("Back to my record", "العودة لسجلي"), "primary"),
  });
  add("visit", {
    title: () => t("Visit details", "تفاصيل الزيارة"),
    back: "record",
    clinical: true,
    body: () => {
      const v = (state.visits || []).find(
        (v) => v.id === state.selectedVisit,
      ) || {
        date: "2026-10-18",
        doctor,
        place: t("Sample clinic", "عيادة تجريبية"),
        notes: t("Fictional follow-up", "متابعة تجريبية"),
        rx: "RX-1036",
      };
      return (
        card(
          badge(t("Reported by patient", "أبلغ بها المريض"), "amber") +
            "<h2>" +
            esc(v.doctor) +
            "</h2>" +
            facts([
              [t("Visit date", "تاريخ الزيارة"), latin(v.date)],
              [
                t("Place", "المكان"),
                esc(v.place || t("Not entered", "غير محدد")),
              ],
            ]) +
            "<p>" +
            esc(v.notes) +
            "</p>",
        ) +
        note(
          t(
            "Visit date is independent of the date the prescription was created.",
            "تاريخ الزيارة مستقل عن تاريخ إنشاء الروشتة.",
          ),
          "blue",
        ) +
        (v.rx
          ? link(
              "prescription",
              t("View linked prescription", "عرض الروشتة المرتبطة"),
              "secondary",
              'data-rx="' + esc(v.rx) + '"',
            )
          : "")
      );
    },
  });

  function ensureRx() {
    state.rxDraft ||= {
      start: "2026-10-19",
      end: "",
      diagnosis: "",
      medications: [makeDrug()],
      medicineIndex: 0,
    };
    return state.rxDraft;
  }
  add("rx-basics", {
    title: () => t("New prescription", "روشتة جديدة"),
    subtitle: () => patient,
    back: "patient",
    clinical: true,
    body: () => {
      const d = ensureRx();
      return (
        step(1, 3) +
        form(
          "rx-basics",
          field(
            "diagnosis",
            t("Diagnosis · optional", "التشخيص · اختياري"),
            d.diagnosis,
          ) +
            field(
              "start",
              t("Treatment starts", "بداية العلاج"),
              d.start,
              "date",
              true,
            ) +
            opt(
              t(
                "Treatment end date · optional",
                "تاريخ نهاية العلاج · اختياري",
              ),
              field("end", t("End date", "تاريخ النهاية"), d.end, "date"),
            ),
        )
      );
    },
    footer: () => submit(t("Next: medicine", "التالي: الدواء")),
  });
  add("rx-medicine", {
    title: () => t("Medicine and dose times", "الدواء ومواعيد جرعاته"),
    subtitle: () => patient,
    back: "rx-basics",
    clinical: true,
    body: () => {
      const d = ensureRx(),
        m = d.medications[d.medicineIndex];
      return (
        step(2, 3) +
        badge(
          t(
            "Medicine " + (d.medicineIndex + 1),
            "الدواء " + (d.medicineIndex + 1),
          ),
          "neutral",
        ) +
        form(
          "rx-medicine",
          field(
            "name",
            t("Medicine name", "اسم الدواء"),
            m.name,
            "text",
            true,
            'dir="auto"',
          ) +
            field(
              "dose",
              t("Prescribed dose", "الجرعة الموصوفة"),
              m.dose,
              "text",
              true,
              'dir="auto"',
            ) +
            field(
              "duration",
              t("Duration in days · optional", "المدة بالأيام · اختياري"),
              m.duration,
              "number",
              false,
              'min="1" max="3650" step="1"',
            ) +
            field(
              "instructions",
              t("Full instructions · optional", "التعليمات كاملة · اختياري"),
              m.instructions,
              "textarea",
              false,
              'dir="auto"',
            ) +
            '<hr class="subtle-rule"><h2>' +
            t("Dose times for this medicine", "مواعيد جرعات هذا الدواء") +
            "</h2>" +
            frequencyFields(m) +
            "<small>" +
            t(
              "Treatment time: Cairo · Africa/Cairo",
              "توقيت العلاج: القاهرة · Africa/Cairo",
            ) +
            "</small>" +
            (d.medications.length < 10
              ? '<button type="submit" name="intent" value="another" class="text-action">' +
                icon("plus") +
                t("Add another medicine", "إضافة دواء آخر") +
                "</button>"
              : ""),
        )
      );
    },
    footer: () => submit(t("Review prescription", "مراجعة الروشتة")),
  });
  add("rx-review", {
    title: () => t("Review prescription", "مراجعة الروشتة"),
    subtitle: () => patient,
    back: "rx-medicine",
    clinical: true,
    body: () => {
      const d = ensureRx();
      return (
        step(3, 3) +
        card(
          facts([
            [t("Patient", "المريض"), patient],
            [
              t("Diagnosis", "التشخيص"),
              esc(d.diagnosis || t("Not entered", "غير محدد")),
            ],
            [t("Starts", "البداية"), latin(d.start)],
            [
              t("Planned end", "النهاية الموصوفة"),
              d.end ? latin(d.end) : t("Not entered", "غير محددة"),
            ],
          ]),
        ) +
        d.medications
          .map((m, index) =>
            card(
              "<h2>" +
                latin(m.name) +
                "</h2><strong>" +
                esc(m.dose) +
                "</strong><p>" +
                schedule(m) +
                "</p>" +
                (m.duration
                  ? "<p>" +
                    t(
                      "Duration: " + esc(m.duration) + " days",
                      "المدة: " + esc(m.duration) + " أيام",
                    ) +
                    "</p>"
                  : "") +
                '<p class="instructions">' +
                esc(
                  m.instructions ||
                    t(
                      "No additional instructions entered.",
                      "لم تُدخل تعليمات إضافية.",
                    ),
                ) +
                "</p>" +
                button(
                  "edit-rx-medicine",
                  t("Edit medicine and times", "تعديل الدواء ومواعيده"),
                  "text-action",
                  'data-medicine-index="' + index + '"',
                ),
            ),
          )
          .join("") +
        note(
          t(
            "Check the patient, every medicine and all instructions before saving.",
            "راجع هوية المريض وكل دواء وتعليماته قبل الحفظ.",
          ),
          "blue",
        )
      );
    },
    footer: () => button("save-rx", t("Save prescription", "حفظ الروشتة")),
  });
  add("rx-saved", {
    title: () => t("Prescription saved", "تم حفظ الروشتة"),
    subtitle: () => patient,
    back: "patient",
    clinical: true,
    body: () =>
      result(
        t("Prescription is ready", "تم حفظ الروشتة"),
        t(
          "The fictional prescription was added to Layla’s record.",
          "أُضيفت الروشتة التجريبية لسجل ليلى.",
        ),
      ),
    footer: () =>
      link("prescription", t("View prescription", "عرض الروشتة"), "primary"),
  });
  add("rx-uncertain", {
    title: () => t("Save not confirmed", "لم يتأكد الحفظ"),
    subtitle: () => patient,
    back: "patient",
    clinical: true,
    body: () =>
      note(
        t(
          "The connection failed before saving was confirmed. Your draft is preserved. Retry this same operation instead of creating another prescription.",
          "انقطع الاتصال قبل تأكيد الحفظ. مسودتك محفوظة. أعد نفس المحاولة بدل إنشاء روشتة أخرى.",
        ),
      ) +
      card(
        "<h2>" +
          t("Draft preserved", "المسودة محفوظة") +
          "</h2><p>" +
          patient +
          "</p>",
      ),
    footer: () =>
      button("save-rx", t("Retry the same save", "إعادة نفس محاولة الحفظ")),
  });

  const profileBody = () =>
    facts([
      [
        t("Date of birth", "تاريخ الميلاد"),
        t("12 April 1969 · 57 years", "12 أبريل 1969 · 57 سنة"),
      ],
      [t("Sex", "الجنس"), t("Female", "أنثى")],
      [t("Blood type", "فصيلة الدم"), latin("O+")],
      [t("Source", "المصدر"), t("Entered by patient", "أدخلها المريض")],
    ]) +
    '<hr class="subtle-rule"><h2>' +
    t("Medical history", "التاريخ الطبي") +
    "</h2><p>" +
    esc(
      state.profile?.history ||
        t(
          "No medical history text has been entered.",
          "لم يُدخل تاريخ طبي نصّي.",
        ),
    ) +
    "</p><small>" +
    t(
      "Missing information does not mean no illness or allergies.",
      "غياب البيانات لا يعني عدم وجود أمراض أو حساسية.",
    ) +
    "</small>";
  add("patient-info", {
    title: () => t("Patient information", "معلومات المريض"),
    subtitle: () => patient,
    back: () => (role === "caregiver" ? "caregiver-patient" : "patient"),
    clinical: true,
    body: () => card(profileBody()),
  });
  add("profile", {
    title: () => t("My health information", "بياناتي الصحية"),
    back: "more",
    body: () =>
      form(
        "profile",
        field(
          "birth",
          t("Birth date · optional", "تاريخ الميلاد · اختياري"),
          state.profile?.birth || "1969-04-12",
          "date",
          false,
          'max="2026-10-19"',
        ) +
          select(
            "gender",
            t("Sex · optional", "الجنس · اختياري"),
            [
              ["", t("Not entered", "غير محدد")],
              ["female", t("Female", "أنثى")],
              ["male", t("Male", "ذكر")],
            ],
            state.profile?.gender || "female",
          ) +
          field(
            "blood",
            t("Blood type · optional", "فصيلة الدم · اختيارية"),
            state.profile?.blood || "O+",
          ) +
          field(
            "history",
            t("Medical history · optional", "التاريخ الطبي · اختياري"),
            state.profile?.history || "",
            "textarea",
          ) +
          opt(
            t("Emergency contact · optional", "جهة اتصال للطوارئ · اختياري"),
            field(
              "contactName",
              t("Contact name", "اسم جهة الاتصال"),
              state.profile?.contactName || "",
            ) +
              field(
                "contactPhone",
                t("Contact phone", "رقم الهاتف"),
                state.profile?.contactPhone || "",
                "tel",
              ),
          ),
      ),
    footer: () => submit(t("Save my information", "حفظ بياناتي")),
  });
  // All aggregations here use the complete fictional fixture, never a paginated API list.
  const reportPeriod = () =>
    reportPeriods.find((p) => p.id === state.reportPeriod) || reportPeriods[0];
  const reportEvents = () =>
    occurrencesInPeriod(reportOccurrences(state.dose), reportPeriod());
  const reportBack = () =>
    role === "caregiver"
      ? "caregiver-patient"
      : role === "doctor"
        ? "patient"
        : "record";
  const reportDate = (date) =>
    new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(date + "T12:00:00Z"));
  const reportDay = (date) =>
    new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(date + "T12:00:00Z"));
  const reportRange = () =>
    reportPeriod().from === reportPeriod().to
      ? reportDate(reportPeriod().to)
      : reportDate(reportPeriod().from) + " — " + reportDate(reportPeriod().to);
  const periodOptions = () =>
    reportPeriods.map((p) => [
      p.id,
      p.id === "today"
        ? t("Today · 19 October", "اليوم · 19 أكتوبر")
        : p.id === "week"
          ? t("13–19 October", "13–19 أكتوبر")
          : p.id === "previous"
            ? t("6–12 October", "6–12 أكتوبر")
            : p.id === "week3"
              ? t("29 September–5 October", "29 سبتمبر–5 أكتوبر")
              : t("22–28 September", "22–28 سبتمبر"),
    ]);
  const doseLabels = () => ({
    taken: t("Confirmed on time", "تأكيد في الموعد"),
    late: t("Confirmed late", "تأكيد متأخر"),
    missed: t("Intake unconfirmed", "لم يُؤكَّد تناولها"),
    skipped: t("Recorded as not taken", "سُجّل عدم تناولها"),
    pending: t("Awaiting status", "بانتظار التسجيل"),
    cancelled: t("Cancelled", "ملغاة"),
  });
  const doseHints = () => ({
    taken: t(
      "Accepted within the on-time window",
      "تأكيد مقبول ضمن مهلة الموعد",
    ),
    late: t("Accepted after the on-time window", "تأكيد مقبول بعد مهلة الموعد"),
    missed: t(
      "No accepted confirmation after the deadline",
      "انتهت مهلة التسجيل دون تأكيد مقبول",
    ),
    skipped: t(
      "The patient explicitly recorded not taking it",
      "المريض سجّل صراحةً أنه لم يتناولها",
    ),
  });
  const courseLabel = (course) =>
    latin(course.name) +
    " · " +
    (course.id === "RX-1019" ? t("1 tablet", "قرص واحد") : latin(course.dose));
  const courseDates = (course) =>
    t("Course: ", "فترة العلاج: ") +
    esc(reportDate(course.start)) +
    " — " +
    esc(reportDate(course.end));
  const courseAuthor = (course) =>
    course.author === "omar" ? doctor : previousDoctor;
  const reportFraction = (s) =>
    t(
      s.confirmed + " of " + s.evaluated + " recorded as taken",
      "سُجّل تناول " + s.confirmed + " من " + s.evaluated + " جرعات",
    );
  function reportSummary(events) {
    const s = summarize(events);
    return card(
      '<p class="eyebrow">' +
        t("Dose recording overview", "ملخص تسجيل الجرعات") +
        "</p>" +
        (s.evaluated
          ? "<h2 data-report-fraction>" +
            reportFraction(s) +
            '</h2><p class="report-percentage">' +
            latin(s.percentage + "%") +
            " <span>" +
            t("confirmed as taken", "نسبة تأكيد التناول") +
            "</span></p>"
          : "<h2 data-report-fraction>" +
            t("No doses to evaluate yet", "لا توجد جرعات قابلة للتقييم بعد") +
            "</h2><p>" +
            t(
              "No percentage is shown before evaluable records exist.",
              "تظهر النسبة بعد وجود جرعات قابلة للتقييم.",
            ) +
            "</p>") +
        '<dl class="report-status-list">' +
        ["taken", "late", "missed", "skipped"]
          .map(
            (status) =>
              '<div class="report-status ' +
              status +
              '"><dt><span class="report-status-mark" aria-hidden="true"></span>' +
              doseLabels()[status] +
              "</dt><dd>" +
              s[status] +
              "</dd></div>",
          )
          .join("") +
        "</dl>" +
        '<p class="report-exclusions">' +
        t(
          s.pending +
            " awaiting status · " +
            s.cancelled +
            " cancelled. Neither enters the percentage.",
          s.pending +
            " بانتظار التسجيل · " +
            s.cancelled +
            " ملغاة. لا تدخل في النسبة.",
        ) +
        "</p>",
      "report-overview",
    );
  }
  function reportKey() {
    return opt(
      t("How do I read this report?", "إزاي أقرأ التقرير؟"),
      '<dl class="report-legend">' +
        Object.entries(doseHints())
          .map(
            ([status, hint]) =>
              "<div><dt>" +
              doseLabels()[status] +
              "</dt><dd>" +
              hint +
              "</dd></div>",
          )
          .join("") +
        "</dl><p>" +
        t(
          "Confirmed = on time + late, divided by all evaluated doses. Awaiting status and cancelled doses are excluded. These records describe patient confirmations; they do not prove ingestion or treatment effectiveness.",
          "النسبة = التأكيدات في الموعد والمتأخرة ÷ الجرعات القابلة للتقييم. تُستبعد الجرعات بانتظار التسجيل والملغاة. السجل يعرض تأكيدات المريض؛ لا يثبت التناول الفعلي أو نجاح العلاج.",
        ) +
        "</p><p>" +
        t(
          "Pending can include future doses and doses still within their recording window. As-needed medicines have no expected timed doses. An empty period does not mean poor adherence.",
          "بانتظار التسجيل قد تعني موعدًا لم يأتِ أو جرعة ما زالت ضمن مهلة التسجيل. أدوية «عند الحاجة» ليس لها جرعات متوقعة بمواعيد. الفترة الخالية لا تعني ضعف الالتزام.",
        ) +
        "</p>",
    );
  }
  function reportCourseCards(events) {
    return (
      '<section class="stack" aria-labelledby="report-med-title"><h2 id="report-med-title">' +
      t("By medicine", "كل دواء لوحده") +
      '</h2><p class="muted">' +
      t(
        "Separate entries for each prescription course. Open one to see its doses.",
        "كل روشتة منفصلة للحفاظ على تاريخ العلاج. اضغط لعرض جرعاتها.",
      ) +
      '</p><div class="report-course-list">' +
      reportCourses
        .filter((c) => events.some((e) => e.course === c.id))
        .map((c) => {
          const s = summarize(events.filter((e) => e.course === c.id));
          return link(
            "dose-medicine",
            '<span class="report-course-head"><strong>' +
              courseLabel(c) +
              "</strong>" +
              icon("next", "chevron") +
              "</span><small>" +
              esc(courseAuthor(c)) +
              " · " +
              latin(c.id) +
              "</small><small>" +
              courseDates(c) +
              '</small><strong class="report-course-total">' +
              (s.evaluated
                ? reportFraction(s)
                : t(
                    "No doses to evaluate yet",
                    "لا توجد جرعات قابلة للتقييم بعد",
                  )) +
              "</strong>" +
              (s.evaluated
                ? '<span class="report-track" aria-hidden="true"><span style="width:' +
                  s.percentage +
                  '%"></span></span>'
                : "") +
              '<span class="report-course-counts">' +
              ["taken", "late", "missed", "skipped"]
                .map(
                  (status) =>
                    "<span>" +
                    doseLabels()[status] +
                    ": <b>" +
                    s[status] +
                    "</b></span>",
                )
                .join("") +
              "</span>" +
              (s.pending || s.cancelled
                ? "<small>" +
                  t(
                    s.pending + " awaiting · " + s.cancelled + " cancelled",
                    s.pending + " بانتظار التسجيل · " + s.cancelled + " ملغاة",
                  ) +
                  "</small>"
                : ""),
            "report-course",
            'data-report-course="' + c.id + '"',
          );
        })
        .join("") +
      "</div></section>"
    );
  }
  function reportDaily(events) {
    const dates = [...new Set(events.map((e) => e.date))].sort().reverse();
    return (
      '<section class="stack" aria-labelledby="report-days-title"><h2 id="report-days-title">' +
      t("Day by day", "يوم بيوم") +
      '</h2><div class="list">' +
      dates
        .map((date) => {
          const s = summarize(events.filter((e) => e.date === date));
          const description =
            (s.evaluated
              ? reportFraction(s)
              : t("No doses to evaluate", "لا جرعات قابلة للتقييم")) +
            " · " +
            ["late", "missed", "skipped", "pending", "cancelled"]
              .filter((status) => s[status])
              .map((status) => doseLabels()[status] + ": " + s[status])
              .join(" · ");
          return row(
            "dose-day",
            esc(reportDay(date)),
            esc(description),
            "today",
            'data-report-day="' + date + '"',
          );
        })
        .join("") +
      "</div></section>"
    );
  }
  function reportDoseRow(e) {
    const c = reportCourses.find((c) => c.id === e.course);
    return (
      '<article class="report-dose" data-dose-status="' +
      e.status +
      '"><div class="report-dose-top"><strong>' +
      latin(e.time) +
      "</strong>" +
      badge(
        doseLabels()[e.status],
        e.status === "taken"
          ? "success"
          : e.status === "late" || e.status === "missed"
            ? "amber"
            : "neutral",
      ) +
      "</div><h3>" +
      courseLabel(c) +
      "</h3><p>" +
      esc(reportDay(e.date)) +
      "</p>" +
      (e.takenAt
        ? "<p>" +
          t("Taken at ", "وقت التناول المسجّل: ") +
          latin(e.takenAt) +
          (e.status === "late"
            ? " · " +
              t("after scheduled time by ", "بعد الموعد بـ ") +
              (Number(e.takenAt.slice(0, 2)) * 60 +
                Number(e.takenAt.slice(3)) -
                (Number(e.time.slice(0, 2)) * 60 + Number(e.time.slice(3)))) +
              t(" min", " دقيقة")
            : "") +
          "</p>"
        : "<p>" +
          (e.status === "missed"
            ? doseHints().missed
            : e.status === "skipped"
              ? doseHints().skipped
              : e.status === "cancelled"
                ? t(
                    "Excluded from the percentage. No cancellation reason recorded.",
                    "لا تدخل في النسبة. سبب الإلغاء غير مسجّل.",
                  )
                : t(
                    "Not evaluated yet; no accepted confirmation.",
                    "لم تُقيّم بعد؛ لا تأكيد مقبول للتناول.",
                  )) +
          "</p>") +
      "<small>" +
      esc(courseAuthor(c)) +
      " · " +
      latin(c.id) +
      "</small>" +
      link(
        "prescription",
        t("View source prescription", "عرض الروشتة الأصلية"),
        "text-action",
        'data-rx="' + c.id + '"',
      ) +
      "</article>"
    );
  }
  function reportBody(mode = "normal") {
    const events = reportEvents();
    const intro =
      '<div class="report-period">' +
      select(
        "reportPeriod",
        t("Report period", "فترة التقرير"),
        periodOptions(),
        reportPeriod().id,
      ) +
      "<p>" +
      esc(reportRange()) +
      "</p><small>" +
      t(
        "Cairo time · scheduled doses and confirmations",
        "توقيت القاهرة · مواعيد الجرعات وتأكيدات المريض",
      ) +
      "</small></div>";
    if (mode === "loading")
      return (
        intro +
        '<p role="status">' +
        t("Loading this patient’s report…", "جارٍ تحميل تقرير المريض…") +
        '</p><div class="skeleton" aria-hidden="true"></div>'
      );
    if (mode === "error")
      return (
        intro +
        result(
          t("Report could not load", "تعذّر تحميل التقرير"),
          t(
            "No percentage or zero result is shown. Please try again.",
            "لن نعرض نسبة أو نتيجة صفرية. حاول مرة أخرى.",
          ),
          "wifi",
        ) +
        link("dose-history", t("Try again", "المحاولة مجددًا"), "primary")
      );
    return (
      intro +
      reportSummary(events) +
      (state.dose === "queued"
        ? note(
            t(
              "Today’s offline confirmation is not included until the server accepts it.",
              "تأكيد اليوم المحفوظ دون اتصال لم يُضم للتقرير حتى يقبله الخادم.",
            ),
          )
        : "") +
      (mode === "partial"
        ? note(
            t(
              "The period summary is complete, but only " +
                Math.min(4, events.length) +
                " of " +
                events.length +
                " dose details loaded. Medicine and daily summaries are unavailable until the details are complete.",
              "ملخص الفترة كامل، لكن تفاصيل " +
                Math.min(4, events.length) +
                " من " +
                events.length +
                " جرعة فقط اتحمّلت. تقسيم الأدوية والأيام غير متاح حتى تكتمل التفاصيل.",
            ),
          ) +
          '<div class="report-dose-list">' +
          events.slice(0, 4).map(reportDoseRow).join("") +
          "</div>" +
          link(
            "dose-history",
            t("Retry full details", "إعادة تحميل التفاصيل"),
            "secondary",
          )
        : events.length
          ? reportCourseCards(events) + reportDaily(events)
          : note(
              t(
                "No planned dose records for this period. Choose another period; this does not mean the patient missed treatment.",
                "لا توجد جرعات مخططة مسجّلة في الفترة دي. اختار فترة أخرى؛ ده لا يعني إن المريض أهمل علاجه.",
              ),
            )) +
      reportKey() +
      '<p class="source-line">' +
      t(
        "Dose details cover the latest 28 days. Earlier prescriptions remain in the treatment record.",
        "تفاصيل الجرعات لآخر 28 يومًا. الروشتات الأقدم موجودة في السجل العلاجي.",
      ) +
      "</p>"
    );
  }
  add("dose-history", {
    title: () => t("Dose follow-up", "متابعة الجرعات"),
    subtitle: () => patient,
    back: reportBack,
    clinical: true,
    body: () => reportBody(),
  });
  for (const [route, mode] of [
    ["dose-loading", "loading"],
    ["dose-error", "error"],
    ["dose-partial", "partial"],
  ])
    add(route, {
      title: () => t("Dose follow-up", "متابعة الجرعات"),
      subtitle: () => patient,
      back: reportBack,
      clinical: true,
      body: () => reportBody(mode),
    });
  for (const view of ["day", "medicine"])
    add("dose-" + view, {
      title: () =>
        view === "day"
          ? reportDay(state.reportDay || reportPeriod().to)
          : t("Medicine doses", "جرعات الدواء"),
      subtitle: () => patient,
      back: "dose-history",
      clinical: true,
      body: () => {
        const all = reportEvents();
        const events = all.filter((e) =>
          view === "day"
            ? e.date === (state.reportDay || reportPeriod().to)
            : e.course === (state.reportCourse || "RX-1024"),
        );
        const course = reportCourses.find(
          (c) => c.id === (state.reportCourse || "RX-1024"),
        );
        const selectedStatus = Object.hasOwn(doseLabels(), state.reportStatus)
          ? state.reportStatus
          : "all";
        const filtered = events
          .filter(
            (e) => selectedStatus === "all" || e.status === selectedStatus,
          )
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) || a.time.localeCompare(b.time),
          );
        return (
          '<p class="eyebrow">' +
          esc(reportRange()) +
          " · " +
          t("Cairo time", "توقيت القاهرة") +
          "</p>" +
          (view === "medicine"
            ? card(
                "<h2>" +
                  courseLabel(course) +
                  "</h2><p>" +
                  esc(courseAuthor(course)) +
                  " · " +
                  latin(course.id) +
                  "</p><p>" +
                  courseDates(course) +
                  "</p>",
              )
            : "") +
          reportSummary(events) +
          select(
            "reportStatus",
            t("Show doses", "عرض الجرعات"),
            [
              ["all", t("All statuses", "كل الحالات")],
              ...Object.entries(doseLabels()),
            ],
            selectedStatus,
          ) +
          '<p class="muted" role="status" data-report-visible>' +
          t(
            filtered.length + " dose details shown",
            "عدد الجرعات المعروضة: " + filtered.length,
          ) +
          "</p>" +
          (filtered.length
            ? '<div class="report-dose-list">' +
              filtered.map(reportDoseRow).join("") +
              "</div>"
            : note(
                t(
                  "No doses match this filter. The summary above still covers all statuses.",
                  "لا توجد جرعات مطابقة للاختيار. الملخص أعلاه يشمل كل الحالات.",
                ),
              )) +
          reportKey()
        );
      },
    });

  add("care", {
    title: () => t("Doctors and family", "الأطباء والعائلة"),
    back: "more",
    body: () => {
      const connectionRow = (id, name) =>
        row(
          "connection",
          name,
          state.revoked?.[id]
            ? t("Sharing stopped", "توقفت المشاركة")
            : t("Sharing accepted", "المشاركة مقبولة"),
          "person",
          'data-connection="' + id + '"',
        );
      return (
        link(
          "share-id",
          icon("person") + t("Share my patient ID", "مشاركة رقم المريض"),
          "secondary",
        ) +
        '<section class="stack"><h2>' +
        t("Doctors", "الأطباء") +
        '</h2><div class="list">' +
        (!state.requestDecision
          ? row(
              "care-request",
              t("Dr. Maha Samir", "د. مها سمير"),
              t("New access request", "طلب وصول جديد"),
              "person",
            )
          : state.requestDecision === "allow"
            ? connectionRow("maha", t("Dr. Maha Samir", "د. مها سمير"))
            : "") +
        connectionRow("omar", doctor) +
        connectionRow("hala", previousDoctor) +
        '</div></section><section class="stack"><h2>' +
        t("Family", "العائلة") +
        '</h2><div class="list">' +
        row(
          "family",
          t("Sara Hassan", "سارة حسن"),
          state.familyRevoked
            ? t("Sharing stopped", "توقفت المشاركة")
            : t("Read-only access", "للعرض فقط"),
          "people",
        ) +
        "</div></section>"
      );
    },
  });
  add("care-request", {
    title: () => t("Doctor access request", "طلب مشاركة مع طبيب"),
    back: "care",
    body: () =>
      card(
        '<div class="patient-summary"><span class="avatar rose">' +
          t("M", "م") +
          "</span><span><h2>" +
          t("Dr. Maha Samir", "د. مها سمير") +
          "</h2><small>" +
          t(
            "Approved doctor in this fictional example",
            "طبيبة معتمدة في المثال التجريبي",
          ) +
          "</small></span></div><p>" +
          t(
            "Allow this doctor to read your profile, prescriptions and dose records, and prescribe treatment?",
            "تسمح لهذه الطبيبة بقراءة بياناتك وروشتاتك وسجل جرعاتك وكتابة علاج لك؟",
          ) +
          "</p><small>" +
          t(
            "The doctor cannot record doses for you. You can stop sharing later.",
            "لا يمكن للطبيبة تسجيل تناول الجرعات بدلًا منك. تقدر توقف المشاركة لاحقًا.",
          ) +
          "</small>",
      ),
    footer: () =>
      button("allow", t("Allow this doctor", "السماح للطبيبة")) +
      button("decline", t("Decline request", "رفض الطلب"), "secondary"),
  });
  add("connection", {
    title: () => t("Doctor sharing", "المشاركة مع الطبيب"),
    back: "care",
    body: () =>
      card(
        "<h2>" +
          connectionName() +
          "</h2>" +
          badge(
            sharingRevoked()
              ? t("Sharing stopped", "توقفت المشاركة")
              : t("Sharing accepted", "المشاركة مقبولة"),
            sharingRevoked() ? "neutral" : "success",
          ) +
          "<p>" +
          t(
            "Your existing prescriptions remain in your record if sharing ends.",
            "تبقى روشتاتك السابقة في سجلك عند إيقاف المشاركة.",
          ) +
          "</p>",
      ) +
      (!sharingRevoked()
        ? link(
            "revoke",
            t("Stop sharing with this doctor", "إيقاف المشاركة مع هذا الطبيب"),
            "text-action quiet-action",
          )
        : ""),
  });
  add("revoke", {
    title: () => t("Stop sharing?", "إيقاف المشاركة؟"),
    back: "connection",
    body: () =>
      card(
        "<h2>" +
          connectionName() +
          "</h2><p>" +
          t(
            "This doctor loses access to your shared record and cannot issue new treatment through this connection. Existing prescriptions stay in your account.",
            "يفقد الطبيب الوصول لسجلك المشترك، ولا يستطيع كتابة علاج جديد عبر هذا الاتصال. تبقى الروشتات السابقة في حسابك.",
          ) +
          "</p>",
      ),
    footer: () =>
      button("revoke", t("Stop sharing", "إيقاف المشاركة"), "danger") +
      link(
        "connection",
        t("Keep sharing", "الإبقاء على المشاركة"),
        "text-action",
      ),
  });
  add("family", {
    title: () => t("Family sharing", "المشاركة مع العائلة"),
    back: "care",
    body: () =>
      card(
        "<h2>" +
          t("Sara Hassan", "سارة حسن") +
          "</h2>" +
          badge(
            state.familyRevoked
              ? t("Sharing stopped", "توقفت المشاركة")
              : t("Read only", "للعرض فقط"),
            "neutral",
          ) +
          "<p>" +
          t(
            "Family access cannot change treatment or confirm doses for you.",
            "وصول العائلة لا يسمح بتعديل العلاج أو تسجيل الجرعات بدلًا منك.",
          ) +
          "</p>",
      ) +
      (!state.familyRevoked
        ? card(
            "<h2>" +
              t("Unconfirmed-dose alerts", "تنبيهات الجرعات غير المؤكدة") +
              "</h2><p>" +
              t(
                "A separate permission. Off unless you choose to allow it.",
                "إذن منفصل، ويتوقف ما لم تسمح به أنت.",
              ) +
              "</p>" +
              button(
                "toggle-alerts",
                state.alertPermission
                  ? t("Alerts allowed", "التنبيهات مسموحة")
                  : t("Alerts off", "التنبيهات متوقفة"),
                "secondary",
                'aria-pressed="' + !!state.alertPermission + '"',
              ),
          ) +
          link(
            "family-revoke",
            t("Stop family sharing", "إيقاف المشاركة مع المرافق"),
            "text-action quiet-action",
          )
        : ""),
  });
  add("family-revoke", {
    title: () => t("Stop family sharing?", "إيقاف مشاركة المرافق؟"),
    back: "family",
    body: () =>
      card(
        "<h2>" +
          t("Sara Hassan", "سارة حسن") +
          "</h2><p>" +
          t(
            "Sara loses access to shared information and unconfirmed-dose alerts. Your treatment remains in your account.",
            "تفقد سارة الوصول للمعلومات المشتركة وتنبيهات الجرعات غير المؤكدة. يبقى علاجك في حسابك.",
          ) +
          "</p>",
      ),
    footer: () =>
      button("revoke-family", t("Stop sharing", "إيقاف المشاركة"), "danger") +
      link("family", t("Keep sharing", "الإبقاء على المشاركة")),
  });
  add("share-id", {
    title: () => t("Share my patient ID", "مشاركة رقم المريض"),
    back: "care",
    body: () =>
      "<p>" +
      t(
        "Share this ID with your doctor or caregiver. Sharing the ID alone does not grant access; you must accept the request.",
        "شارك الرقم مع طبيبك أو المرافق. مشاركة الرقم وحدها لا تمنح الوصول؛ لازم توافق على الطلب.",
      ) +
      '</p><div class="big-id">00000000-0000-4000-8000-000000000001</div>',
    footer: () => button("copy-id", t("Copy sample ID", "نسخ الرقم التجريبي")),
  });
  add("request-access", {
    title: () => t("Add a patient", "إضافة مريض"),
    back: () => (role === "caregiver" ? "caregiver-home" : "patients"),
    body: () =>
      '<p class="muted">' +
      t(
        "Enter the ID shared by the patient. Their records stay private until they accept.",
        "أدخل الرقم الذي شاركه المريض. يظل سجله خاصًا حتى يوافق.",
      ) +
      "</p>" +
      form(
        "request-access",
        field(
          "patientId",
          t("Patient ID", "رقم المريض"),
          state.accessDraft?.patientId || "",
          "text",
          true,
          'dir="ltr" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="patient-id-help"',
        ) +
          '<p id="patient-id-help" class="muted">' +
          t(
            "Ask the patient to open My space → Doctors and family → Share my patient ID. Paste the complete ID here.",
            "اطلب من المريض فتح: حسابي ← الأطباء والعائلة ← مشاركة رقم المريض. انسخ الرقم كاملًا هنا.",
          ) +
          "</p>" +
          (role === "caregiver"
            ? select(
                "relationType",
                t("Your relationship", "صفتك بالنسبة للمريض"),
                [
                  ["family", t("Family member", "فرد من العائلة")],
                  ["nurse", t("Nurse", "تمريض")],
                  ["other", t("Other caregiver", "مرافق آخر")],
                ],
                state.accessDraft?.relationType || "family",
              ) +
              note(
                t(
                  "After approval you can view shared records. Only the patient records doses. Alert permission is separate.",
                  "بعد الموافقة تقدر تطّلع على السجل المشترك. المريض وحده يسجّل الجرعات، والتنبيهات تحتاج إذنًا منفصلًا.",
                ),
              )
            : ""),
      ),
    footer: () => submit(t("Send access request", "إرسال طلب المشاركة")),
  });
  add("requests", {
    title: () => t("Access requests", "طلبات المشاركة"),
    back: () => (role === "caregiver" ? "caregiver-home" : "patients"),
    body: () => {
      const requests = state.accessRequests || [];
      return requests.length
        ? note(
            t(
              "Waiting for the patient’s approval. Their name and records stay private until they accept.",
              "بانتظار موافقة المريض. اسمه وسجله يظلان خاصّين حتى يوافق.",
            ),
          ) +
            '<div class="stack">' +
            requests
              .map((request) =>
                card(
                  badge(
                    t("Waiting for approval", "بانتظار الموافقة"),
                    "amber",
                  ) +
                    "<h2>" +
                    t("Request to patient ID", "طلب لرقم المريض") +
                    '</h2><p class="request-id">' +
                    latin(request.patientId) +
                    "</p><p>" +
                    t(
                      "No record access yet",
                      "لا توجد صلاحية للاطلاع على السجل بعد",
                    ) +
                    "</p>",
                ),
              )
              .join("") +
            "</div>"
        : result(
            t("No pending requests", "لا طلبات معلّقة"),
            t(
              "Add a patient using the ID they share with you. Records become available only after their approval.",
              "أضف مريضًا بالرقم الذي يشاركه معك. تتاح بياناته بعد موافقته فقط.",
            ),
            "shield",
          );
    },
    footer: () =>
      link(
        "request-access",
        icon("plus") + t("Add a patient", "إضافة مريض"),
        "primary",
      ),
  });

  add("settings", {
    title: () => t("Settings", "الإعدادات"),
    back: () =>
      role === "doctor"
        ? "doctor-more"
        : role === "caregiver"
          ? "caregiver-more"
          : "more",
    body: () =>
      '<div class="list">' +
      row(
        "language",
        t("Language and text", "اللغة وحجم الخط"),
        "",
        "settings",
      ) +
      (role === "patient"
        ? row(
            "reminders",
            t("Medicine reminders", "تذكيرات الدواء"),
            "",
            "clock",
          )
        : "") +
      row("account", t("My account", "بيانات الحساب"), "", "person") +
      row(
        "security",
        t("Security and privacy", "الأمان والخصوصية"),
        "",
        "shield",
      ) +
      "</div>" +
      (role === "patient"
        ? opt(
            t("Optional smart box", "الصندوق الذكي الاختياري"),
            "<p>" +
              t(
                "The app also works without a smart box.",
                "التطبيق يعمل أيضًا دون صندوق ذكي.",
              ) +
              "</p>" +
              link(
                "box",
                t("Set up my smart box", "إعداد الصندوق"),
                "secondary",
              ),
          )
        : ""),
  });
  add("language", {
    title: () => t("Language and text", "اللغة وحجم الخط"),
    back: "settings",
    body: () =>
      '<div class="list">' +
      button("language-ar", "العربية", "list-row", 'lang="ar"') +
      button("language-en", "English", "list-row", 'lang="en"') +
      "</div>" +
      card(
        "<h2>" +
          t("Text size", "حجم الخط") +
          "</h2><p>" +
          t(
            "Allow text to grow without cutting off medicine instructions.",
            "كبّر الخط دون قص تعليمات الدواء.",
          ) +
          "</p>" +
          button(
            "large",
            state.large
              ? t("Use standard text", "استخدام الخط المعتاد")
              : t("Use larger text", "استخدام خط أكبر"),
            "secondary",
            'aria-pressed="' + !!state.large + '"',
          ),
      ),
  });
  add("reminders", {
    title: () => t("Medicine reminders", "تذكيرات الدواء"),
    back: "settings",
    body: () =>
      card(
        "<h2>" +
          t("Reminders on this phone", "التذكيرات على هذا الهاتف") +
          "</h2><p>" +
          t(
            "Choose reminders after reviewing your treatment times. Delivery needs system permission and a configured reminder mode.",
            "فعّل التذكيرات بعد مراجعة مواعيد علاجك. وصولها يحتاج إذن النظام ووضع تذكير مُعدّ.",
          ) +
          "</p>" +
          button(
            "reminders",
            state.reminders
              ? t("Preview: reminders enabled", "المعاينة: التذكيرات مفعّلة")
              : t("Enable reminders", "تفعيل التذكيرات"),
            "secondary",
            'aria-pressed="' + !!state.reminders + '"',
          ),
      ) +
      note(
        t(
          "No real phone permission is requested in this browser prototype.",
          "لا يطلب نموذج المتصفح إذنًا فعليًا من الهاتف.",
        ),
        "blue",
      ),
  });
  add("account", {
    title: () => t("My account", "بيانات الحساب"),
    back: "settings",
    body: () =>
      card(
        facts([
          [
            t("Name", "الاسم"),
            role === "doctor"
              ? doctor
              : role === "caregiver"
                ? t("Sara Hassan", "سارة حسن")
                : patient,
          ],
          [t("Email", "البريد"), latin("example@example.test")],
          [
            t("Email status", "حالة البريد"),
            t("Verified · fictional account", "مؤكّد · حساب تجريبي"),
          ],
        ]),
      ) +
      link(
        "signin",
        t("Sign out of the preview", "تسجيل الخروج من المعاينة"),
        "secondary",
      ),
  });
  add("security", {
    title: () => t("Security and privacy", "الأمان والخصوصية"),
    back: "settings",
    body: () =>
      '<div class="list">' +
      row("password", t("Change password", "تغيير كلمة المرور"), "", "shield") +
      row("sessions", t("Active sessions", "الجلسات النشطة"), "", "person") +
      row(
        "privacy",
        t("Privacy and sharing", "الخصوصية والمشاركة"),
        "",
        "file",
      ) +
      row(
        "delete-account",
        t("Delete my account", "حذف حسابي"),
        "",
        "settings",
      ) +
      "</div>",
  });
  add("password", {
    title: () => t("Change password", "تغيير كلمة المرور"),
    back: "security",
    body: () =>
      form(
        "password",
        field(
          "password",
          t("New password", "كلمة المرور الجديدة"),
          "",
          "password",
          true,
          'minlength="8" autocomplete="new-password"',
        ) +
          field(
            "repeat",
            t("Repeat password", "تأكيد كلمة المرور"),
            "",
            "password",
            true,
            'minlength="8" autocomplete="new-password"',
          ),
      ),
    footer: () => submit(t("Save new password", "حفظ كلمة المرور")),
  });
  add("sessions", {
    title: () => t("Sessions", "الجلسات"),
    back: "security",
    body: () =>
      card(
        "<h2>" +
          t("Current session", "الجلسة الحالية") +
          "</h2><p>" +
          t("Signed in 19 October · 09:00.", "بدء الجلسة 19 أكتوبر · 09:00.") +
          "</p><small>" +
          t(
            "No device identity is inferred from a session timestamp.",
            "لا يُستنتج نوع الجهاز من وقت الجلسة.",
          ) +
          "</small>",
      ) +
      link(
        "signin",
        t("Sign out of all sessions", "تسجيل الخروج من كل الجلسات"),
        "secondary",
      ),
  });
  add("privacy", {
    title: () => t("Privacy and sharing", "الخصوصية والمشاركة"),
    back: "security",
    body: () =>
      card(
        "<h2>" +
          t("You choose who has access", "أنت تختار من يطّلع على سجلك") +
          "</h2><p>" +
          t(
            "Doctors and family can see shared information only after your acceptance. Family access stays read-only.",
            "يطلع الطبيب أو المرافق على المعلومات المشتركة بعد موافقتك. يظل وصول العائلة للعرض فقط.",
          ) +
          "</p>",
      ) +
      (role === "patient"
        ? link("care", t("Review my sharing", "مراجعة المشاركة"), "secondary")
        : ""),
  });
  add("delete-account", {
    title: () => t("Delete my account", "حذف حسابي"),
    back: "security",
    body: () =>
      note(
        t(
          "Account deletion is different from archiving a medicine. Continue to the email confirmation process to review deletion.",
          "حذف الحساب مختلف عن أرشفة دواء. تبدأ العملية برابط تأكيد في البريد لمراجعة الحذف.",
        ),
      ) +
      button(
        "delete-email",
        t("Request confirmation email", "طلب رسالة تأكيد"),
        "secondary",
      ),
  });
  add("help", {
    title: () => t("Help", "المساعدة"),
    back: () =>
      role === "doctor"
        ? "doctor-more"
        : role === "caregiver"
          ? "caregiver-more"
          : "more",
    body: () =>
      opt(
        t("How do I record a dose?", "كيف أسجّل تناول الجرعة؟"),
        "<p>" +
          t(
            "Open Today and choose “I took this dose” after actually taking the displayed medicine. Each medicine has its own record.",
            "افتح اليوم واضغط «أخذت الجرعة» بعد تناول الدواء الظاهر بالفعل. لكل دواء تأكيد مستقل.",
          ) +
          "</p>",
      ) +
      opt(
        t("What does “waiting to sync” mean?", "ما معنى بانتظار الإرسال؟"),
        "<p>" +
          t(
            "The confirmation is stored on the phone and still needs server acceptance. It is not a reason to take another dose.",
            "التأكيد محفوظ على الهاتف ويحتاج قبول الخادم. هذا ليس سببًا لتناول جرعة أخرى.",
          ) +
          "</p>",
      ) +
      opt(
        t(
          "Can a doctor see older prescriptions?",
          "هل يرى الطبيب الروشتات السابقة؟",
        ),
        "<p>" +
          t(
            "With accepted sharing, the doctor can read prescriptions recorded in this service, including previous doctors’ prescriptions.",
            "بعد قبول المشاركة، يمكن للطبيب الاطلاع على الروشتات المسجّلة داخل التطبيق، بما فيها وصفات الأطباء السابقين.",
          ) +
          "</p>",
      ) +
      opt(
        t("Does this provide emergency care?", "هل التطبيق خدمة طوارئ؟"),
        "<p>" +
          t(
            "This app records treatment and confirmations. It does not provide emergency monitoring or dispatch.",
            "التطبيق ينظّم العلاج وتأكيدات الجرعات، ولا يقدم مراقبة طوارئ أو إرسال مساعدة.",
          ) +
          "</p>",
      ),
  });
  add("notifications", {
    title: () => t("Notifications", "الإشعارات"),
    back: () => root(),
    body: () =>
      card(
        badge(t("New request", "طلب جديد")) +
          "<h2>" +
          t("A doctor requested access", "طبيبة طلبت المشاركة") +
          "</h2><p>" +
          t(
            "Dr. Maha Samir would like to access your treatment record.",
            "د. مها سمير تطلب الاطلاع على سجلك العلاجي.",
          ) +
          "</p>" +
          link(
            "care-request",
            t("Review request", "مراجعة الطلب"),
            "secondary",
          ),
      ),
  });
  add("doctor-more", {
    title: () => t("My space", "حسابي"),
    root: true,
    body: () =>
      '<div class="patient-summary"><span class="avatar">' +
      t("O", "ع") +
      "</span><span><h2>" +
      doctor +
      "</h2><small>" +
      t("Approved doctor · fictional account", "طبيب معتمد · حساب تجريبي") +
      '</small></span></div><div class="list">' +
      row("account", t("Professional account", "الحساب المهني"), "", "person") +
      row("requests", t("Access requests", "طلبات المشاركة"), "", "people") +
      row("settings", t("Settings", "الإعدادات"), "", "settings") +
      row("help", t("Help", "المساعدة"), "", "help") +
      "</div>",
  });
  add("caregiver-home", {
    title: () => t("My patients", "المرضى"),
    subtitle: () => t("Sara Hassan", "سارة حسن"),
    root: true,
    body: () =>
      '<p class="muted">' +
      t(
        "Follow up with people who have approved sharing with you.",
        "تابع الأشخاص الذين وافقوا على مشاركة سجلهم معك.",
      ) +
      "</p><h2>" +
      t("Shared with me", "المشاركون معي") +
      '</h2><div class="list">' +
      row(
        "caregiver-patient",
        patient,
        t("Sharing accepted · view only", "المشاركة مقبولة · للعرض فقط"),
        "person",
      ) +
      "</div>" +
      row(
        "requests",
        t("Access requests", "طلبات المشاركة"),
        (state.accessRequests || []).length
          ? t(
              state.accessRequests.length + " waiting for approval",
              state.accessRequests.length + " بانتظار الموافقة",
            )
          : t(
              "Track requests awaiting approval",
              "متابعة الطلبات بانتظار الموافقة",
            ),
        "shield",
      ),
    footer: () =>
      link(
        "request-access",
        icon("plus") + t("Add a patient", "إضافة مريض"),
        "primary",
      ),
  });
  add("caregiver-patient", {
    title: () => patient,
    subtitle: () => t("Shared view · read only", "عرض مشترك · للقراءة فقط"),
    back: "caregiver-home",
    clinical: true,
    body: () =>
      note(
        t(
          "Only Layla can record her dose. Viewing this record does not confirm intake.",
          "ليلى وحدها تسجّل تناول جرعتها. الاطلاع على السجل لا يؤكد التناول.",
        ),
        "blue",
      ) +
      card(
        "<h2>" +
          t("08:00 dose", "جرعة 08:00") +
          "</h2><p>" +
          latin("Samplecillin · 500 mg") +
          "</p>" +
          badge(t("Intake not confirmed", "لم يُؤكّد تناولها"), "amber"),
      ) +
      '<div class="list">' +
      row(
        "record",
        t("Shared treatment record", "السجل العلاجي المشترك"),
        "",
        "file",
      ) +
      row("dose-history", t("Dose follow-up", "متابعة الجرعات"), "", "clock") +
      "</div>",
  });
  add("alerts", {
    title: () => t("Alerts", "التنبيهات"),
    root: true,
    body: () =>
      result(
        t("No alerts to display", "لا تنبيهات للعرض"),
        t(
          "Unconfirmed-dose alerts require the patient’s separate permission. Read-only sharing alone does not enable them.",
          "تحتاج تنبيهات الجرعات غير المؤكدة إلى إذن منفصل من المريض. المشاركة للعرض وحدها لا تفعّلها.",
        ),
        "bell",
      ),
  });
  add("caregiver-more", {
    title: () => t("My space", "حسابي"),
    root: true,
    body: () =>
      '<div class="list">' +
      row("account", t("My account", "بيانات الحساب"), "", "person") +
      row("requests", t("Access requests", "طلبات المشاركة"), "", "people") +
      row("settings", t("Settings", "الإعدادات"), "", "settings") +
      row("help", t("Help", "المساعدة"), "", "help") +
      "</div>",
  });
  add("box", {
    title: () => t("Smart box", "الصندوق الذكي"),
    back: "settings",
    body: () =>
      result(
        t("An optional companion", "إضافة اختيارية"),
        t(
          "The app works without a box. Pair your own device to manage its physical compartments.",
          "التطبيق يعمل دون صندوق. اربط جهازك لإدارة أقسامه الفعلية.",
        ),
        "box",
      ) +
      form(
        "pair-box",
        field(
          "ticket",
          t("22-character pairing code", "رمز الاقتران من 22 حرفًا"),
          "",
          "text",
          true,
          'minlength="22" maxlength="22" dir="ltr"',
        ),
      ),
    footer: () => submit(t("Pair my box", "ربط الصندوق")),
  });
  add("box-slots", {
    title: () => t("Box compartments", "أقسام الصندوق"),
    back: "box",
    body: () =>
      badge(
        t(
          "Fictional paired box · 3 physical slots",
          "صندوق تجريبي مرتبط · 3 أقسام فعلية",
        ),
        "neutral",
      ) +
      '<div class="list">' +
      row(
        "box-slot",
        t("Compartment 1", "القسم 1"),
        "Samplecillin · 500 mg",
        "box",
        'data-slot="1"',
      ) +
      row(
        "box-slot",
        t("Compartment 2", "القسم 2"),
        t("Not assigned", "غير معيّن"),
        "box",
        'data-slot="2"',
      ) +
      row(
        "box-slot",
        t("Compartment 3", "القسم 3"),
        t("Not assigned", "غير معيّن"),
        "box",
        'data-slot="3"',
      ) +
      "</div>",
  });
  add("box-slot", {
    title: () => t("Physical compartment", "القسم الفعلي"),
    back: "box-slots",
    body: () =>
      card(
        "<h2>" +
          t(
            "Compartment " + (state.selectedSlot || 1),
            "القسم " + (state.selectedSlot || 1),
          ) +
          "</h2><p>" +
          ((state.selectedSlot || 1) === 1
            ? latin("Samplecillin · 500 mg")
            : t("Not assigned", "غير معيّن")) +
          "</p><small>" +
          t(
            "Use the physical slot number. Do not renumber slots in the app.",
            "استخدم رقم القسم الفعلي. لا تُعد ترقيم الأقسام داخل التطبيق.",
          ) +
          "</small>",
      ) +
      note(
        t(
          "Opening a compartment is not proof the medicine was swallowed. No hardware action runs in this prototype.",
          "فتح القسم ليس دليلًا على ابتلاع الدواء. لا ينفّذ هذا النموذج أي أمر على جهاز فعلي.",
        ),
        "blue",
      ),
  });
  add("signin", {
    title: () => t("Welcome back", "أهلًا بعودتك"),
    body: () =>
      '<p class="muted">' +
      t(
        "Sign in to your Dawak account.",
        "ادخل لحسابك في دواك.",
      ) +
      "</p>" +
      note(
        t(
          "Design preview: use fictional information only.",
          "معاينة تصميم: استخدم بيانات تجريبية فقط.",
        ),
        "blue",
      ) +
      form(
        "signin",
        field(
          "email",
          t("Email", "البريد الإلكتروني"),
          "",
          "email",
          true,
          'autocomplete="username" dir="ltr"',
        ) +
          field(
            "password",
            t("Password", "كلمة المرور"),
            "",
            "password",
            true,
            'autocomplete="current-password"',
          ),
      ) +
      link("forgot", t("Forgot password?", "نسيت كلمة المرور؟")) +
      link("register", t("Create an account", "إنشاء حساب"), "secondary"),
    footer: () => submit(t("Sign in", "تسجيل الدخول")),
  });
  add("register", {
    title: () => t("Create your account", "إنشاء حساب"),
    back: "signin",
    body: () =>
      form(
        "register",
        field("fullName", t("Full name", "الاسم الكامل"), "", "text", true) +
          field(
            "email",
            t("Email", "البريد الإلكتروني"),
            "",
            "email",
            true,
            'dir="ltr"',
          ) +
          field(
            "password",
            t(
              "Password · at least 8 characters",
              "كلمة المرور · 8 أحرف على الأقل",
            ),
            "",
            "password",
            true,
            'minlength="8" autocomplete="new-password"',
          ),
      ) +
      "<small>" +
      t(
        "Doctor accounts also require professional review before clinical access.",
        "حسابات الأطباء تحتاج مراجعة مهنية قبل الوصول السريري.",
      ) +
      "</small>",
    footer: () => submit(t("Create account", "إنشاء الحساب")),
  });
  add("verify-email", {
    title: () => t("Verify your email", "تأكيد البريد الإلكتروني"),
    back: "signin",
    body: () =>
      result(
        t("Open your email", "افتح بريدك الإلكتروني"),
        t(
          "Follow the verification link, then return to the app. No real email is sent by this prototype.",
          "افتح رابط التأكيد ثم ارجع للتطبيق. لا يرسل النموذج رسالة فعلية.",
        ),
        "file",
      ),
    footer: () =>
      link(
        root(),
        t("Preview verified account", "معاينة الحساب بعد التأكيد"),
        "primary",
      ),
  });
  add("forgot", {
    title: () => t("Reset password", "استعادة كلمة المرور"),
    back: "signin",
    body: () =>
      form(
        "forgot",
        field(
          "email",
          t("Your email", "بريدك الإلكتروني"),
          "",
          "email",
          true,
          'dir="ltr"',
        ),
      ),
    footer: () => submit(t("Send reset link", "إرسال رابط الاستعادة")),
  });
  add("access-lost", {
    title: () => t("Sharing ended", "انتهت المشاركة"),
    back: () => root(),
    body: () =>
      result(
        t("Record no longer available", "السجل غير متاح الآن"),
        t(
          "The patient’s shared information cannot be displayed. Return to your patient list.",
          "لا يمكن عرض بيانات المريض المشتركة الآن. ارجع لقائمة المرضى.",
        ),
        "shield",
      ),
    footer: () =>
      link(root(), t("Back to patients", "العودة للمرضى"), "primary"),
  });
  add("read-only", {
    title: () => t("Action unavailable", "الإجراء غير متاح"),
    back: () => root(),
    body: () =>
      result(
        t("This action belongs to another role", "الإجراء يخص حسابًا آخر"),
        t(
          "Patients record their own doses. Only approved doctors with consent prescribe treatment.",
          "يسجّل المريض جرعاته بنفسه. يكتب العلاج طبيب معتمد بعد موافقة المريض.",
        ),
        "shield",
      ),
  });
  add("today-empty", {
    title: () => t("Today", "اليوم"),
    back: "today",
    body: () =>
      result(
        t("No scheduled doses today", "لا جرعات بمواعيد اليوم"),
        t(
          "You can read your medicine instructions from My medicines.",
          "تقدر ترجع لأدويتك لمراجعة تعليماتها.",
        ),
        "today",
      ),
    footer: () => link("medicines", t("My medicines", "أدويتي"), "primary"),
  });
  add("no-treatment", {
    title: () => t("Let’s get started", "نبدأ مع بعض"),
    back: "today",
    body: () =>
      result(
        t("Your medicines in one place", "كل أدويتك في مكان واحد"),
        t(
          "Add a medicine you already use, or share your ID with your doctor. No doctor connection is needed for a personal reminder.",
          "أضف دواءً تستخدمه، أو شارك رقمك مع طبيبك. التذكير الشخصي لا يحتاج اتصالًا بطبيب.",
        ),
        "pill",
      ),
    footer: () =>
      link(
        "self-name",
        t("Add my first medicine", "إضافة أول دواء"),
        "primary",
      ) + link("share-id", t("Share with my doctor", "المشاركة مع طبيبي")),
  });
  add("load-error", {
    title: () => t("Could not load", "تعذّر التحميل"),
    back: () => root(),
    body: () =>
      result(
        t("Try again", "حاول مرة أخرى"),
        t(
          "We could not load your record. This does not mean there are no medicines or medical records.",
          "تعذّر تحميل السجل. هذا لا يعني عدم وجود أدوية أو بيانات طبية.",
        ),
        "wifi",
      ),
    footer: () => link(root(), t("Try again", "المحاولة مجددًا"), "primary"),
  });
  add("loading", {
    title: () => t("Loading", "جارٍ التحميل"),
    back: () => root(),
    body: () =>
      '<p class="loading-message" role="status">' +
      t("Loading your record…", "جارٍ تحميل السجل…") +
      '</p><div class="skeleton" aria-hidden="true"></div><div class="skeleton short" aria-hidden="true"></div>',
    footer: () =>
      link(
        root(),
        t("Preview loaded screen", "معاينة الشاشة بعد التحميل"),
        "secondary",
      ),
  });
  add("connection-error", {
    title: () => t("Connection needed", "الاتصال مطلوب"),
    back: "self-review",
    body: () =>
      note(
        t(
          "Your draft remains on this phone. Reconnect before trying to save. No server save has been confirmed.",
          "مسودتك باقية على هذا الهاتف. اتصل بالإنترنت قبل الحفظ. لم يتأكد أي حفظ على الخادم.",
        ),
      ),
    footer: () =>
      link("self-review", t("Back to my draft", "العودة للمسودة"), "primary"),
  });

  function capture(formNode) {
    const data = new FormData(formNode),
      v = Object.fromEntries(data),
      type = formNode.dataset.form;
    if (type === "request-access") state.accessDraft = { ...v };
    if (type === "self-name")
      state.personalDraft = { ...(state.personalDraft || {}), ...v };
    if (type === "self-time")
      state.personalDraft = {
        ...(state.personalDraft || {}),
        ...v,
        time: v.time0 || "",
        days: data.getAll("days"),
      };
    if (type === "rx-basics") Object.assign(ensureRx(), v);
    if (type === "rx-medicine")
      Object.assign(ensureRx().medications[ensureRx().medicineIndex], {
        name: v.name,
        dose: v.dose,
        instructions: v.instructions,
        duration: v.duration,
        frequency: v.frequency,
        days: data.getAll("days"),
        times: [...data.entries()]
          .filter(([name]) => /^time\d+$/.test(name))
          .map(([, value]) => value),
      });
    persist();
    return v;
  }
  function applyFrequency() {
    const value = document.querySelector("[name=frequency]:checked")?.value;
    if (!value) return;
    for (const [selector, show] of [
      ["[data-frequency-days]", value === "days"],
      ["[data-frequency-times]", value !== "prn"],
      ["[data-frequency-prn]", value === "prn"],
    ]) {
      const node = document.querySelector(selector);
      if (node) {
        node.hidden = !show;
        node
          .querySelectorAll("input")
          .forEach((input) => (input.disabled = !show));
      }
    }
  }
  function bindLocalControls() {
    applyFrequency();
    document
      .querySelector("[name=patientSearch]")
      ?.addEventListener("input", (event) => {
        const q = event.target.value.trim().toLocaleLowerCase();
        let count = 0;
        document.querySelectorAll("[data-patient-name]").forEach((row) => {
          row.hidden = !row.textContent.toLocaleLowerCase().includes(q);
          if (!row.hidden) count++;
        });
        document.querySelector("[data-patient-empty]").hidden = count > 0;
      });
    const filter = () => {
      const value = (name) =>
          document.querySelector("[name=" + name + "]")?.value || "",
        q = value("recordSearch").trim().toLocaleLowerCase(),
        from = value("recordFrom"),
        to = value("recordTo"),
        doctorFilter = value("recordDoctor");
      let count = 0;
      document.querySelectorAll("[data-record]").forEach((row) => {
        row.hidden = !(
          (!q || row.textContent.toLocaleLowerCase().includes(q)) &&
          (!from || row.dataset.date >= from) &&
          (!to || row.dataset.date <= to) &&
          (doctorFilter === "all" || row.dataset.doctor === doctorFilter)
        );
        if (!row.hidden) count++;
      });
      const label = document.querySelector("[data-record-count]");
      if (label)
        label.textContent =
          from && to && from > to
            ? t(
                "End date precedes start date.",
                "تاريخ النهاية يسبق تاريخ البداية.",
              )
            : t(count + " prescriptions", "عدد الروشتات: " + count);
      const empty = document.querySelector("[data-record-empty]");
      if (empty) empty.hidden = count > 0;
    };
    document
      .querySelectorAll(
        "[name=recordSearch],[name=recordFrom],[name=recordTo],[name=recordDoctor]",
      )
      .forEach((input) => {
        input.addEventListener("input", filter);
        input.addEventListener("change", filter);
      });
    filter();
  }
  document.addEventListener("change", (event) => {
    if (event.target.name === "frequency") applyFrequency();
    if (event.target.name === "reportPeriod") {
      state.reportPeriod = event.target.value;
      state.reportDay = reportPeriod().to;
      state.reportStatus = "all";
      persist();
      render();
      document.getElementById("reportPeriod")?.focus({ preventScroll: true });
    }
    if (event.target.name === "reportStatus") {
      const scroll = document.querySelector("#screen").scrollTop;
      state.reportStatus = event.target.value;
      persist();
      render();
      document.querySelector("#screen").scrollTop = scroll;
      document.getElementById("reportStatus")?.focus({ preventScroll: true });
    }
  });
  document.addEventListener("input", (event) => {
    const formNode = event.target.closest("form");
    if (
      formNode &&
      [
        "self-name",
        "self-time",
        "rx-basics",
        "rx-medicine",
        "request-access",
      ].includes(formNode.dataset.form)
    )
      capture(formNode);
  });
  document.addEventListener("click", (event) => {
    const target = event.target.closest(
      "[data-report-day],[data-report-course],[data-rx],[data-visit],[data-connection],[data-slot],[data-act]",
    );
    if (!target) return;
    if (target.dataset.reportDay || target.dataset.reportCourse) {
      if (target.dataset.reportDay) state.reportDay = target.dataset.reportDay;
      if (target.dataset.reportCourse)
        state.reportCourse = target.dataset.reportCourse;
      state.reportStatus = "all";
      persist();
      return;
    }
    if (target.dataset.connection) {
      state.connection = target.dataset.connection;
      persist();
      return;
    }
    if (target.dataset.slot) {
      state.selectedSlot = Number(target.dataset.slot);
      persist();
      return;
    }
    if (target.dataset.rx) {
      state.selectedRx = target.dataset.rx;
      persist();
      if (current() === "prescription") {
        event.preventDefault();
        render();
      }
      return;
    }
    if (target.dataset.visit) {
      state.selectedVisit = target.dataset.visit;
      persist();
      if (current() === "visit") {
        event.preventDefault();
        render();
      }
      return;
    }
    const act = target.dataset.act;
    if (act === "take" || act === "skip") {
      if (role !== "patient" || state.dose) {
        go("today");
        return;
      }
      const status = act === "take" ? "taken" : "skipped";
      if (state.offline)
        state.pending = { eventId: crypto.randomUUID(), status };
      state.dose = state.offline ? "queued" : status;
      persist();
      go(state.offline ? "queue" : act === "take" ? "dose-saved" : "today");
    }
    if (act === "sync") {
      if (role !== "patient") {
        go("read-only");
        return;
      }
      if (state.offline) {
        state.flash = t(
          "Still offline. The record remains saved on this phone.",
          "لا يوجد اتصال. التأكيد ما زال محفوظًا على الهاتف.",
        );
        render();
        return;
      }
      state.dose = state.pending?.status || "taken";
      delete state.pending;
      persist();
      go(state.dose === "skipped" ? "today" : "dose-saved");
    }
    if (act === "start-rx") {
      if (role !== "doctor") {
        go("read-only");
        return;
      }
      if (state.rxUncertain) {
        go("rx-uncertain");
        return;
      }
      state.rxDraft = {
        start: "2026-10-19",
        end: "",
        diagnosis: "",
        medications: [makeDrug()],
        medicineIndex: 0,
      };
      persist();
      go("rx-basics");
    }
    if (act === "add-time") {
      capture(document.querySelector("#active-form"));
      const m = ensureRx().medications[ensureRx().medicineIndex];
      if (m.times.length < 6) m.times.push("");
      persist();
      const scrollTop = document.querySelector("#screen").scrollTop;
      render();
      document.querySelector("#screen").scrollTop = scrollTop;
      const addedTime = document.querySelector(
        '[name="time' + (m.times.length - 1) + '"]',
      );
      addedTime?.focus({ preventScroll: true });
      addedTime?.scrollIntoView({ block: "nearest" });
    }
    if (act === "edit-rx-medicine") {
      const index = Number(target.dataset.medicineIndex);
      if (!Number.isInteger(index) || !ensureRx().medications[index]) return;
      state.rxDraft.medicineIndex = index;
      persist();
      go("rx-medicine");
    }
    if (act === "save-rx") {
      if (role !== "doctor" || state.accessLost) {
        go("read-only");
        return;
      }
      const draft = ensureRx();
      const payload = JSON.stringify({
        start: draft.start,
        end: draft.end,
        diagnosis: draft.diagnosis,
        medications: draft.medications,
      });
      if (draft.commandPayload !== payload) {
        draft.commandId = crypto.randomUUID();
        draft.commandPayload = payload;
      }
      persist();
      if (state.offline) {
        state.rxUncertain = true;
        persist();
        go("rx-uncertain");
        return;
      }
      state.rxUncertain = false;
      const id = "RX-DEMO-" + draft.commandId;
      state.created ||= [];
      if (!state.created.some((rx) => rx.id === id)) {
        const first = draft.medications[0];
        state.created.unshift({
          id,
          author: doctor,
          owner: true,
          date: "2026-10-19",
          start: draft.start,
          end: draft.end,
          diagnosis:
            draft.diagnosis || t("Diagnosis not entered", "التشخيص غير محدد"),
          ...first,
          status: "active",
          medications: JSON.parse(JSON.stringify(draft.medications)),
        });
      }
      state.selectedRx = id;
      persist();
      go("rx-saved");
    }
    if (act === "save-personal") {
      if (role !== "patient") {
        go("read-only");
        return;
      }
      if (state.offline) {
        go("connection-error");
        return;
      }
      state.personal = { ...state.personalDraft };
      state.personalArchived = false;
      persist();
      go("self-saved");
    }
    if (act === "edit-personal") {
      state.personalDraft = { ...personal() };
      persist();
      go("self-name");
    }
    if (act === "archive-personal") {
      state.personalArchived = true;
      persist();
      go("record");
    }
    if (act === "allow" || act === "decline") {
      state.flash =
        act === "allow"
          ? t("Fictional request accepted.", "تم قبول الطلب التجريبي.")
          : t("Fictional request declined.", "تم رفض الطلب التجريبي.");
      state.requestDecision = act;
      persist();
      go("care");
    }
    if (act === "revoke") {
      state.revoked ||= {};
      state.revoked[state.connection || "omar"] = true;
      persist();
      go("connection");
    }
    if (act === "revoke-family") {
      state.familyRevoked = true;
      state.alertPermission = false;
      persist();
      go("family");
    }
    if (act === "toggle-alerts") {
      if (state.familyRevoked) return;
      state.alertPermission = !state.alertPermission;
      persist();
      render();
    }
    if (act === "large") {
      state.large = !state.large;
      persist();
      render();
    }
    if (act === "language-ar" || act === "language-en") {
      const url = new URL(location.href);
      url.searchParams.set("lang", act === "language-ar" ? "ar" : "en");
      location.href = url.href;
    }
    if (act === "reminders") {
      state.reminders = !state.reminders;
      persist();
      render();
    }
    if (act === "delete-email") {
      document.querySelector("#screen").innerHTML = result(
        t("Check your email", "راجع بريدك"),
        t(
          "The fictional email confirmation step is ready. No actual email was sent.",
          "تمت معاينة خطوة التأكيد بالبريد. لم تُرسل رسالة فعلية.",
        ),
      );
    }
    if (act === "copy-id") {
      const text = "00000000-0000-4000-8000-000000000001";
      if (navigator.clipboard?.writeText)
        navigator.clipboard
          .writeText(text)
          .then(() => {
            document.querySelector("#announcement").textContent = t(
              "Sample ID copied.",
              "تم نسخ الرقم التجريبي.",
            );
          })
          .catch(() => {});
    }
  });
  document.addEventListener("submit", (event) => {
    const formNode = event.target;
    if (!formNode.matches("[data-form]")) return;
    event.preventDefault();
    formNode
      .querySelectorAll("[aria-invalid]")
      .forEach((input) => input.removeAttribute("aria-invalid"));
    if (!formNode.checkValidity()) {
      const input = formNode.querySelector(":invalid");
      error(
        t("Check: ", "راجع: ") +
          (input?.labels?.[0]?.textContent ||
            t("Required field", "الحقل المطلوب")),
        input?.name,
      );
      return;
    }
    const type = formNode.dataset.form,
      v = capture(formNode),
      data = new FormData(formNode);
    if (
      (v.name !== undefined && !v.name.trim()) ||
      (v.dose !== undefined && !v.dose.trim())
    ) {
      error(
        t(
          "Enter the medicine and prescribed dose.",
          "أدخل اسم الدواء والجرعة.",
        ),
        !v.name?.trim() ? "name" : "dose",
      );
      return;
    }
    if (v.end && v.start && v.end < v.start) {
      error(
        t(
          "End date must not precede start date.",
          "تاريخ النهاية لا يسبق البداية.",
        ),
        "end",
      );
      return;
    }
    if (v.frequency === "days" && !data.getAll("days").length) {
      error(t("Choose at least one weekday.", "اختر يومًا واحدًا على الأقل."));
      return;
    }
    const times = [...data.entries()]
      .filter(([name]) => /^time\d+$/.test(name))
      .map(([, value]) => value);
    if (new Set(times).size !== times.length) {
      error(
        t(
          "Each dose time must be different.",
          "استخدم موعدًا مختلفًا لكل جرعة.",
        ),
      );
      return;
    }
    if (type === "self-name") go("self-time");
    if (type === "self-time") go("self-review");
    if (type === "rx-basics") go("rx-medicine");
    if (type === "rx-medicine") {
      const d = ensureRx();
      if (event.submitter?.value === "another" && d.medications.length < 10) {
        d.medications.push(makeDrug());
        d.medicineIndex = d.medications.length - 1;
        persist();
        render();
      } else {
        persist();
        go("rx-review");
      }
    }
    if (type === "visit") {
      const id = crypto.randomUUID();
      state.visits ||= [];
      state.visits.push({ id, ...v });
      state.selectedVisit = id;
      persist();
      go("visit-saved");
    }
    if (type === "profile") {
      state.profile = { ...v };
      state.flash = t(
        "Your fictional profile was saved.",
        "تم حفظ بيانات الملف التجريبي.",
      );
      persist();
      go("more");
    }
    if (type === "request-access") {
      if (!["doctor", "caregiver"].includes(role)) {
        go("read-only");
        return;
      }
      if (state.offline) {
        error(
          t(
            "Reconnect before sending. No request has been sent.",
            "اتصل بالإنترنت قبل الإرسال. لم يُرسل طلب.",
          ),
        );
        return;
      }
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          v.patientId.trim(),
        )
      ) {
        error(
          t("Enter the complete patient ID.", "أدخل رقم المريض كاملًا."),
          "patientId",
        );
        return;
      }
      state.accessRequests ||= [];
      const patientId = v.patientId.trim().toLowerCase();
      if (
        state.accessRequests.some((request) => request.patientId === patientId)
      ) {
        error(
          t(
            "A request for this ID is already awaiting approval.",
            "يوجد طلب لهذا الرقم بانتظار الموافقة بالفعل.",
          ),
          "patientId",
        );
        return;
      }
      state.accessDraft = {};
      state.accessRequests.push({
        patientId,
        relationType: role === "caregiver" ? v.relationType : null,
        status: "pending",
        canReceiveAlerts: false,
      });
      persist();
      go("requests");
    }
    if (type === "pair-box") {
      if (!/^[A-Za-z0-9_-]{22}$/.test(v.ticket.trim())) {
        error(
          t(
            "Use the 22-character pairing code.",
            "استخدم رمز الاقتران من 22 حرفًا.",
          ),
          "ticket",
        );
        return;
      }
      go("box-slots");
    }
    if (type === "password") {
      if (v.password !== v.repeat) {
        error(
          t("Passwords do not match.", "كلمتا المرور غير متطابقتين."),
          "repeat",
        );
        return;
      }
      state.flash = t(
        "Fictional password-change outcome. No account changed.",
        "نتيجة تجريبية لتغيير كلمة المرور. لم يتغيّر حساب فعلي.",
      );
      go("security");
    }
    if (type === "signin") go(root());
    if (type === "register" || type === "forgot") go("verify-email");
  });
  document.querySelector("#review-role").addEventListener("change", (event) => {
    const url = new URL(location.href);
    url.searchParams.set("role", event.target.value);
    url.hash = "";
    location.href = url.href;
  });
  document
    .querySelector("#review-language")
    .addEventListener("change", (event) => {
      const url = new URL(location.href);
      url.searchParams.set("lang", event.target.value);
      location.href = url.href;
    });
  for (const [id, name] of [
    ["review-large", "large"],
    ["review-offline", "offline"],
    ["review-access", "accessLost"],
  ])
    document.getElementById(id).addEventListener("change", (event) => {
      state[name] = event.target.checked;
      persist();
      render();
    });
  document.querySelector("#review-reset").addEventListener("click", () => {
    state = {};
    persist();
    if (current() === root()) render();
    else go(root());
  });
  window.addEventListener("hashchange", render);
  window.SmartMedicationDesign = Object.freeze({
    routes: Object.keys(routes),
    role,
    language: lang,
  });
  render();
})();
