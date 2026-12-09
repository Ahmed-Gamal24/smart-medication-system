// Verify the shareable static UI, not clinical behaviour or native delivery.
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import { runInNewContext } from "node:vm";
const design = new URL("../", import.meta.url),
  output = new URL(
    "../../.local-build/current-design-review/",
    import.meta.url,
  );
await mkdir(output, { recursive: true });
await rm(new URL("failure.json", output), { force: true });
await rm(new URL("failure.png", output), { force: true });
const context = { window: {}, URLSearchParams };
runInNewContext(
  await readFile(new URL("screen-catalog.js", design), "utf8"),
  context,
);
const screens = context.window.DawakScreens;
const navigation = await readFile(
  new URL("../../mobile/src/core/navigation.ts", import.meta.url),
  "utf8",
);
const destinations = [
  ...navigation.split("export type RouteParams")[0].matchAll(/\| '([^']+)'/g),
].map((m) => m[1]);
for (const route of destinations)
  assert.ok(
    screens.some((s) => s.screen === route),
    "Missing route: " + route,
  );
const origin = process.env.DESIGN_PREVIEW_ORIGIN || "http://127.0.0.1:8773/";
assert.equal(new URL(origin).hostname, "127.0.0.1");
const target = await (
  await fetch("http://127.0.0.1:9240/json/new?about:blank", { method: "PUT" })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => {
  ws.onopen = r;
  ws.onerror = j;
});
let serial = 0;
const pending = new Map(),
  errors = [],
  missing = [],
  requests = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const p = pending.get(m.id);
    if (p) {
      clearTimeout(p.timer);
      pending.delete(m.id);
      m.error ? p.reject(m.error) : p.resolve(m.result);
    }
  }
  if (m.method === "Runtime.exceptionThrown")
    errors.push(m.params.exceptionDetails);
  if (
    m.method === "Network.responseReceived" &&
    m.params.response.status >= 400
  )
    missing.push(m.params.response.url);
  if (m.method === "Network.requestWillBeSent")
    requests.push(m.params.request.url);
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(
      () => reject(Error("CDP timeout: " + method)),
      20000,
    );
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = async (expression) => {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression)) return;
    await delay(100);
  }
  throw Error(
    "UI wait: " +
      expression +
      "\n" +
      (await evaluate("document.body.innerText")),
  );
};
const click = async (label) => {
  const result = await evaluate(
    `(()=>{const el=[...document.querySelectorAll('[role=button],[role=tab],[role=radio],button')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}||e.innerText===${JSON.stringify(label)});if(!el)return false;el.scrollIntoView({block:'center'});el.click();return true})()`,
  );
  assert.ok(result, "Missing action: " + label);
  await delay(200);
};
const snapshot = async (name) => {
  await evaluate("document.fonts.ready");
  const result = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  await writeFile(
    new URL(name + ".png", output),
    Buffer.from(result.data, "base64"),
  );
};
const checks = [];
try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Page.bringToFront");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  for (const entry of screens) {
    const url = new URL(context.window.DawakScreenUrl(entry), origin).href;
    await send("Page.navigate", { url });
    await wait(
      `location.href===${JSON.stringify(url)} && document.readyState==='complete' && ${entry.screen === "splash" ? 'document.querySelectorAll("img").length>0' : 'typeof window.__designNavigate === "function"'}`,
    );
    await delay(180);
    const text = await evaluate("document.body.innerText");
    assert.ok(text.length > 30, entry.id + ": blank");
    assert.ok(
      !text.includes("Unsupported fictional UI fixture") &&
        !text.includes("Unable to load application fonts"),
      entry.id + ": fixture/font error",
    );
    assert.ok(
      !text.includes("تحقق من الاتصال") &&
        !text.includes("تعذر الاتصال بالخادم"),
      entry.id + ": connection error",
    );
    assert.equal(
      await evaluate("document.documentElement.scrollWidth>innerWidth+2"),
      false,
      entry.id + ": overflow",
    );
    await wait("[...document.images].every(img=>img.complete)");
    const images = await evaluate(
      "[...document.images].filter(img=>img.complete&&img.naturalWidth===0).map(img=>img.src)",
    );
    assert.deepEqual(images, [], entry.id + ": broken images");
    if (entry.query.platform === "android")
      assert.ok(
        text.includes("منبّه الدواء بيرن") &&
          text.includes("إعدادات ظهور المنبّه"),
        "Android reminder branch",
      );
    if (entry.query.platform === "ios")
      assert.ok(text.includes("على iPhone"), "iPhone reminder branch");
    await snapshot(entry.id);
    checks.push({ id: entry.id, route: entry.screen, role: entry.role, text });
  }
  // Real callbacks through the review's native-dialog adapter.
  const today = screens.find(
    (s) => s.role === "patient" && s.screen === "today" && !s.query.reauth,
  );
  await send("Page.navigate", {
    url: new URL(context.window.DawakScreenUrl(today), origin).href,
  });
  await wait('document.body.innerText.includes("Sample medicine A")');
  await click("خيارات الجرعة");
  await wait('!!document.querySelector("#design-native-dialog[open]")');
  await snapshot("dose-options-dialog");
  await click("إلغاء");
  const rx = screens.find((s) => s.query.view === "prescriptions");
  await send("Page.navigate", {
    url: new URL(context.window.DawakScreenUrl(rx), origin).href,
  });
  await wait('document.body.innerText.includes("د. عمر حسن")');
  await click("خيارات الروشتة · د. عمر حسن");
  await wait('document.body.innerText.includes("تصدير PDF")');
  await snapshot("prescription-options");
  const directory = screens.find((s) => s.screen === "discover");
  await send("Page.navigate", {
    url: new URL(context.window.DawakScreenUrl(directory), origin).href,
  });
  await wait('document.body.innerText.includes("عيادة المهندسين")');
  await click("خريطة");
  await wait(`!!document.querySelector('iframe[title="خريطة العيادات"]')`);
  await snapshot("directory-map");
  for (const role of ["patient", "doctor", "caregiver"]) {
    const entry = screens.find(
      (s) =>
        s.role === role &&
        s.screen === (role === "patient" ? "today" : "patients"),
    );
    await send("Page.navigate", {
      url: new URL(context.window.DawakScreenUrl(entry, "en"), origin).href,
    });
    await wait('typeof window.__designNavigate === "function"');
    await wait(
      `document.body.innerText.includes(${JSON.stringify(role === "patient" ? "My medicines" : "Patients")})`,
    );
    await snapshot(role + "-english");
  }
  for (const name of [
    "verify-email",
    "reset-password",
    "change-email",
    "delete-account",
  ]) {
    await send("Page.navigate", {
      url: new URL(
        "account-pages/" + name + ".html#lang=ar&token=" + "A".repeat(43),
        origin,
      ).href,
    });
    await wait(
      'document.readyState === "complete" && !!document.querySelector("h1")',
    );
    assert.ok(
      (await evaluate("document.body.innerText")).includes("معاينة فقط"),
      "Account-page review label",
    );
    await snapshot(name);
  }
  // Catalogue is usable at both desktop and small-phone widths.
  for (const width of [1440, 390]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 600,
    });
    await send("Page.navigate", { url: origin });
    await wait('document.querySelectorAll("#screens a").length>60');
    await wait(
      'document.querySelector("iframe").contentDocument?.body?.innerText.includes("Sample medicine")',
    );
    assert.equal(
      await evaluate("document.documentElement.scrollWidth>innerWidth+2"),
      false,
      "Catalogue overflow " + width,
    );
    await snapshot("catalogue-" + width);
  }
  const liveAPI = requests.filter(
    (url) =>
      /^https?:/.test(url) &&
      /\/api\/|\/auth\/|\/patients\/|\/users\//.test(url) &&
      !url.startsWith(origin),
  );
  assert.deepEqual(liveAPI, [], "Unexpected API call");
  assert.deepEqual(errors, [], "Browser runtime errors");
  assert.deepEqual(missing, [], "Missing assets");
  const report = {
    passed: true,
    catalogueEntries: screens.length,
    mobileRoutes: destinations.length,
    checks,
    errors,
    missing,
    scope:
      "Actual RN views rendered with RN Web; synthetic API data; native/platform limits documented.",
  };
  await writeFile(
    new URL("report.json", output),
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify({
      passed: true,
      entries: screens.length,
      routes: destinations.length,
      output: output.pathname,
    }),
  );
} catch (error) {
  await snapshot("failure").catch(() => {});
  await writeFile(
    new URL("failure.json", output),
    JSON.stringify(
      {
        error: String(error),
        checks,
        errors,
        missing,
        text: await evaluate("document.body.innerText").catch(() => null),
      },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await send("Page.close").catch(() => {});
  ws.close();
}
