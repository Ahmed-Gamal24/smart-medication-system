// Export the current RN interface as an isolated, fictional, static review.
// All review hooks live in a temporary copy; application sources are never edited.
import { cp, mkdir, readFile, writeFile, rm, readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { createHash } from "node:crypto";

const design = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const project = path.dirname(design);
const appVersion = JSON.parse(await readFile(path.join(project, "mobile/package.json"), "utf8")).version;
const run = (command, args, cwd = project, env = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)),
    );
  });
await mkdir(path.join(project, ".local-build"), { recursive: true });
await run(process.execPath, ["mobile/scripts/ui-review/prepare.mjs"]);
const { directory } = JSON.parse(
  await readFile(
    path.join(project, ".local-build/mobile-v1-ui-workspace.json"),
    "utf8",
  ),
);
if (!directory.startsWith("/tmp/smart-medication-native-ui-"))
  throw new Error("Unexpected review directory");
const patch = async (file, before, after) => {
  const target = path.join(directory, file);
  const source = await readFile(target, "utf8");
  if (!source.includes(before))
    throw new Error(`Review hook needs updating: ${file}: ${before}`);
  await writeFile(target, source.replace(before, after));
};
await patch(
  "src/application/AppShell.tsx",
  "  const back = () => {",
  `
  useEffect(() => {
    if (!ready) return;
    const query = new URLSearchParams(location.search);
    const destination = query.get('screen');
    if (destination) navigate(destination as Destination, JSON.parse(query.get('params') || '{}'));
    (window as any).__designNavigate = navigate;
  }, [ready]);
  const back = () => {`,
);
await patch(
  "App.tsx",
  "  if (!loaded) return <BrandLoading />;",
  `  if (!loaded || new URLSearchParams(location.search).get('screen') === 'splash') return <BrandLoading fontsReady={loaded} />;`,
);
await patch(
  "src/screens/AuthScreen.tsx",
  "useState<'login' | 'register' | 'forgot'>('login')",
  "useState<'login' | 'register' | 'forgot'>((new URLSearchParams(location.search).get('view') as any) || 'login')",
);
await patch(
  "src/screens/AccountScreen.tsx",
  "useState<'main' | 'reminders' | 'security' | 'sessions'>('main')",
  "useState<'main' | 'reminders' | 'security' | 'sessions'>((new URLSearchParams(location.search).get('view') as any) || 'main')",
);
await patch(
  "src/screens/AccountScreen.tsx",
  "useState<'password' | 'email' | null>(null)",
  "useState<'password' | 'email' | null>((new URLSearchParams(location.search).get('mode') as any) || null)",
);
const accountFile = path.join(directory, "src/screens/AccountScreen.tsx");
let accountSource = await readFile(accountFile, "utf8");
accountSource = accountSource.replaceAll("Platform.OS", "displayPlatform");
accountSource = accountSource.replace(
  "  const w = useWords();",
  "  const w = useWords();\n  const displayPlatform = new URLSearchParams(location.search).get('platform') || Platform.OS;",
);
accountSource = accountSource.replace(
  "      medicationAlarmStatus()\n",
  "      (Platform.OS === 'web' && displayPlatform === 'android' ? Promise.resolve({enabled:true,exact:true,count:2,fullScreen:false,alarm:true}) : medicationAlarmStatus())\n",
);
await writeFile(accountFile, accountSource);
await patch(
  "src/screens/ComposerScreen.tsx",
  "[step, setStep] = useState(0)",
  "[step, setStep] = useState(Number(new URLSearchParams(location.search).get('step') || 0))",
);
await patch(
  "src/screens/ComposerScreen.tsx",
  "useState<DraftMedication[]>(() => [freshDrug()])",
  "useState<DraftMedication[]>(() => [{...freshDrug(), ...(new URLSearchParams(location.search).has('step') ? {drugName:'دواء تجريبي',dosage:'قرص واحد',instructions:'تعليمات تجريبية للمراجعة فقط'} : {})}])",
);
await patch(
  "src/screens/HistoryScreen.tsx",
  "[details, setDetails] = useState(false)",
  "[details, setDetails] = useState(new URLSearchParams(location.search).get('view') === 'details')",
);
await patch(
  "src/screens/TreatmentScreen.tsx",
  "useState<'medicines' | 'prescriptions'>('medicines')",
  "useState<'medicines' | 'prescriptions'>(new URLSearchParams(location.search).get('view') === 'prescriptions' ? 'prescriptions' : 'medicines')",
).catch((error) => {
  // Older versions use a different tab declaration; fail rather than silently drift.
  throw error;
});
await cp(
  path.join(design, "scripts/review-runtime.ts"),
  path.join(directory, "scripts/ui-review/review-runtime.ts"),
);
await patch(
  "index.ts",
  "import './scripts/ui-review/fixture';",
  "import './scripts/ui-review/fixture';\nimport './scripts/ui-review/review-runtime';",
);
let fixture = await readFile(
  path.join(directory, "scripts/ui-review/fixture.ts"),
  "utf8",
);
fixture = fixture.replaceAll("timezone: 'UTC'", "timezone: 'Africa/Cairo'");
fixture = fixture.replace(
  "let professional: any = null;",
  `let professional: any = role === 'doctor' || params.get('application') ? {
  id: 'professional-review', status: role === 'doctor' ? 'approved' : params.get('application'),
  licenseNumber: 'DEMO-LICENCE', specialty: 'cardiology', hospitalName: 'جهة عمل تجريبية',
  bio: 'نبذة مهنية تجريبية فقط', reviewReason: params.get('application') === 'rejected' ? 'استكمل البيانات المهنية وأعد إرسال الطلب.' : null, revision: 1
} : null;`,
);
fixture = fixture.replace(
  "  if (path === '/api/smart-boxes') return result([]);",
  `
  if (path === '/api/smart-boxes') return result(params.get('box') === 'paired' ? [{id:'demo-box',deviceName:'علبة تجريبية',deviceSerialNumber:'DEMO-BOX',paired:true,online:false}] : []);
  if (path === '/api/device-pairing/demo-box') return result({boxId:'demo-box',slotCount:3});
  if (path === '/api/box-compartments') return result([{id:'demo-slot',boxId:'demo-box',compartmentNumber:1,medicationId:med1,drugName:'Sample medicine A',dosage:'قرص واحد',locked:true}]);`,
);
fixture = fixture.replace(
  "  if (path === '/auth/login') return result({ ...session, reauthenticationRequired: false });",
  "  if (path === '/auth/login') { role = role === 'auth' ? 'patient' : role; user.role = role; return result({ ...session, role, reauthenticationRequired: false }); }",
);
fixture = fixture.replace(
  "  if (path.startsWith('/users/')) return result(user);",
  `
  if (path.startsWith('/users/')) return result(user);
  if (path === '/patients' || path.startsWith('/patients/p-profile')) return result(Object.assign(profile, body));
  if (path.startsWith('/caregivers/') && method === 'PUT') return result(body);
  if (path === '/api/doctor-patient-relations' && method === 'POST') return result({id:'demo-request',status:'pending'});
  if (path.startsWith('/api/notifications/') && method === 'PUT') return result({...body,id:path.split('/').pop()});
  if (['/auth/forgot-password','/auth/request-verification','/auth/change-email','/auth/logout-all','/api/device-pairing/claim'].includes(path)) return result({});
  if (path.startsWith('/auth/sessions/') && method === 'DELETE') return result({});
  if (path.startsWith('/api/personal-plans/') && path.endsWith('/archive')) {
    const rx=treatments.find(rx=>path.includes(rx.id)); if(rx){rx.status='archived';rx.remindersEnabled=false;} return result({});
  }`,
);
fixture = fixture.replace(
  "title: 'تنبيه تجريبي · Review notification',",
  "title: 'طلب مشاركة من طبيب', type: 'doctor_request', doctorRelationId: '99999999-9999-4999-8999-999999999999',",
);
await writeFile(path.join(directory, "scripts/ui-review/fixture.ts"), fixture);
const out = path.join(design, "current");
await rm(out, { recursive: true, force: true });
await run(
  process.execPath,
  [
    path.join(project, "mobile/node_modules/expo/bin/cli"),
    "export",
    "--platform",
    "web",
    "--output-dir",
    out,
  ],
  directory,
  {
    APP_VARIANT: "local-preview",
    EXPO_PUBLIC_API_URL: "http://127.0.0.1:18080",
    EXPO_PUBLIC_ACCOUNT_ORIGIN: "http://127.0.0.1:18080",
    CI: "1",
  },
);
// Expo emits absolute web paths. Keep the export relocatable inside a shared ZIP.
const htmlPath = path.join(out, "index.html");
let html = await readFile(htmlPath, "utf8");
html = html.replace(/(["'])\/(?!\/)/g, "$1./");
await writeFile(htmlPath, html);
for (const name of await readdir(path.join(out, "_expo/static/js/web"))) {
  if (!name.endsWith(".js")) continue;
  const file = path.join(out, "_expo/static/js/web", name);
  const code = await readFile(file, "utf8");
  await writeFile(
    file,
    code
      .replaceAll('"/assets/', '"./assets/')
      .replaceAll('"/_expo/', '"./_expo/'),
  );
}
const { execFileSync } = await import("node:child_process");
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: project,
  encoding: "utf8",
}).trim();
await writeFile(
  path.join(out, "provenance.json"),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      commit,
      appVersion,
      source: "mobile/src",
      renderer: "React Native Web",
      data: "fictional browser fixtures only",
      limitations: [
        "Native OS date/time pickers, permissions, sharing sheets and Android ringing alarms require a device.",
        "No API, email, push or hardware delivery is exercised.",
      ],
    },
    null,
    2,
  ),
);
await writeFile(
  path.join(design, "version.js"),
  `window.DawakDesignVersion=${JSON.stringify({ commit, generatedAt: new Date().toISOString(), appVersion })};\n`,
);
const context = { window: {}, URLSearchParams };
runInNewContext(
  await readFile(path.join(design, "screen-catalog.js"), "utf8"),
  context,
);
await writeFile(
  path.join(design, "screens.json"),
  JSON.stringify(
    context.window.DawakScreens.map((entry) => ({
      ...entry,
      url: context.window.DawakScreenUrl(entry, "ar"),
      englishUrl: context.window.DawakScreenUrl(entry, "en"),
    })),
    null,
    2,
  ),
);
const account = path.join(design, "account-pages");
await rm(account, { recursive: true, force: true });
await cp(path.join(project, "src/main/resources/static/account"), account, {
  recursive: true,
});
for (const name of await readdir(account)) {
  if (!name.endsWith(".html")) continue;
  const file = path.join(account, name);
  let page = await readFile(file, "utf8");
  page = page.replace(
    "<head>",
    `<head><script>window.fetch=async()=>new Response('{}',{status:200,headers:{'Content-Type':'application/json'}});</script>`,
  );
  page = page.replace("<body", '<body data-review="fictional"');
  page = page.replace(
    "<main>",
    '<main><p>معاينة فقط / Fictional review · <a href="../index.html">فهرس الشاشات</a></p>',
  );
  await writeFile(file, page);
}
const sourceHashes = {};
const hashTree = async (relative) => {
  const location = path.join(project, relative);
  for (const entry of await readdir(location, { withFileTypes: true })) {
    const next = relative + "/" + entry.name;
    if ([".gradle", ".cxx", "build", "node_modules"].includes(entry.name)) continue;
    if (entry.isDirectory()) await hashTree(next);
    else if (entry.isFile())
      sourceHashes[next] = createHash("sha256")
        .update(await readFile(path.join(project, next)))
        .digest("hex");
  }
};
for (const tree of [
  "mobile/src",
  "mobile/modules/medication-reminders",
  "src/main/resources/static/account",
])
  await hashTree(tree);
for (const file of [
  "mobile/App.tsx",
  "mobile/app.config.js",
  "mobile/scripts/ui-review/fixture.ts",
  "product-design/scripts/review-runtime.ts",
  "product-design/scripts/build-current.mjs",
  "product-design/screen-catalog.js",
])
  sourceHashes[file] = createHash("sha256")
    .update(await readFile(path.join(project, file)))
    .digest("hex");
await writeFile(
  path.join(out, "source-hashes.json"),
  JSON.stringify(sourceHashes, null, 2),
);
console.log("Current design export:", out);
