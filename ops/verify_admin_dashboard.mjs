// Actual browser/API journeys. Requires a separately provisioned disposable API and fixture file.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import path from "node:path";

const input = process.env.ADMIN_REVIEW_FIXTURES;
if (!input)
  throw new Error(
    "Set ADMIN_REVIEW_FIXTURES to the private synthetic fixture JSON",
  );
const fixture = JSON.parse(await readFile(input, "utf8"));
assert.equal(fixture.marker, "dawak-disposable-admin-review");
const origin = new URL(fixture.origin);
assert.ok(["127.0.0.1", "localhost"].includes(origin.hostname));
assert.equal(origin.protocol, "http:");
assert.ok(
  Number(origin.port) > 1024 && origin.port !== "8080",
  "Never run against the normal application",
);
assert.equal(fixture.owner.email, "dashboard-review-owner@example.com");
const cdp = new URL(fixture.cdpOrigin);
assert.ok(["127.0.0.1", "localhost"].includes(cdp.hostname));
const output = path.resolve(".local-build/dawak-admin-ui");
await mkdir(output, { recursive: true });
const target = await (
  await fetch(cdp.origin + "/json/new?about:blank", { method: "PUT" })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});
let sequence = 0;
const pending = new Map(),
  errors = [],
  violations = [],
  checks = [],
  screenshots = [];
ws.addEventListener("message", ({ data }) => {
  const event = JSON.parse(data);
  if (event.id) {
    const request = pending.get(event.id);
    if (!request) return;
    clearTimeout(request.timer);
    pending.delete(event.id);
    event.error
      ? request.reject(new Error(JSON.stringify(event.error)))
      : request.resolve(event.result);
  }
  if (event.method === "Runtime.exceptionThrown")
    errors.push(
      event.params.exceptionDetails.exception?.description ||
        event.params.exceptionDetails.text,
    );
  if (
    event.method === "Log.entryAdded" &&
    /content security policy|refused to|invalid regular expression/i.test(
      event.params.entry.text,
    )
  )
    violations.push(event.params.entry.text);
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++sequence,
      timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("CDP timeout: " + method));
      }, 30000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails)
    throw new Error(
      r.exceptionDetails.exception?.description || r.exceptionDetails.text,
    );
  return r.result?.value;
};
const wait = async (expression) => {
  const until = Date.now() + 25000;
  while (Date.now() < until) {
    if (await evaluate(expression)) return;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error("Browser condition failed: " + expression);
};
const click = async (selector) => {
  await wait(
    `!!document.querySelector(${JSON.stringify(selector)}) && !document.querySelector(${JSON.stringify(selector)}).disabled`,
  );
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
};
const fill = async (selector, value) => {
  await wait(`!!document.querySelector(${JSON.stringify(selector)})`);
  await evaluate(
    `(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
};
const check = async (selector) => {
  await evaluate(
    `(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
};
const nav = async (name) => {
  await evaluate(`location.hash=${JSON.stringify(name)}`);
  await wait(
    `document.querySelector('#page-title').textContent===${JSON.stringify({ applications: "طلبات الأطباء", accounts: "الحسابات", devices: "الأجهزة الذكية", activity: "سجل الإجراءات", operations: "حالة النظام", overview: "نظرة عامة" }[name])} && document.querySelector('#view-content').getAttribute('aria-busy')==='false'`,
  );
  assert.equal(
    await evaluate(`document.querySelector('#page-error').hidden`),
    true,
  );
};
const screenshot = async (name) => {
  await evaluate("document.fonts.ready");
  const image = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  await writeFile(
    path.join(output, name + ".png"),
    Buffer.from(image.data, "base64"),
  );
  screenshots.push(name);
};
const call = async (route, body, token, expected = 200) => {
  const r = await fetch(origin.origin + route, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.equal(r.status, expected, "Live API " + route);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
};
const loginApi = (user) =>
  call("/auth/login", { email: user.email, password: user.password });
async function login(user) {
  await fill('#login-form [name="email"]', user.email);
  await fill('#login-form [name="password"]', user.password);
  await click('#login-form button[type="submit"]');
}
async function filter(q) {
  await fill('#filter-form [name="q"]', q);
  await evaluate(`document.querySelector('#filter-form').requestSubmit()`);
  await wait(
    `document.querySelector('#view-content').getAttribute('aria-busy')==='false' && !document.querySelector('.loading')`,
  );
}
async function reason(value) {
  await fill('#mutation-form [name="reason"]', value);
  if (
    await evaluate(
      `!!document.querySelector('#mutation-form [name="acknowledged"]')`,
    )
  )
    await check('#mutation-form [name="acknowledged"]');
}
async function commit() {
  await click('#mutation-form button[type="submit"]');
  await wait(
    `!document.querySelector('#action-dialog').open && document.querySelector('#view-content').getAttribute('aria-busy')==='false'`,
  );
}
async function accountAction(action) {
  await click(`[data-action="account"][data-id="${fixture.patient.id}"]`);
  await click(`[data-action="${action}"]`);
}

try {
  await Promise.all([
    send("Page.enable"),
    send("Runtime.enable"),
    send("Log.enable"),
  ]);
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1024,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.navigate", { url: origin.origin + "/admin/" });
  await wait(`!!document.querySelector('#login-form')`);
  await screenshot("01-login-desktop");
  await login(fixture.patient);
  await wait(`!document.querySelector('#login-error').hidden`);
  assert.equal(
    await evaluate(`document.querySelector('#workspace').hidden`),
    true,
  );
  checks.push("ordinary account denied");
  await login(fixture.owner);
  await wait(
    `!document.querySelector('#workspace').hidden && document.querySelector('#view-content .metrics')`,
  );
  await screenshot("02-overview-desktop");
  assert.equal(
    await evaluate(`document.documentElement.scrollWidth<=innerWidth`),
    true,
  );
  checks.push("overview and real registration chart");
  assert.equal(
    await evaluate(
      `document.querySelector('.wordmark img').complete && document.querySelector('.wordmark img').naturalWidth>0`,
    ),
    true,
  );

  await nav("applications");
  await click(
    `[data-action="application"][data-id="${fixture.doctor.applicationId}"]`,
  );
  await screenshot("03-doctor-review");
  // The applicant edits credentials after the operator has loaded them.
  let doctor = await loginApi(fixture.doctor);
  await call(
    "/api/doctor-applications",
    {
      licenseNumber: "LIC-DW-1001-UPDATED",
      specialty: "أمراض القلب",
      hospitalName: "عيادة اختبار دواك",
    },
    doctor.accessToken,
    201,
  );
  await reason("تحقق مستقل من الترخيص");
  await click('#mutation-form button[type="submit"]');
  await wait(`!document.querySelector('#dialog-error').hidden`);
  assert.equal(
    await evaluate(
      `document.querySelector('#mutation-form button[type="submit"]').disabled`,
    ),
    true,
  );
  checks.push("stale professional revision rejected in browser");
  await click('[data-action="close-dialog"]');
  await click("#refresh");
  await wait(
    `document.querySelector('#view-content').getAttribute('aria-busy')==='false'`,
  );
  await click(
    `[data-action="application"][data-id="${fixture.doctor.applicationId}"]`,
  );
  await reason("تم التحقق من الترخيص بشكل مستقل");
  await commit();
  doctor = await loginApi(fixture.doctor);
  assert.equal(doctor.role, "doctor");
  checks.push("doctor approved through real UI/API");
  await click(
    `[data-action="application"][data-id="${fixture.secondDoctor.applicationId}"]`,
  );
  await fill('#mutation-form [name="decision"]', "rejected");
  await reason("يلزم تصحيح رقم الترخيص");
  await commit();
  assert.equal(
    await evaluate(
      `document.querySelectorAll('[data-action="application"]').length`,
    ),
    0,
  );
  checks.push("doctor rejection and pending empty state");

  await nav("accounts");
  assert.equal(
    await evaluate(`document.querySelectorAll('tbody tr').length`),
    25,
  );
  await click('[data-action="next"]');
  await wait(
    `document.querySelector('#view-content').getAttribute('aria-busy')==='false'`,
  );
  checks.push("server-side account pagination");
  await filter(fixture.xss.email);
  assert.equal(
    await evaluate(
      `!!document.querySelector('img[src="x"]') || !!window.__dashboardInjected`,
    ),
    false,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('tbody').textContent.includes('<img')`,
    ),
    true,
  );
  checks.push("untrusted account data escaped");
  await filter(fixture.patient.email);
  let patient = await loginApi(fixture.patient);
  await accountAction("account-sessions");
  await reason("هاتف اختبار مفقود");
  await commit();
  await call("/users", undefined, patient.accessToken, 401);
  patient = await loginApi(fixture.patient);
  checks.push("session revocation enforced by real API");
  await accountAction("account-status");
  await reason("تعليق اختبار مؤقت");
  await commit();
  await call("/users", undefined, patient.accessToken, 401);
  await call(
    "/auth/login",
    { email: fixture.patient.email, password: fixture.patient.password },
    undefined,
    401,
  );
  await accountAction("account-status");
  await reason("انتهاء اختبار التعليق");
  await commit();
  patient = await loginApi(fixture.patient);
  checks.push("suspend and reactivate through real UI/API");
  await screenshot("04-account-management");

  await nav("devices");
  await click('[data-action="provision"]');
  await fill('#mutation-form [name="serial"]', "DW-REVIEW-0001");
  await fill('#mutation-form [name="slotCount"]', "7");
  await click('#mutation-form button[type="submit"]');
  await wait(`!!document.querySelector('#device-credential')`);
  const firstKey = await evaluate(
    `document.querySelector('#device-credential').textContent`,
  );
  assert.match(firstKey, /^box_/);
  assert.equal(
    await evaluate(`localStorage.length===0 && sessionStorage.length===0`),
    true,
  );
  await check("#credential-saved");
  await click("#credential-close");
  await wait(`!!document.querySelector('[data-action="device"]')`);
  await call("/api/hardware/heartbeat", {}, firstKey);
  await click('[data-action="device"]');
  await click('[data-action="device-rotate"]');
  await reason("تجديد مفتاح جهاز الاختبار");
  await click('#mutation-form button[type="submit"]');
  await wait(`!!document.querySelector('#device-credential')`);
  const secondKey = await evaluate(
    `document.querySelector('#device-credential').textContent`,
  );
  assert.notEqual(secondKey, firstKey);
  await check("#credential-saved");
  await click("#credential-close");
  await call("/api/hardware/heartbeat", {}, firstKey, 401);
  await call("/api/hardware/heartbeat", {}, secondKey);
  await click('[data-action="device"]');
  await click('[data-action="device-revoke"]');
  await reason("نهاية اختبار الجهاز");
  await commit();
  await call("/api/hardware/heartbeat", {}, secondKey, 401);
  checks.push("device provision, one-time key, rotation and revocation");
  await screenshot("05-devices");

  await nav("activity");
  await filter("ACCOUNT_SUSPENDED");
  await click('[data-action="event"]');
  assert.equal(
    await evaluate(
      `document.querySelector('#event-details').textContent.includes('تعليق اختبار مؤقت')`,
    ),
    true,
  );
  await screenshot("06-audit-detail");
  await click('[data-action="close-dialog"]');
  checks.push("audited administrative reasons");
  await nav("operations");
  await screenshot("07-operations");
  checks.push("live operating indicators");

  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await nav("overview");
  await screenshot("08-overview-mobile");
  assert.equal(
    await evaluate(`document.documentElement.scrollWidth<=innerWidth`),
    true,
  );
  await nav("accounts");
  await screenshot("09-accounts-mobile");
  assert.equal(
    await evaluate(`document.documentElement.scrollWidth<=innerWidth`),
    true,
  );
  checks.push("390px responsive layout");
  await click("#logout");
  await wait(`!document.querySelector('#login-view').hidden`);
  assert.equal(
    await evaluate(
      `document.querySelector('#view-content').textContent==='' && document.querySelector('#dialog-content').textContent==='' && localStorage.length===0 && sessionStorage.length===0`,
    ),
    true,
  );
  checks.push("logout clears private rendered state");
  await login(fixture.owner);
  await wait(
    `!document.querySelector('#workspace').hidden && !document.querySelector('.loading')`,
  );
  await send("Page.reload");
  await wait(
    `!!document.querySelector('#login-view') && !document.querySelector('#login-view').hidden`,
  );
  checks.push("reload requires a new sign-in");
  assert.deepEqual(errors, []);
  assert.deepEqual(violations, []);
  await writeFile(
    path.join(output, "report.json"),
    JSON.stringify(
      {
        passed: true,
        checks,
        screenshots,
        runtimeErrors: errors,
        cspViolations: violations,
        isolatedApi: origin.origin,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    JSON.stringify({
      passed: true,
      checks: checks.length,
      screenshots: screenshots.length,
      output,
    }),
  );
} catch (error) {
  await writeFile(
    path.join(output, "failure.json"),
    JSON.stringify(
      { message: error.message, errors, violations, completedChecks: checks },
      null,
      2,
    ),
  );
  try {
    await screenshot("failure");
  } catch {}
  throw error;
} finally {
  ws.close();
}
