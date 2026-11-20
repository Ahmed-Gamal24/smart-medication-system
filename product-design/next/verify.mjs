// Browser checks for this fictional proposal only. Start the loopback preview
// server and an isolated headless Chromium on port 9241 before running this file.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const origin = process.env.DESIGN_PREVIEW_ORIGIN || "http://127.0.0.1:8767";
assert.equal(
  new URL(origin).hostname,
  "127.0.0.1",
  "Use a loopback preview server",
);
const output = new URL(
  "../../.local-build/dawak-design-next/",
  import.meta.url,
);
await mkdir(output, { recursive: true });
const target = await (
  await fetch("http://127.0.0.1:9241/json/new?about:blank", { method: "PUT" })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});
let serial = 0,
  navigations = 0;
const pending = new Map(),
  events = new Map(),
  errors = [],
  checks = [];
ws.addEventListener("message", ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    const p = pending.get(message.id);
    if (!p) return;
    pending.delete(message.id);
    clearTimeout(p.timer);
    message.error
      ? p.reject(new Error(JSON.stringify(message.error)))
      : p.resolve(message.result);
  } else {
    if (message.method === "Runtime.exceptionThrown")
      errors.push(message.params.exceptionDetails);
    for (const fn of events.get(message.method) || []) fn(message.params);
  }
});
function command(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    pending.set(id, {
      resolve,
      reject,
      timer: setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timeout: ${method}`));
      }, 20000),
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
function once(name) {
  return new Promise((resolve, reject) => {
    const fn = (value) => {
      clearTimeout(timer);
      events.set(
        name,
        (events.get(name) || []).filter((f) => f !== fn),
      );
      resolve(value);
    };
    const timer = setTimeout(
      () => reject(new Error(`Event timeout: ${name}`)),
      20000,
    );
    events.set(name, [...(events.get(name) || []), fn]);
  });
}
async function evaluate(expression) {
  const result = await command("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails)
    throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
const settle = () =>
  evaluate(
    "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
  );
async function open(role, route = "", lang = "ar", width = 390, extra = "") {
  await command("Emulation.setDeviceMetricsOverride", {
    width,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  const loaded = once("Page.loadEventFired");
  await command("Page.navigate", {
    url: `${origin}/next/app.html?embed=1&role=${role}&lang=${lang}&review=${++navigations}&${extra}#${route}`,
  });
  await loaded;
  await evaluate("document.fonts.ready");
  await settle();
}
async function screenshot(name) {
  const result = await command("Page.captureScreenshot", { format: "png" });
  await writeFile(
    new URL(`${name}.png`, output),
    Buffer.from(result.data, "base64"),
  );
}
async function layout(label) {
  const result = await evaluate(
    `({page:document.documentElement.scrollWidth<=innerWidth+1, screen:document.getElementById('screen').scrollWidth<=document.getElementById('screen').clientWidth+1, fonts:document.fonts.check('17px '+(document.documentElement.lang==='ar'?'DawakArabic':'DawakLatin')), actions:[...document.querySelectorAll('#screen button,#app-header button,#navigation a')].filter(e=>e.getBoundingClientRect().width>0).every(e=>e.getBoundingClientRect().height>=47)})`,
  );
  assert.ok(result.page, `${label}: page overflow`);
  assert.ok(result.screen, `${label}: screen overflow`);
  assert.ok(result.fonts, `${label}: font not loaded`);
  assert.ok(result.actions, `${label}: undersized action`);
  checks.push(label);
}
async function click(selector) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await settle();
}
async function fill(values) {
  await evaluate(
    `for(const [name,value] of Object.entries(${JSON.stringify(values)})){const e=document.querySelector('[name="'+name+'"]');e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));}`,
  );
}
async function choose(name, value) {
  await evaluate(
    `{ const select=document.querySelector('[name="'+${JSON.stringify(name)}+'"]');select.value=${JSON.stringify(value)};select.dispatchEvent(new Event('change',{bubbles:true})); }`,
  );
  await settle();
}
const text = () => evaluate('document.getElementById("screen").innerText');
await command("Page.enable");
await command("Runtime.enable");
try {
  const routes = {
    patient: [
      "today",
      "medicines",
      "rx",
      "add",
      "team",
      "qr",
      "report",
      "space",
      "settings",
      "discover",
      "doctor-public?doctor=omar&clinic=omar-maadi",
    ],
    doctor: [
      "patients",
      "patient",
      "record",
      "rx",
      "report",
      "request",
      "compose",
      "clinics",
      "clinic-edit",
      "clinic-edit?clinic=omar-maadi",
    ],
    caregiver: ["patients", "patient", "report", "request", "inbox"],
  };
  for (const [role, names] of Object.entries(routes))
    for (const lang of ["ar", "en"])
      for (const route of names) {
        await open(role, route, lang);
        await layout(`${role}-${route}-${lang}`);
        if (
          lang === "ar" &&
          [
            "today",
            "patient",
            "report",
            "request",
            "discover",
            "clinics",
          ].includes(route)
        )
          await screenshot(`${role}-${route}-${lang}`);
        if (lang === "ar" && route.startsWith("doctor-public"))
          await screenshot("patient-doctor-public-ar");
        if (lang === "ar" && route === "clinic-edit?clinic=omar-maadi")
          await screenshot("doctor-edit-clinic-ar");
      }
  for (const lang of ["ar", "en"])
    for (const [role, route] of [
      ["patient", "today"],
      ["doctor", "patient"],
      ["doctor", "report"],
      ["doctor", "compose"],
      ["caregiver", "request"],
      ["patient", "discover"],
      ["patient", "doctor-public?doctor=omar"],
      ["doctor", "clinics"],
      ["doctor", "clinic-edit?clinic=omar-maadi"],
    ]) {
      await open(role, route, lang, 320, "large=1");
      await layout(`${role}-${route}-${lang}-320-large`);
      if (lang === "ar" && route === "report")
        await screenshot("doctor-report-ar-320-large");
    }
  for (const scenario of ["empty", "offline", "error"]) {
    await open("patient", "today", "ar", 390, `state=${scenario}`);
    await layout(`patient-${scenario}`);
  }
  await click('[data-action="retry"]');
  assert.ok((await text()).includes("جرعة الساعة"));
  checks.push("error-retry");
  await open("patient", "today", "ar", 390, "state=offline");
  await click('[data-action="take"]');
  assert.ok(await evaluate('document.getElementById("sheet").open'));
  await click('[data-action="confirm-take"]');
  assert.ok((await text()).includes("بانتظار الإرسال"));
  checks.push("offline-confirmation-remains-unsent");
  await open("patient", "rx");
  await click('[data-action="rx-menu"]');
  assert.ok(
    await evaluate(
      'document.getElementById("sheet").innerText.includes("مشاركة بصيغة PDF")',
    ),
  );
  await click('[data-action="reminders"]');
  await click('[data-action="confirm-reminders"]');
  assert.ok((await text()).includes("تذكيرات الروشتة متوقفة"));
  await evaluate('location.hash="today"');
  await settle();
  assert.ok((await text()).includes("لا توجد تذكيرات مختارة"));
  checks.push("prescription-reminder-opt-out");
  await open("caregiver", "request");
  await click('[data-action="scanned"]');
  assert.ok(await evaluate('!!document.querySelector("[name=relationship]")'));
  assert.ok(
    await evaluate(
      '!document.getElementById("sheet").innerText.includes("ليلى أحمد")',
    ),
  );
  await click('[data-action="send-request"]');
  assert.ok((await text()).includes("بانتظار الموافقة"));
  checks.push("caregiver-request-without-record-disclosure");
  await open("doctor", "patients");
  await fill({ "patient-search": "اسم لا يوجد" });
  assert.ok((await text()).includes("لا يوجد مريض بهذا الاسم"));
  await fill({ "patient-search": "ليلى" });
  assert.ok((await text()).includes("ليلى أحمد"));
  checks.push("patient-search");
  await open("doctor", "patient", "ar", 390, "state=revoked");
  assert.ok(!(await text()).includes("أملوديبين"));
  checks.push("revoked-preview-hides-record");
  await open("doctor", "compose");
  await fill({ diagnosis: "مثال متابعة" });
  await click('[data-action="submit-composer"]');
  await fill({
    drug: "دواء تجريبي أول",
    dosage: "حسب التعليمات",
    hour: "9",
    minute: "30",
    period: "pm",
  });
  await click('[data-action="add-time"]');
  assert.ok((await text()).includes("9:30 مساءً"));
  await click('[data-action="add-another"]');
  await fill({
    drug: "دواء تجريبي ثان",
    dosage: "تعليمات افتراضية",
    hour: "7",
    minute: "00",
    period: "am",
  });
  await click('[data-action="submit-composer"]');
  let review = await text();
  assert.ok(review.includes("9:30 مساءً") && review.includes("7:00 صباحًا"));
  assert.ok(review.includes("ليلى أحمد"));
  assert.ok(review.includes("لا يفعّل التذكيرات تلقائيًا"));
  await layout("doctor-multi-medicine-review");
  await screenshot("doctor-prescription-review-ar");
  await click('[data-action="submit-composer"]');
  assert.ok((await text()).includes("لم يُحفظ أي سجل فعلي"));
  checks.push("prescription-three-step-preview-am-pm");
  await open("patient", "team");
  await click('[data-action="consent"]');
  await click('[data-action="confirm-consent"]');
  assert.ok((await text()).includes("تمت الموافقة"));
  checks.push("explicit-sharing-consent-preview");
  await open("patient", "team");
  await click('[data-action="decline"]');
  await click('[data-action="confirm-decline"]');
  assert.ok((await text()).includes("تم رفض الطلب"));
  assert.equal(
    await evaluate('!!document.querySelector("[data-action=consent]")'),
    false,
  );
  checks.push("declined-sharing-removes-pending-actions");
  await open("doctor", "report");
  assert.ok((await text()).includes("11"));
  assert.ok((await text()).includes("١٤ جرعة"));
  const total = await evaluate(
    '[...document.querySelectorAll(".report-hero .legend strong")].reduce((sum,e)=>sum+Number(e.textContent),0)',
  );
  assert.equal(total, 14);
  await click("details summary");
  assert.ok((await text()).includes("لا يوجد تأكيد مسجّل"));
  checks.push("report-counts-reconcile-and-details-open");
  for (const role of ["patient", "caregiver"]) {
    await open(role, "compose");
    assert.ok(!(await text()).includes("تفاصيل الروشتة"));
    checks.push(`${role}-no-prescribing-preview`);
  }
  await open("patient", "discover");
  assert.equal(
    await evaluate('document.querySelectorAll(".clinic-pin").length'),
    4,
  );
  await click('[data-clinic="omar-maadi"][data-action="directory-pin"]');
  assert.ok(
    await evaluate(
      'document.querySelector(".selected-clinic").innerText.includes("عيادة المعادي")',
    ),
  );
  await click(".selected-clinic a");
  assert.equal(
    await evaluate('document.querySelectorAll("[data-clinic-card]").length'),
    2,
  );
  assert.equal(
    await evaluate(
      'document.querySelector("[data-clinic-card]").dataset.clinicCard',
    ),
    "omar-maadi",
  );
  await click('[data-action="directory-directions"][data-clinic="omar-maadi"]');
  assert.ok(
    await evaluate(
      'document.getElementById("sheet").innerText.includes("عيادة المعادي")',
    ),
  );
  assert.equal(
    await evaluate(
      'document.getElementById("sheet").innerText.includes("عيادة مدينة نصر")',
    ),
    false,
  );
  await click('[data-action="close"]');
  await click('[data-action="directory-call"][data-clinic="omar-nasr"]');
  assert.ok(
    await evaluate(
      'document.getElementById("sheet").innerText.includes("عيادة مدينة نصر")',
    ),
  );
  checks.push("map-branches-and-branch-specific-directions-contact");
  await open("patient", "discover");
  await click('[data-action="directory-list"]');
  await screenshot("patient-directory-list-ar");
  assert.equal(
    await evaluate('document.querySelectorAll(".directory-doctor").length'),
    3,
  );
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".directory-doctor[data-doctor=omar]").length',
    ),
    1,
  );
  await choose("directory-area", "maadi");
  assert.equal(
    await evaluate('document.querySelectorAll(".directory-doctor").length'),
    2,
  );
  assert.ok(
    await evaluate(
      'document.querySelector(".directory-doctor[data-doctor=omar]").innerText.includes("عيادة المعادي")',
    ),
  );
  await choose("directory-specialty", "skin");
  assert.ok((await text()).includes("لا توجد عيادات مطابقة"));
  await click('[data-action="directory-reset"]');
  assert.equal(
    await evaluate('document.querySelectorAll(".directory-doctor").length'),
    3,
  );
  checks.push(
    "specialty-area-filter-nearest-clinic-doctor-deduplication-empty-state",
  );
  await open("doctor", "clinic-edit?clinic=omar-maadi");
  await fill({ "clinic-name": "عيادة المعادي — تعديل تجريبي" });
  await choose("from-sun", "09:00");
  await choose("to-sun", "12:00");
  await evaluate('document.getElementById("clinic-form").requestSubmit()');
  await settle();
  assert.ok((await text()).includes("عيادة المعادي — تعديل تجريبي"));
  assert.ok((await text()).includes("٩:٠٠ صباحًا"));
  assert.ok((await text()).includes("٦:٠٠ مساءً"));
  await evaluate('location.hash="doctor-public?doctor=omar"');
  await settle();
  assert.equal(
    await evaluate('document.querySelectorAll("[data-clinic-card]").length'),
    2,
  );
  assert.ok(
    await evaluate(
      'document.querySelector("[data-clinic-card=omar-nasr]").innerText.includes("السبت")',
    ),
  );
  assert.ok(
    await evaluate(
      'document.querySelector("[data-clinic-card=omar-maadi]").innerText.includes("٩:٠٠ صباحًا")',
    ),
  );
  checks.push("independent-clinic-editing-day-hours-and-am-pm");
  await open("doctor", "clinic-edit");
  await fill({
    "clinic-name": "عيادة تجريبية ثالثة",
    "clinic-address": "عنوان للمعاينة فقط",
  });
  await evaluate('document.getElementById("clinic-form").requestSubmit()');
  await settle();
  assert.ok((await text()).includes("حدّد موقع العيادة"));
  await choose("clinic-area", "heliopolis");
  await click('[data-action="directory-pick-location"]');
  await click('[data-action="directory-confirm-location"]');
  await click('[data-action="directory-day"][data-day=thu]');
  await choose("from-thu", "10:00");
  await choose("to-thu", "14:00");
  await evaluate(
    'document.querySelector("[name=clinic-published]").checked=true',
  );
  await evaluate('document.getElementById("clinic-form").requestSubmit()');
  await settle();
  assert.equal(
    await evaluate('document.querySelectorAll(".managed-clinic").length'),
    3,
  );
  await screenshot("doctor-three-clinics-ar");
  await evaluate('location.hash="doctor-public?doctor=omar"');
  await settle();
  assert.equal(
    await evaluate('document.querySelectorAll("[data-clinic-card]").length'),
    3,
  );
  await evaluate('location.hash="clinic-edit?clinic=omar-maadi"');
  await settle();
  await evaluate(
    'document.querySelector("[name=clinic-published]").checked=false',
  );
  await evaluate('document.getElementById("clinic-form").requestSubmit()');
  await settle();
  await evaluate('location.hash="doctor-public?doctor=omar"');
  await settle();
  assert.equal(
    await evaluate('!!document.querySelector("[data-clinic-card=omar-maadi]")'),
    false,
  );
  await evaluate('location.hash="clinics"');
  await settle();
  await click('[data-action="directory-visibility"]');
  assert.equal(
    await evaluate(
      'document.querySelector("[role=switch]").getAttribute("aria-checked")',
    ),
    "false",
  );
  checks.push("add-third-clinic-hide-one-branch-and-profile-visibility");
  await open("doctor", "clinic-edit?clinic=salma-heliopolis");
  assert.equal(
    await evaluate('!!document.getElementById("clinic-form")'),
    false,
  );
  checks.push("clinic-editor-rejects-another-doctor-fixture");
  for (const [width, height] of [
    [1440, 1360],
    [390, 844],
  ]) {
    await command("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 500,
    });
    const loaded = once("Page.loadEventFired");
    await command("Page.navigate", {
      url: `${origin}/next/?review=${++navigations}`,
    });
    await loaded;
    await evaluate("document.fonts.ready");
    await settle();
    assert.ok(
      await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),
    );
    await screenshot(`review-${width}`);
    await click('[data-pane="architecture"]');
    assert.ok(
      await evaluate('!document.getElementById("architecture").hidden'),
    );
    checks.push(`review-architecture-${width}`);
    await click('[data-pane="acceptance"]');
    assert.ok(await evaluate('!document.getElementById("acceptance").hidden'));
    checks.push(`review-acceptance-${width}`);
    await click('[data-pane="design"]');
    await click("#english");
    assert.ok(
      await evaluate(
        '[...document.querySelectorAll("iframe[data-role]")].every(e=>e.src.includes("lang=en"))',
      ),
    );
    await click("#large-text");
    assert.ok(
      await evaluate(
        '[...document.querySelectorAll("iframe[data-role]")].every(e=>e.src.includes("large=1"))',
      ),
    );
    checks.push(`review-language-text-controls-${width}`);
    await click('[data-pane="discovery"]');
    assert.ok(await evaluate('!document.getElementById("discovery").hidden'));
    await click('[data-feature-language="en"]');
    assert.ok(
      await evaluate(
        '[...document.querySelectorAll("iframe[data-feature]")].every(e=>e.src.includes("lang=en"))',
      ),
    );
    await click('[data-feature-language="ar"]');
    await click(
      '[data-feature-preview="profile:doctor-public?doctor=omar&clinic=omar-maadi"]',
    );
    assert.ok(
      await evaluate(
        'document.querySelector("iframe[data-feature=profile]").src.includes("clinic=omar-maadi")',
      ),
    );
    await screenshot(`discovery-review-${width}`);
    checks.push(`review-discovery-controls-${width}`);
  }
  assert.equal(errors.length, 0, JSON.stringify(errors));
  const hashes = {};
  for (const file of [
    "index.html",
    "app.html",
    "styles.css",
    "app.js",
    "review.js",
    "discovery.js",
    "discovery.css",
  ])
    hashes[file] = createHash("sha256")
      .update(await readFile(new URL(file, import.meta.url)))
      .digest("hex");
  await writeFile(
    new URL("verification.json", output),
    JSON.stringify(
      {
        status: "passed",
        checks,
        sourceHashes: hashes,
        scope:
          "Fictional browser proposal only; no API/native delivery or physical accessibility acceptance",
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({
      status: "passed",
      checks: checks.length,
      runtimeErrors: errors.length,
      evidence: output.pathname,
    }),
  );
} finally {
  await fetch(`http://127.0.0.1:9241/json/close/${target.id}`).catch(() => {});
  ws.close();
}
