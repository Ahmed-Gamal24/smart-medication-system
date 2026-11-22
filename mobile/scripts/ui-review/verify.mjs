// Browser evidence for actual RN views; fictional API/storage, no native-delivery claims.
import { writeFile, mkdir, readFile, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const output = path.join(root, '.local-build/mobile-v1-ui');
await mkdir(output, { recursive: true });
const { directory } = JSON.parse(
  await readFile(path.join(root, '.local-build/mobile-v1-ui-workspace.json'), 'utf8'),
);
if (!directory.startsWith('/tmp/smart-medication-native-ui-'))
  throw new Error('Unexpected visual-review workspace');
await cp(path.join(root, 'mobile/App.tsx'), path.join(directory, 'App.tsx'));
await cp(path.join(root, 'mobile/src'), path.join(directory, 'src'), {
  recursive: true,
  filter: (source) => source !== path.join(root, 'mobile/src/platform/storage.ts'),
});
await cp(
  path.join(root, 'mobile/scripts/ui-review/fixture.ts'),
  path.join(directory, 'scripts/ui-review/fixture.ts'),
);
await rm(path.join(output, 'failure.json'), { force: true });
await rm(path.join(output, 'failure.png'), { force: true });

const target = await (
  await fetch('http://127.0.0.1:9240/json/new?about:blank', { method: 'PUT' })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});
let sequence = 0;
const pending = new Map(),
  errors = [];
ws.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    const request = pending.get(message.id);
    if (request) {
      clearTimeout(request.timer);
      pending.delete(message.id);
      message.error
        ? request.reject(new Error(JSON.stringify(message.error)))
        : request.resolve(message.result);
    }
  }
  if (message.method === 'Runtime.exceptionThrown')
    errors.push(
      message.params.exceptionDetails.exception?.description ||
        message.params.exceptionDetails.text,
    );
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('CDP timeout: ' + method));
    }, 60000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails)
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result?.value;
};
const waitFor = async (expression) => {
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    if (await evaluate(expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(
    'UI wait failed: ' + expression + '\n' + (await evaluate('document.body.innerText')),
  );
};
const visibleText = () => evaluate('document.body.innerText');
const click = async (label) => {
  await waitFor(
    `Array.from(document.querySelectorAll('[role="button"],[role="tab"],[role="radio"]')).some(el=>el.getAttribute('aria-label')===${JSON.stringify(label)}||el.innerText===${JSON.stringify(label)})`,
  );
  await evaluate(
    `(()=>{const el=Array.from(document.querySelectorAll('[role="button"],[role="tab"],[role="radio"]')).find(el=>el.getAttribute('aria-label')===${JSON.stringify(label)}||el.innerText===${JSON.stringify(label)});el.scrollIntoView({block:'center'});el.click();})()`,
  );
  await new Promise((resolve) => setTimeout(resolve, 400));
};
const fill = async (label, text) => {
  await waitFor(
    `!!document.querySelector('input[aria-label="'+${JSON.stringify(label)}+'"],textarea[aria-label="'+${JSON.stringify(label)}+'"]')`,
  );
  await evaluate(
    `(()=>{const el=Array.from(document.querySelectorAll('input,textarea')).find(el=>el.getAttribute('aria-label')===${JSON.stringify(label)});el.scrollIntoView({block:'center'});el.focus();el.select();})()`,
  );
  await send('Input.insertText', { text });
};
const magnify = async () =>
  evaluate(
    `(()=>{const entries=Array.from(document.querySelectorAll('div,span,input,textarea')).filter(el=>el.tagName==='INPUT'||el.tagName==='TEXTAREA'||Array.from(el.childNodes).some(child=>child.nodeType===3&&child.textContent.trim())).map(el=>({el,size:parseFloat(getComputedStyle(el).fontSize)}));for(const {el,size} of entries){el.style.setProperty('font-size',(size*2)+'px','important');el.style.setProperty('line-height','1.5','important');}})()`,
  );
let snapshots = 0;
const snapshot = async (name) => {
  snapshots++;
  await evaluate('document.fonts.ready');
  const data = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  });
  await writeFile(path.join(output, name + '.png'), Buffer.from(data.data, 'base64'));
  const overflow = await evaluate('document.documentElement.scrollWidth>window.innerWidth+2');
  assert.equal(overflow, false, name + ': page width overflow');
};
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 1,
  mobile: true,
});
const navigate = async (role, lang = 'ar', width = 390, scale = 1) => {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await send('Page.navigate', {
    url: `${process.env.UI_REVIEW_URL || 'http://127.0.0.1:8768'}/?role=${role}&lang=${lang}`,
  });
  await waitFor(
    'document.body.innerText.includes("Sample medicine")||document.body.innerText.includes("المرضى")||document.body.innerText.includes("Patients")||document.body.innerText.includes("كل مريض")||document.body.innerText.includes("بتتابع مين")||document.body.innerText.includes("Your patients")||document.body.innerText.includes("Who are you following")||document.body.innerText.includes("Welcome")||document.body.innerText.includes("حساب الطبيب")||document.body.innerText.includes("Doctor account")',
  );
  if (scale !== 1) await magnify();
};
try {
  if (!process.argv.includes('--discovery-only')) {
    await navigate('patient');
    await waitFor(
      `Array.from(document.images).some(img=>img.src.includes('dawak-icon')&&img.complete&&img.naturalWidth>0)`,
    );
    assert.ok((await visibleText()).includes('دواك'), 'Arabic home must show the Dawak identity');
    await snapshot('patient-today-ar');
    if (process.argv.includes('--home-only')) {
      console.log(JSON.stringify({ output, errors }));
      ws.close();
      process.exit(0);
    }
    await waitFor(
      `!!sessionStorage.getItem('dawak-review:offline-care-11111111-1111-4111-8111-111111111111')`,
    );
    await evaluate(`sessionStorage.setItem('qa-force-offline','true');location.reload()`);
    await waitFor(`document.body.innerText.includes('Sample medicine')`);
    await click('أدويتي');
    await waitFor(
      `document.body.innerText.includes('نسخة محفوظة على الموبايل')&&document.body.innerText.includes('Sample medicine B')`,
    );
    await snapshot('patient-offline-medicines-after-restart-ar');
    await click('روشتاتي');
    await waitFor(`document.body.innerText.includes('د. عمر حسن')`);
    await snapshot('patient-offline-prescriptions-after-restart-ar');
    await evaluate(`sessionStorage.removeItem('qa-force-offline')`);
    await navigate('patient');
    await click('أدويتي');
    await waitFor('document.body.innerText.includes("Sample medicine B")');
    await snapshot('patient-medicines-ar');
    await click('روشتاتي');
    await waitFor(`!!document.querySelector('[aria-label^="خيارات الروشتة"]')`);
    await snapshot('patient-prescriptions-ar');
    await click('خيارات الروشتة · د. عمر حسن');
    await waitFor('document.body.innerText.includes("تصدير PDF")');
    await snapshot('patient-prescription-menu-ar');
    await click('إيقاف تذكيرات الروشتة');
    await snapshot('patient-prescription-reminder-confirm-ar');
    await click('إيقاف تذكيرات الروشتة');
    await waitFor('document.body.innerText.includes("التذكيرات متوقفة")');
    await click('خيارات الروشتة · د. عمر حسن');
    await click('تحويل الأدوية إلى تذكيرات');
    await snapshot('patient-prescription-opt-in-ar');
    await click('إلغاء');
    await click('أدويتي');
    await click('إضافة دواء');
    await click('متابعة');
    await waitFor('document.body.innerText.includes("مواعيد جرعات الدواء")');
    await snapshot('patient-add-medicine-ar');
    await fill('اسم الدواء', 'UI sample medicine');
    await fill('الجرعة حسب التعليمات', '1 tablet');
    await fill('ميعاد الجرعة', '٨:٣٠');
    await click('مساءً');
    assert.equal(
      await evaluate(
        `document.querySelector('[role="radio"][aria-label="مساءً"]').getAttribute('aria-checked')`,
      ),
      'true',
    );
    await click('متابعة');
    await waitFor('document.body.innerText.includes("راجع قبل الحفظ")');
    assert.ok(
      (await visibleText()).includes('8:30 مساءً'),
      'review must explicitly show the selected evening dose',
    );
    await snapshot('patient-personal-review-ar');
    await click('حفظ التذكير');
    await waitFor('document.body.innerText.includes("تم الحفظ بنجاح")');
    await click('عرض السجل المحفوظ');
    await waitFor('document.body.innerText.includes("UI sample medicine")');
    assert.ok(
      (await visibleText()).includes('8:30 مساءً'),
      'saved medicine must retain the selected evening dose',
    );
    await snapshot('patient-personal-saved-ar');
    await navigate('patient');
    await click('حسابي');
    await click('رمز المشاركة الخاص بي');
    await waitFor(
      '!!document.querySelector("svg") && document.body.innerText.includes("مشاركة المعرّف")',
    );
    await snapshot('patient-sharing-qr-ar');
    await navigate('doctor');
    assert.equal(
      (await visibleText()).includes('الروشتات'),
      false,
      'Doctor roots are patient-focused',
    );
    await fill('ابحث باسم المريض', 'غير موجود');
    await waitFor('document.body.innerText.includes("لا يوجد مريض بهذا الاسم")');
    await snapshot('doctor-patient-search-empty-ar');
    await fill('ابحث باسم المريض', 'ليلى');
    await waitFor('document.body.innerText.includes("ليلى أحمد")');
    await snapshot('doctor-patient-search-found-ar');
    await click('ليلى أحمد');
    await click('السجل العلاجي');
    await waitFor('document.body.innerText.includes("قلب وأوعية دموية")');
    await snapshot('doctor-record-specialty-ar');
    await click('رجوع');

    await waitFor('document.body.innerText.includes("الأدوية الحالية")');
    await snapshot('doctor-patient-ar');
    await click('كتابة روشتة');
    await click('متابعة');
    await waitFor('document.body.innerText.includes("مواعيد جرعات الدواء")');
    await snapshot('doctor-medicine-and-times-ar');
    await fill('اسم الدواء', 'UI prescribed medicine');
    await fill('الجرعة حسب التعليمات', '1 tablet');
    await click('متابعة');
    await waitFor('document.body.innerText.includes("راجع قبل الحفظ")');
    await snapshot('doctor-prescription-review-ar');
    await click('حفظ الروشتة');
    await waitFor('document.body.innerText.includes("تم الحفظ بنجاح")');
    await click('عرض السجل المحفوظ');
    await waitFor('document.body.innerText.includes("UI prescribed medicine")');
    await snapshot('doctor-prescription-saved-ar');
    await navigate('doctor');
    await click('ليلى أحمد');
    await click('تقرير الجرعات');
    await waitFor('document.body.innerText.includes("ملخص الفترة")');
    await snapshot('doctor-report-ar');
    await click('عرض تفاصيل الجرعات');
    await waitFor('document.body.innerText.includes("العودة لملخص التقرير")');
    await snapshot('doctor-dose-details-ar');
    await navigate('caregiver');
    await snapshot('caregiver-patients-ar');
    await click('إضافة مريض');
    await snapshot('caregiver-request-ar');
    await click('إدخال المعرّف بدلًا من المسح');
    await fill('معرّف المريض المُشارك', '44444444-4444-4444-8444-444444444444');
    await click('إرسال طلب المشاركة');
    await waitFor('document.body.innerText.includes("تم إرسال الطلب")');
    await snapshot('caregiver-request-sent-ar');
    await navigate('patient');
    await click('حسابي');
    await click('روشتاتي وسجلي العلاجي');
    await click('تسجيل زيارة');
    await waitFor(
      `document.querySelector('input[aria-label="تاريخ الزيارة"]')?.value === new Date().toISOString().slice(0,10)`,
    );
    await fill('اسم الطبيب', 'UI reported doctor');
    await click('حفظ الزيارة');
    await waitFor('document.body.innerText.includes("تم تسجيل الزيارة")');
    await snapshot('patient-visit-saved-ar');
    await navigate('doctor');
    await click('ليلى أحمد');
    await waitFor('document.body.innerText.includes("Sample medicine")');
    await evaluate('window.__uiRevoke()');
    await waitFor('document.body.innerText.includes("المشاركة لم تعد متاحة")');
    assert.equal(
      (await visibleText()).includes('Sample medicine'),
      false,
      'Consent loss must hide the record',
    );
    await snapshot('doctor-consent-ended-ar');
    await navigate('patient', 'en', 320);
    await snapshot('patient-today-en-small');
    await navigate('doctor', 'en', 320);
    await click('ليلى أحمد');
    await waitFor('document.body.innerText.includes("Current medicines")');
    await snapshot('doctor-patient-en-small');
    await click('Dose report');
    await waitFor('document.body.innerText.includes("This period at a glance")');
    await snapshot('doctor-report-en-small');
    await navigate('patient', 'ar', 320, 2);
    await snapshot('patient-today-ar-magnified');
    await navigate('doctor', 'ar', 320);
    await click('ليلى أحمد');
    await waitFor('document.body.innerText.includes("الأدوية الحالية")');
    await magnify();
    await snapshot('doctor-patient-ar-magnified');
    await click('تقرير الجرعات');
    await waitFor('document.body.innerText.includes("ملخص الفترة")');
    await magnify();
    await snapshot('doctor-report-ar-magnified');
    await navigate('auth', 'en', 320);
    await click('New to Dawak?');
    await click('Doctor');
    await snapshot('doctor-registration-en-small');
    await fill('Full name', 'Fictional doctor');
    await fill('Email address', 'fictional-doctor@example.invalid');
    await fill('Password', 'FictionalPassword123');
    await click('Create an account');
    await waitFor('document.body.innerText.includes("1. Verify your email")');
    assert.equal((await visibleText()).includes('My medicines'), false);
    await snapshot('doctor-email-verification-en-small');
    await evaluate('window.__uiVerifyEmail()');
    await click('I verified my email');
    await waitFor('document.body.innerText.includes("2. Your professional details")');
    await snapshot('doctor-professional-details-en-small');
    await fill('Professional licence number', 'FICTIONAL-123');
    await click('Choose from the list');
    await snapshot('doctor-specialty-picker-en');
    await click('Cardiology');
    await click('Send for review');
    await waitFor('document.body.innerText.includes("Application received")');
    assert.equal((await visibleText()).includes('Welcome back'), false);
    await snapshot('doctor-awaiting-review-en-small');
    await navigate('doctor_pending', 'ar', 320);
    await waitFor('document.body.innerText.includes("٢. بياناتك المهنية")');
    await snapshot('doctor-professional-details-ar-small');
  }
  // Real RN discovery and practice-management routes, with deliberately fictional API data.
  await navigate('patient');
  await click('ابحث عن طبيب');
  await waitFor('document.body.innerText.includes("عيادة المهندسين")');
  assert.equal(
    await evaluate(`document.querySelectorAll('[aria-label="الطبيب وتفاصيل العيادة"]').length`),
    1,
    'One list card per doctor with multiple clinics',
  );
  await snapshot('patient-directory-ar');
  await click('اختيار التخصص والمحافظة');
  await click('كل المحافظات');
  await snapshot('patient-governorate-picker-ar');
  await click('أسوان');
  await click('عرض الأطباء');
  await waitFor('document.body.innerText.includes("لا يوجد أطباء مطابقون")');
  await snapshot('patient-directory-empty-ar');
  await click('اختيار التخصص والمحافظة');
  await click('أسوان');
  await click('كل المحافظات');
  await click('عرض الأطباء');
  await click('اختيار التخصص والمحافظة');
  assert.equal(
    await evaluate(
      `!!document.querySelector('input[aria-label="التخصص"],input[aria-label="المحافظة"]')`,
    ),
    false,
    'Reference values are choices, never free-form inputs',
  );
  await click('كل التخصصات');
  await snapshot('patient-specialty-picker-ar');
  await click('قلب وأوعية دموية');
  await click('عرض الأطباء');
  await waitFor('document.body.innerText.includes("عيادة المهندسين")');
  await click('خريطة');
  await waitFor(`!!document.querySelector('iframe[title="خريطة العيادات"]')`);
  let mapFrame, childSession;
  for (let attempt = 0; attempt < 30 && !mapFrame; attempt++) {
    const tree = await send('Page.getFrameTree');
    mapFrame = tree.frameTree.childFrames?.find((frame) => frame.frame.url === 'about:srcdoc');
    if (!mapFrame) {
      const { targetInfos } = await send('Target.getTargets');
      const child = targetInfos.find(
        (target) => target.type === 'iframe' && target.url === 'about:srcdoc',
      );
      if (child) {
        const attached = await send('Target.attachToTarget', {
          targetId: child.targetId,
          flatten: true,
        });
        childSession = attached.sessionId;
        const childTree = await send('Page.getFrameTree', {}, childSession);
        mapFrame = childTree.frameTree;
      }
    }
    if (!mapFrame) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(mapFrame, 'A sandboxed actual map must render');
  const world = await send(
    'Page.createIsolatedWorld',
    { frameId: mapFrame.frame.id, worldName: 'map-qa' },
    childSession,
  );
  const frameEval = async (expression) => {
    const value = await send(
      'Runtime.evaluate',
      { expression, contextId: world.executionContextId, returnByValue: true },
      childSession,
    );
    if (value.exceptionDetails) throw new Error(JSON.stringify(value.exceptionDetails));
    return value.result.value;
  };
  for (
    let n = 0;
    n < 30 && (await frameEval('document.querySelectorAll(".clinic-pin").length')) !== 2;
    n++
  )
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(
    await frameEval('document.querySelectorAll(".clinic-pin").length'),
    2,
    'One map marker per published branch',
  );
  await frameEval('document.querySelectorAll(".clinic-pin")[1].click()');
  await waitFor('document.body.innerText.includes("عيادة مدينة نصر")');
  await snapshot('patient-directory-map-ar');
  await click('الطبيب وتفاصيل العيادة');
  await waitFor('document.body.innerText.includes("مواعيد العيادة")');
  assert.ok(
    (await visibleText()).indexOf('عيادة مدينة نصر') <
      (await visibleText()).indexOf('عيادة المهندسين'),
    'Selected branch stays first in public doctor profile',
  );
  await snapshot('patient-public-doctor-ar');
  await navigate('doctor');
  await click('حسابي');
  await click('عياداتي وملفي العام');
  await waitFor('document.body.innerText.includes("عيادة مدينة نصر")');
  await snapshot('doctor-clinics-ar');
  await click('معاينة ملفي العام');
  await waitFor('document.body.innerText.includes("معاينة خاصة")');
  await snapshot('doctor-profile-preview-ar');
  await click('رجوع');
  await click('تعديل العيادة');
  await waitFor(
    `document.querySelector('input[aria-label="اسم العيادة"]')?.value==="عيادة المهندسين"`,
  );
  await fill('اسم العيادة', 'عيادة المهندسين المعدلة');
  await click('حفظ العيادة');
  await waitFor('document.body.innerText.includes("عيادة المهندسين المعدلة")');
  assert.ok(
    (await visibleText()).includes('عيادة مدينة نصر'),
    'Editing one branch preserves the other',
  );
  await click('إضافة عيادة');
  await fill('اسم العيادة', 'عيادة جديدة');
  await click('اختار من القائمة');
  await snapshot('doctor-governorate-picker-ar');
  await click('القاهرة');
  await fill('الحي / المدينة', 'مدينة نصر');
  await fill('العنوان بالتفصيل', 'عنوان تجريبي');
  await fill('هاتف العيادة', '+201000000003');
  await click('إدخال الإحداثيات يدويًا');
  await fill('خط العرض', '30.04');
  await fill('خط الطول', '31.23');
  await evaluate(
    `(()=>{const day=document.querySelector('[role="switch"][aria-label="الاثنين"]');if(!day)throw new Error('Monday toggle missing');day.scrollIntoView({block:'center'});day.click();})()`,
  );
  await waitFor(`!!document.querySelector('input[aria-label="من الساعة"]')`);
  await snapshot('doctor-add-clinic-ar');
  await click('حفظ العيادة');
  await waitFor('document.body.innerText.includes("عيادة جديدة")');
  assert.ok(
    (await visibleText()).includes('مسودة · مخفية من المرضى'),
    'New branch defaults to unpublished',
  );
  await navigate('patient', 'en', 320);
  await click('Find a doctor');
  await waitFor('document.body.innerText.includes("matching branches")');
  await snapshot('patient-directory-en-small');
  await navigate('patient', 'ar', 320, 2);
  await click('ابحث عن طبيب');
  await waitFor('document.body.innerText.includes("عيادة المهندسين")');
  await magnify();
  await snapshot('patient-directory-ar-magnified');
  await navigate('doctor', 'ar', 320);
  await click('حسابي');
  await click('عياداتي وملفي العام');
  await click('إضافة عيادة');
  await magnify();
  await snapshot('doctor-add-clinic-ar-magnified');
  await send('Page.navigate', {
    url: `${process.env.UI_REVIEW_URL || 'http://127.0.0.1:8768'}/?role=patient&lang=ar&request=1`,
  });
  await waitFor(`document.body.innerText.includes('طلبات مشاركة من أطباء')`);
  await click('طلبات مشاركة من أطباء (1)');
  await waitFor(
    `document.body.innerText.includes('طلب مشاركة من طبيب')&&document.body.innerText.includes('د. عمر حسن')`,
  );
  await snapshot('patient-focused-doctor-request-ar');
  await click('قبول');
  await waitFor(`document.body.innerText.includes('المشاركة مفعّلة')`);
  await snapshot('patient-doctor-request-accepted-ar');
  await send('Page.navigate', {
    url: `${process.env.UI_REVIEW_URL || 'http://127.0.0.1:8768'}/?role=patient&lang=en&reauth=1`,
  });
  await waitFor(`document.body.innerText.includes('Sign in again')`);
  await click('Sign in again');
  await fill('Email address', 'fictional@example.invalid');
  await fill('Password', 'FictionalUI123!');
  await click('Sign in');
  await waitFor(
    `document.body.innerText.includes('A little care, every day.')&&!document.body.innerText.includes('Sign in again')`,
  );
  await snapshot('patient-reauthentication-restores-home-en');
  assert.deepEqual(errors, [], 'Runtime exceptions');
  await writeFile(
    path.join(output, 'report.json'),
    JSON.stringify(
      {
        passed: true,
        snapshots,
        errors,
        magnification:
          'Browser text size doubled for visual checks; native OS font scaling requires device validation.',
        scope:
          'Actual React Native screens in react-native-web. Fictional API/storage; not native-device, permission or delivery verification.',
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ passed: true, output }));
} catch (error) {
  await snapshot('failure').catch(() => {});
  await writeFile(
    path.join(output, 'failure.json'),
    JSON.stringify(
      {
        error: String(error),
        errors,
        text: await visibleText().catch(() => null),
        fields: await evaluate(
          `Array.from(document.querySelectorAll('input:not([type="password"]),textarea')).map(el=>({label:el.getAttribute('aria-label'),value:el.value}))`,
        ).catch(() => []),
      },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await evaluate(`sessionStorage.removeItem('qa-force-offline')`).catch(() => {});
  await send('Page.close').catch(() => {});
  ws.close();
}
