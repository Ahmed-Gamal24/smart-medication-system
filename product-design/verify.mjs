// Node 24. Local fictional prototype only; requires isolated Chromium on port 9239.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const output = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.local-build/original-mobile-design",
);
await mkdir(output, { recursive: true });
const target = await (
  await fetch("http://127.0.0.1:9239/json/new?about:blank", { method: "PUT" })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((yes, no) => {
  ws.addEventListener("open", yes, { once: true });
  ws.addEventListener("error", no, { once: true });
});
let id = 0,
  navigation = 0;
const pending = new Map(),
  listeners = new Map(),
  errors = [];
let layouts = 0;
ws.addEventListener("message", ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const p = pending.get(m.id);
    if (p) {
      clearTimeout(p.timer);
      pending.delete(m.id);
      m.error
        ? p.reject(new Error(JSON.stringify(m.error)))
        : p.resolve(m.result);
    }
  } else for (const cb of listeners.get(m.method) || []) cb(m.params);
});
function command(method, params = {}) {
  return new Promise((resolve, reject) => {
    const key = ++id,
      timer = setTimeout(() => {
        pending.delete(key);
        reject(new Error("Timeout " + method));
      }, 15000);
    pending.set(key, { resolve, reject, timer });
    ws.send(JSON.stringify({ id: key, method, params }));
  });
}
function once(name) {
  return new Promise((resolve, reject) => {
    const cb = (value) => {
      clearTimeout(timer);
      listeners.set(
        name,
        (listeners.get(name) || []).filter((f) => f !== cb),
      );
      resolve(value);
    };
    const timer = setTimeout(() => reject(new Error("Timeout " + name)), 15000);
    listeners.set(name, [...(listeners.get(name) || []), cb]);
  });
}
async function evaluate(expression) {
  const r = await command("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function frames() {
  await evaluate(
    "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
  );
}
async function open(role = "patient", lang = "ar", route = "") {
  const loaded = once("Page.loadEventFired");
  await command("Page.navigate", {
    url:
      "http://127.0.0.1:8766/app.html?role=" +
      role +
      "&lang=" +
      lang +
      "&check=" +
      ++navigation +
      (route ? "#" + route : ""),
  });
  await loaded;
  await evaluate("document.fonts.ready.then(()=>true)");
  await frames();
}
async function go(route) {
  await evaluate("location.hash=" + JSON.stringify(route));
  await frames();
}
async function click(selector) {
  await evaluate(
    "document.querySelector(" + JSON.stringify(selector) + ").click()",
  );
  await frames();
}
async function fill(values) {
  await evaluate(
    `for(const [name,value] of Object.entries(${JSON.stringify(values)})){const input=document.querySelector('[name="'+name+'"]');input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}`,
  );
}
async function submit() {
  await evaluate('document.querySelector("form").requestSubmit()');
  await frames();
}
async function reset(role = "patient", lang = "ar") {
  await open(role, lang);
  await evaluate("sessionStorage.clear()");
  await open(role, lang);
}
async function toggle(id, value) {
  await evaluate(
    `(()=>{const input=document.getElementById(${JSON.stringify(id)});input.checked=${value};input.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
  await frames();
}
async function routeIs(route) {
  assert.equal(await evaluate("document.body.dataset.route"), route);
}
async function shot(name) {
  const r = await command("Page.captureScreenshot", { format: "png" });
  await writeFile(
    path.join(output, name + ".png"),
    Buffer.from(r.data, "base64"),
  );
}
async function layout(
  role,
  lang,
  route,
  width = 390,
  height = 844,
  large = false,
) {
  await command("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await open(role, lang, route);
  await toggle("review-large", large);
  const result = await evaluate(
    `(()=>{const m=document.querySelector('#screen'),n=document.querySelector('#app-nav'),f=document.querySelector('#app-footer');return{width:innerWidth,docWidth:document.documentElement.scrollWidth,mainWidth:m.clientWidth,mainScrollWidth:m.scrollWidth,mainHeight:m.clientHeight,footerVisible:f.hidden||f.getBoundingClientRect().bottom<=innerHeight+1,navVisible:n.hidden||n.getBoundingClientRect().bottom<=innerHeight+1,headings:document.querySelectorAll('#phone h1').length,unlabeled:[...document.querySelectorAll('#phone input:not([type=checkbox]):not([type=radio]),#phone select,#phone textarea')].filter(x=>!x.labels?.length&&!x.getAttribute('aria-label')).map(x=>x.name),small:[...document.querySelectorAll('#phone a,#phone button,#phone summary')].filter(x=>x.getClientRects().length).filter(x=>{const r=x.getBoundingClientRect();return r.height<47.5||r.width<47.5}).map(x=>x.textContent.trim())};})()`,
  );
  layouts++;
  if (
    result.docWidth > width + 1 ||
    result.mainScrollWidth > result.mainWidth + 1 ||
    result.mainHeight < 20 ||
    !result.footerVisible ||
    !result.navVisible ||
    result.headings !== 1 ||
    result.unlabeled.length ||
    result.small.length
  )
    errors.push({ role, lang, route, width, height, large, ...result });
}
try {
  await command("Page.enable");
  await command("Runtime.enable");
  await command("Page.bringToFront");
  await command("Emulation.setFocusEmulationEnabled", { enabled: true });
  listeners.set("Runtime.exceptionThrown", [
    (e) => errors.push({ runtime: e.exceptionDetails }),
  ]);
  for (const [name, role, lang, route] of [
    ["patient-ar", "patient", "ar", "today"],
    ["patient-en", "patient", "en", "today"],
    ["doctor-ar", "doctor", "ar", "patient"],
    ["doctor-en", "doctor", "en", "patient"],
    ["patients-ar", "doctor", "ar", "patients"],
    ["record-ar", "doctor", "ar", "record"],
    ["medicines-ar", "patient", "ar", "medicines"],
    ["more-ar", "patient", "ar", "more"],
    ["caregiver-home-ar", "caregiver", "ar", "caregiver-home"],
    ["caregiver-request-ar", "caregiver", "ar", "request-access"],
    ["dose-report-ar", "doctor", "ar", "dose-history"],
    ["dose-report-en", "doctor", "en", "dose-history"],
  ]) {
    await layout(role, lang, route);
    await shot(name);
  }
  console.log("Initial review screenshots saved.");
  const roleRoutes = {
    patient: [
      "today",
      "dose-saved",
      "skip",
      "queue",
      "upcoming",
      "medicines",
      "medicine",
      "more",
      "record",
      "prescription",
      "versions",
      "original",
      "self-name",
      "self-time",
      "self-review",
      "self-saved",
      "personal",
      "archive-personal",
      "visit-new",
      "visit-saved",
      "visit",
      "profile",
      "dose-history",
      "dose-day",
      "dose-medicine",
      "dose-loading",
      "dose-error",
      "dose-partial",
      "care",
      "care-request",
      "connection",
      "revoke",
      "family",
      "family-revoke",
      "share-id",
      "settings",
      "language",
      "reminders",
      "account",
      "security",
      "password",
      "sessions",
      "privacy",
      "delete-account",
      "help",
      "notifications",
      "box",
      "box-slots",
      "box-slot",
      "signin",
      "register",
      "verify-email",
      "forgot",
      "today-empty",
      "no-treatment",
      "load-error",
      "loading",
      "connection-error",
    ],
    doctor: [
      "patients",
      "patient",
      "patient-other",
      "record",
      "prescription",
      "versions",
      "original",
      "prescriptions",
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
      "request-access",
      "requests",
      "doctor-more",
      "settings",
      "account",
      "security",
      "help",
      "access-lost",
      "load-error",
    ],
    caregiver: [
      "request-access",
      "requests",
      "caregiver-home",
      "caregiver-patient",
      "record",
      "prescription",
      "versions",
      "personal",
      "dose-history",
      "dose-day",
      "dose-medicine",
      "dose-loading",
      "dose-error",
      "dose-partial",
      "alerts",
      "caregiver-more",
      "settings",
      "help",
      "access-lost",
      "read-only",
    ],
  };
  for (const [role, routes] of Object.entries(roleRoutes)) {
    for (const lang of ["ar", "en"])
      for (const route of routes) await layout(role, lang, route);
    console.log("Rendered", role, "routes in both languages.");
  }
  for (const [role, route] of [
    ["patient", "today"],
    ["patient", "medicines"],
    ["patient", "self-time"],
    ["doctor", "patient"],
    ["doctor", "patients"],
    ["doctor", "rx-medicine"],
    ["doctor", "rx-review"],
    ["caregiver", "caregiver-patient"],
    ["caregiver", "caregiver-home"],
    ["caregiver", "request-access"],
    ["doctor", "dose-history"],
    ["caregiver", "dose-day"],
    ["doctor", "dose-medicine"],
    ["caregiver", "requests"],
    ["doctor", "dose-error"],
    ["doctor", "dose-partial"],
  ])
    for (const lang of ["ar", "en"]) {
      await layout(role, lang, route, 320, 740);
      await layout(role, lang, route, 390, 844, true);
    }
  console.log("Checking connected mobile journeys.");
  await reset();
  await layout("patient", "ar", "today");
  assert.equal(
    await evaluate(
      'document.querySelector("[data-act=take]").getBoundingClientRect().bottom<=document.querySelector("#app-nav").getBoundingClientRect().top',
    ),
    true,
    "Primary dose action visible without scrolling",
  );
  await click("[data-act=take]");
  await routeIs("dose-saved");
  await go("today");
  assert.equal(
    await evaluate('!!document.querySelector("[data-act=take]")'),
    false,
  );
  await go("dose-history");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /9 من 11/,
  );
  await reset();
  await toggle("review-offline", true);
  await click("[data-act=take]");
  await routeIs("queue");
  await go("dose-history");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /لم يُضم/,
  );
  await go("queue");
  await toggle("review-offline", false);
  await click("[data-act=sync]");
  await routeIs("dose-saved");
  await reset();
  await toggle("review-offline", true);
  await go("skip");
  await click("[data-act=skip]");
  await routeIs("queue");
  await toggle("review-offline", false);
  await click("[data-act=sync]");
  await routeIs("today");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /عدم تناول/,
    "Offline skip preserves its original intent",
  );
  await reset();
  await go("self-name");
  await fill({
    name: "Fictional Medicine Z",
    dose: "Existing amount",
    instructions: "Exact <text> & instructions\nSecond line",
  });
  await submit();
  await routeIs("self-time");
  await click("[name=frequency][value=days]");
  await evaluate(
    'document.querySelectorAll("[name=days]").forEach(x=>x.checked=x.value==="2")',
  );
  await fill({ start: "2026-10-19", end: "2026-10-18" });
  await submit();
  await routeIs("self-time");
  assert.equal(
    await evaluate(
      'document.querySelector("[name=end]").closest("details").open',
    ),
    true,
  );
  await fill({ end: "2026-10-25" });
  await submit();
  await routeIs("self-review");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /الثلاثاء/,
  );
  await click("[data-act=save-personal]");
  await go("personal");
  assert.equal(
    await evaluate('document.querySelector(".instructions").textContent'),
    "Exact <text> & instructions\nSecond line",
  );
  await go("archive-personal");
  await click("[data-act=archive-personal]");
  await go("medicines");
  assert.equal(
    await evaluate(
      'document.querySelector("#screen").textContent.includes("Fictional Medicine Z")',
    ),
    false,
  );
  await go("record");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /مؤرشف/,
  );
  await reset("doctor");
  await go("record");
  await click('[data-rx="RX-1019"]');
  await routeIs("prescription");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /هالة عادل/,
  );
  assert.equal(
    await evaluate('!!document.querySelector("[data-act=save-rx]")'),
    false,
  );
  await go("patient");
  await click("[data-act=start-rx]");
  await fill({
    diagnosis: "Fictional diagnosis",
    start: "2026-10-19",
    end: "2026-10-25",
  });
  await submit();
  await routeIs("rx-medicine");
  await fill({
    name: "Example A",
    dose: "500 mg",
    duration: "7",
    instructions: "Exact doctor instructions A",
  });
  await click("[name=frequency][value=days]");
  await click("button[value=another]");
  await routeIs("rx-medicine");
  assert.equal(
    await evaluate('document.querySelector("[name=name]").value'),
    "Example A",
    "An incomplete schedule cannot advance to another medicine",
  );
  assert.equal(
    await evaluate('document.querySelector(".error-box").hidden'),
    false,
  );
  await evaluate(
    "document.querySelector('[name=days][value=\"1\"]').checked=true",
  );
  await click("[data-act=add-time]");
  await fill({ time0: "08:00", time1: "08:00" });
  await click("button[value=another]");
  await routeIs("rx-medicine");
  assert.equal(
    await evaluate('document.querySelector(".error-box").hidden'),
    false,
  );
  await fill({ time1: "20:00" });
  await shot("medicine-with-times-ar");
  await click("button[value=another]");
  await routeIs("rx-medicine");
  assert.equal(
    await evaluate('document.querySelector("[name=name]").value'),
    "",
    "The next medicine starts with its own details and schedule",
  );
  assert.equal(
    await evaluate('document.querySelector("[name=frequency]:checked").value'),
    "daily",
  );
  assert.equal(
    await evaluate('document.querySelectorAll("[name^=time]").length'),
    1,
  );
  await fill({
    name: "Example B",
    dose: "1 tablet",
    duration: "14",
    instructions: "Exact doctor instructions B",
  });
  await click("[name=frequency][value=prn]");
  await submit();
  await routeIs("rx-review");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /Exact doctor instructions A/,
  );
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /Exact doctor instructions B/,
  );
  await click('[data-act=edit-rx-medicine][data-medicine-index="0"]');
  await routeIs("rx-medicine");
  assert.equal(
    await evaluate('document.querySelector("[name=name]").value'),
    "Example A",
  );
  assert.equal(
    await evaluate('document.querySelector("[name=frequency]:checked").value'),
    "days",
  );
  assert.equal(
    await evaluate('document.querySelector("[name=time1]").value'),
    "20:00",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('[name=days][value=\"1\"]').checked",
    ),
    true,
  );
  await fill({ time1: "21:00" });
  await submit();
  await routeIs("rx-review");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /21:00/,
  );
  await click('[data-act=edit-rx-medicine][data-medicine-index="1"]');
  await routeIs("rx-medicine");
  assert.equal(
    await evaluate('document.querySelector("[name=frequency]:checked").value'),
    "prn",
    "Editing one medicine does not overwrite another medicine’s schedule",
  );
  await submit();
  await routeIs("rx-review");
  await go("rx-schedule");
  await routeIs("rx-medicine");
  assert.equal(
    await evaluate("location.hash"),
    "#rx-medicine",
    "Old schedule bookmarks open the combined editor",
  );
  await submit();
  await shot("prescription-review-ar");
  await toggle("review-offline", true);
  await click("[data-act=save-rx]");
  await routeIs("rx-uncertain");
  await toggle("review-offline", false);
  await click("[data-act=save-rx]");
  await routeIs("rx-saved");
  await go("prescription");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /Example B/,
    "All medicines survive save and detail reading",
  );
  await go("rx-review");
  await click("[data-act=save-rx]");
  assert.equal(
    await evaluate(
      'JSON.parse(sessionStorage.getItem("smart-medication-original-mobile-v1:doctor")).created.length',
    ),
    1,
    "Retry of an unchanged command is not a second prescription",
  );
  await go("patient");
  await toggle("review-access", true);
  await routeIs("access-lost");
  assert.equal(
    await evaluate(
      'document.querySelector("#phone").textContent.includes("ليلى")',
    ),
    false,
    "No patient information after lost sharing",
  );
  await go("record");
  await routeIs("access-lost");
  await reset("caregiver");
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  assert.equal(
    await evaluate(
      'document.querySelector("#app-footer a").hash === "#request-access"',
    ),
    true,
  );
  await click('[href="#request-access"]');
  await routeIs("request-access");
  await fill({ patientId: "invalid" });
  await submit();
  await routeIs("request-access");
  assert.equal(
    await evaluate('document.querySelector(".error-box").hidden'),
    false,
  );
  await fill({ patientId: "00000000-0000-4000-8000-000000000099" });
  await toggle("review-offline", true);
  await submit();
  await routeIs("request-access");
  assert.equal(
    await evaluate(
      'JSON.parse(sessionStorage.getItem("smart-medication-original-mobile-v1:caregiver")).accessRequests?.length || 0',
    ),
    0,
  );
  await toggle("review-offline", false);
  await submit();
  await routeIs("requests");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /بانتظار الموافقة/,
  );
  assert.equal(
    await evaluate(
      'document.querySelector("#screen").textContent.includes("ليلى")',
    ),
    false,
    "Pending request reveals no patient name",
  );
  assert.equal(
    await evaluate('document.querySelectorAll("#screen a").length'),
    0,
    "Pending request reveals no medical links",
  );
  assert.equal(
    await evaluate(
      'JSON.parse(sessionStorage.getItem("smart-medication-original-mobile-v1:caregiver")).accessRequests[0].canReceiveAlerts',
    ),
    false,
  );
  await shot("caregiver-pending-ar");
  await go("request-access");
  await fill({ patientId: "00000000-0000-4000-8000-000000000099" });
  await submit();
  await routeIs("request-access");
  assert.match(
    await evaluate('document.querySelector(".error-box").textContent'),
    /بالفعل/,
  );
  assert.equal(
    await evaluate(
      'JSON.parse(sessionStorage.getItem("smart-medication-original-mobile-v1:caregiver")).accessRequests.length',
    ),
    1,
  );
  await go("caregiver-home");
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll("#screen a")].filter(link => link.hash === "#caregiver-patient").length',
    ),
    1,
    "Pending requests never become accepted patients automatically",
  );
  await click('[href="#caregiver-patient"]');
  await click('[href="#dose-history"]');
  await routeIs("dose-history");
  assert.equal(
    await evaluate('document.querySelector(".back-button").hash'),
    "#caregiver-patient",
  );
  assert.match(
    await evaluate(
      'document.querySelector("[data-report-fraction]").textContent',
    ),
    /8 من 10/,
  );
  assert.equal(
    await evaluate('document.querySelectorAll("[data-report-course]").length'),
    3,
  );
  await evaluate(
    'document.querySelector("#screen").scrollTop = document.querySelector("[data-report-course]").offsetTop - document.querySelector("#screen").offsetTop',
  );
  await shot("dose-report-medicines-ar");
  await click('[data-report-course="RX-1024"]');
  await routeIs("dose-medicine");
  assert.equal(
    await evaluate('document.querySelectorAll("[data-dose-status]").length'),
    12,
  );
  const courseSummary = await evaluate(
    'document.querySelector("[data-report-fraction]").textContent',
  );
  await evaluate(
    '(()=>{const input=document.querySelector("[name=reportStatus]");input.value="missed";input.dispatchEvent(new Event("change",{bubbles:true}));})()',
  );
  await frames();
  assert.equal(
    await evaluate('document.querySelectorAll("[data-dose-status]").length'),
    1,
  );
  assert.equal(
    await evaluate(
      'document.querySelector("[data-dose-status]").dataset.doseStatus',
    ),
    "missed",
  );
  assert.equal(
    await evaluate(
      'document.querySelector("[data-report-fraction]").textContent',
    ),
    courseSummary,
    "Detail filter does not change course totals",
  );
  await evaluate(
    'document.querySelector("#screen").scrollTop = document.querySelector("[name=reportStatus]").offsetTop - document.querySelector("#screen").offsetTop',
  );
  await shot("dose-unconfirmed-ar");
  await click('[data-rx="RX-1024"]');
  await routeIs("prescription");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /RX-1024/,
  );
  await go("dose-history");
  await click('[data-report-day="2026-10-14"]');
  await routeIs("dose-day");
  assert.equal(
    await evaluate('document.querySelectorAll("[data-dose-status]").length'),
    2,
  );
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /10:15/,
  );
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /135/,
  );
  await evaluate(
    'document.querySelector("#screen").scrollTop = document.querySelector("[name=reportStatus]").offsetTop - document.querySelector("#screen").offsetTop',
  );
  await shot("dose-day-ar");
  await go("dose-history");
  await evaluate(
    '(()=>{const input=document.querySelector("[name=reportPeriod]");input.value="today";input.dispatchEvent(new Event("change",{bubbles:true}));})()',
  );
  await frames();
  assert.match(
    await evaluate(
      'document.querySelector("[data-report-fraction]").textContent',
    ),
    /لا توجد جرعات قابلة للتقييم/,
  );
  assert.equal(
    await evaluate('document.querySelector(".report-percentage")'),
    null,
  );
  await shot("dose-pending-ar");
  await evaluate(
    '(()=>{const input=document.querySelector("[name=reportPeriod]");input.value="previous";input.dispatchEvent(new Event("change",{bubbles:true}));})()',
  );
  await frames();
  assert.equal(
    await evaluate('document.querySelectorAll("[data-report-course]").length'),
    0,
  );
  assert.equal(
    await evaluate('document.querySelector(".report-percentage")'),
    null,
  );
  await shot("dose-empty-ar");
  await go("dose-loading");
  assert.equal(
    await evaluate('document.querySelector("[data-report-fraction]")'),
    null,
  );
  await go("dose-error");
  assert.equal(
    await evaluate('document.querySelector("[data-report-fraction]")'),
    null,
  );
  await go("dose-history");
  await evaluate(
    '(()=>{const input=document.querySelector("[name=reportPeriod]");input.value="week";input.dispatchEvent(new Event("change",{bubbles:true}));})()',
  );
  await frames();
  await go("dose-partial");
  assert.equal(
    await evaluate('document.querySelectorAll("[data-dose-status]").length'),
    4,
  );
  assert.equal(
    await evaluate(
      'document.querySelectorAll("[data-report-course],[data-report-day]").length',
    ),
    0,
  );
  assert.match(
    await evaluate(
      'document.querySelector("[data-report-fraction]").textContent',
    ),
    /8 من 10/,
  );
  await shot("dose-partial-ar");
  await toggle("review-access", true);
  for (const reportRoute of [
    "dose-history",
    "dose-day",
    "dose-medicine",
    "dose-loading",
    "dose-error",
    "dose-partial",
  ]) {
    await go(reportRoute);
    await routeIs("access-lost");
    assert.equal(
      await evaluate(
        'document.querySelector("#phone").textContent.includes("ليلى")',
      ),
      false,
    );
  }
  await reset("caregiver");
  assert.equal(
    await evaluate('!!document.querySelector("[data-act=take]")'),
    false,
  );
  await go("skip");
  await routeIs("read-only");
  await go("rx-review");
  await routeIs("read-only");
  await reset();
  await go("care");
  await click('[href="#connection"][data-connection="hala"]');
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /هالة عادل/,
  );
  await go("revoke");
  await click("[data-act=revoke]");
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /توقفت المشاركة/,
  );
  await go("care");
  await click('[href="#connection"][data-connection="omar"]');
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /المشاركة مقبولة/,
  );
  await go("box-slots");
  await click('[data-slot="2"]');
  assert.match(
    await evaluate('document.querySelector("#screen").textContent'),
    /القسم 2/,
  );
  assert.equal(
    await evaluate(
      'document.querySelector("#screen").textContent.includes("Samplecillin")',
    ),
    false,
  );
  await reset("doctor");
  await go("patient");
  await layout("doctor", "ar", "patient", 390, 844, true);
  await shot("doctor-large-ar");
  await reset();
  await command("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1150,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const loaded = once("Page.loadEventFired");
  await command("Page.navigate", { url: "http://127.0.0.1:8766/" });
  await loaded;
  await evaluate("document.fonts.ready.then(()=>true)");
  await frames();
  await shot("review");
  await writeFile(
    path.join(output, "report.json"),
    JSON.stringify(
      {
        layouts,
        roles: Object.keys(roleRoutes),
        languages: ["ar", "en"],
        interactiveJourneys: "passed",
        errors,
      },
      null,
      2,
    ) + "\n",
  );
  assert.deepEqual(
    errors,
    [],
    "Layout/runtime problems: " + JSON.stringify(errors.slice(0, 8)),
  );
  console.log("PASS:", layouts, "layouts and connected fictional journeys.");
} catch (error) {
  await shot("failure").catch(() => {});
  await writeFile(
    path.join(output, "failure.json"),
    JSON.stringify({ message: error.message, layouts, errors }, null, 2),
  );
  throw error;
} finally {
  await command("Browser.close").catch(() => {});
  ws.close();
}
