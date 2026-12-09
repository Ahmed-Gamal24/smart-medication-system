// Direct links to every mobile route and its important review states.
// Parameters select fictional fixtures, not real accounts or authorisation.
(() => {
  const patient = {
    patientId: "11111111-1111-4111-8111-111111111111",
    patientName: "ليلى أحمد",
  };
  const rx = { prescriptionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
  const personal = { prescriptionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" };
  const med = { ...rx, medicationId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" };
  const doctor = { doctorId: "22222222-2222-4222-8222-222222222222" };
  const rows = [];
  const add = (
    group,
    role,
    screen,
    ar,
    en,
    source,
    params = {},
    query = {},
    note = "",
  ) =>
    rows.push({
      id: `screen-${rows.length + 1}`,
      group,
      role,
      screen,
      ar,
      en,
      source,
      params,
      query,
      note,
    });
  const S = "mobile/src/screens/";
  const D = "mobile/src/features/discovery/screens/";
  add(
    "access",
    "auth",
    "today",
    "تسجيل الدخول",
    "Sign in",
    S + "AuthScreen.tsx",
  );
  add(
    "access",
    "auth",
    "today",
    "إنشاء حساب واختيار الدور",
    "Register and choose role",
    S + "AuthScreen.tsx",
    {},
    { view: "register" },
  );
  add(
    "access",
    "auth",
    "today",
    "نسيت كلمة المرور",
    "Forgot password",
    S + "AuthScreen.tsx",
    {},
    { view: "forgot" },
  );
  add(
    "access",
    "patient",
    "splash",
    "شاشة بداية التشغيل",
    "Brand loading screen",
    "mobile/src/components/BrandLoading.tsx",
  );
  add(
    "patient",
    "patient",
    "today",
    "النهارده: الجرعة الحالية والقادمة",
    "Today: current and next doses",
    S + "TodayScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "treatment",
    "أدويتي: قائمة العلاج الحالي",
    "Current medicines",
    S + "TreatmentScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "treatment",
    "روشتاتي وقائمة خيارات الروشتة",
    "My prescriptions and options",
    S + "TreatmentScreen.tsx",
    {},
    { view: "prescriptions" },
    "افتح ⋮ لمعاينة اختيار التذكيرات ومشاركة الروشتة.",
  );
  add(
    "patient",
    "patient",
    "prescription",
    "تفاصيل الروشتة كاملة",
    "Full prescription",
    S + "MedicineScreen.tsx",
    rx,
  );
  add(
    "patient",
    "patient",
    "medicine",
    "تعليمات دواء من روشتة",
    "Prescribed medicine details",
    S + "MedicineScreen.tsx",
    med,
  );
  add(
    "patient",
    "patient",
    "medicine",
    "تفاصيل تذكير شخصي",
    "Personal reminder details",
    S + "MedicineScreen.tsx",
    personal,
  );
  add(
    "patient",
    "patient",
    "personal",
    "إضافة تذكير: البيانات العامة",
    "Add reminder: general details",
    S + "ComposerScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "personal",
    "إضافة تذكير: الدواء والجرعات",
    "Add reminder: medicine and times",
    S + "ComposerScreen.tsx",
    {},
    { step: "1" },
  );
  add(
    "patient",
    "patient",
    "personal",
    "إضافة تذكير: المراجعة والحفظ",
    "Add reminder: review and save",
    S + "ComposerScreen.tsx",
    {},
    { step: "2" },
  );
  add(
    "patient",
    "patient",
    "personal",
    "تعديل تذكير شخصي",
    "Revise a personal reminder",
    S + "ComposerScreen.tsx",
    personal,
  );
  add(
    "patient",
    "patient",
    "record",
    "السجل العلاجي والزيارات",
    "Treatment record and visits",
    S + "TreatmentScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "visit",
    "تسجيل زيارة",
    "Record a visit",
    S + "VisitScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "visit-detail",
    "تفاصيل زيارة مسجلة",
    "Saved visit details",
    S + "VisitScreen.tsx",
    { visitId: "visit-one" },
  );
  add(
    "patient",
    "patient",
    "versions",
    "الإصدارات المحفوظة للروشتة",
    "Preserved prescription versions",
    S + "VersionsScreen.tsx",
    rx,
  );
  add(
    "patient",
    "patient",
    "history",
    "تقرير الجرعات: الملخص والأدوية",
    "Dose report: summary and medicines",
    S + "HistoryScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "history",
    "تقرير الجرعات: التفاصيل والفلاتر",
    "Dose report: daily details and filters",
    S + "HistoryScreen.tsx",
    {},
    { view: "details" },
  );
  add(
    "patient",
    "patient",
    "profile",
    "بياناتي الصحية وتعديلها",
    "Edit health information",
    S + "ProfileScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "patient-code",
    "رمز QR لمشاركة سجل المريض",
    "Patient sharing QR",
    "mobile/src/components/PatientCodeCard.tsx",
  );
  add(
    "patient",
    "patient",
    "team",
    "الأطباء والعائلة وصلاحيات المشاركة",
    "Doctors, family and sharing permissions",
    S + "TeamScreen.tsx",
  );
  add(
    "patient",
    "patient",
    "team",
    "مراجعة طلب طبيب وقبوله",
    "Review and accept a doctor request",
    S + "TeamScreen.tsx",
    { relationId: "99999999-9999-4999-8999-999999999999" },
    { request: "1" },
  );
  add(
    "patient",
    "patient",
    "inbox",
    "الإشعارات وطلبات الأطباء",
    "Notifications and doctor requests",
    S + "InboxScreen.tsx",
  );
  add(
    "discovery",
    "patient",
    "discover",
    "ابحث عن طبيب: النتائج والفلاتر والخريطة",
    "Find a doctor: results, filters and map",
    D + "DirectoryScreen.tsx",
    {},
    {},
    "اختيار تخصص ومحافظة من القوائم. القائمة والخريطة متاحتان داخل الشاشة؛ الخريطة تحتاج الإنترنت لتحميل البلاطات.",
  );
  add(
    "discovery",
    "patient",
    "doctor-public",
    "ملف الطبيب وفروعه ومواعيدها",
    "Public doctor, branches and opening hours",
    D + "PublicDoctorScreen.tsx",
    doctor,
  );
  add(
    "doctor",
    "doctor",
    "patients",
    "مرضاي والبحث بالاسم",
    "Doctor patients and name search",
    S + "PatientsScreen.tsx",
  );
  add(
    "doctor",
    "doctor",
    "request",
    "إضافة مريض بالـ QR أو المعرّف",
    "Request patient access by QR or ID",
    S + "TeamScreen.tsx",
    {},
    {},
    "المسح يحتاج كاميرا وصلاحية؛ حالة طلب الإذن متاحة في المعاينة.",
  );
  add(
    "doctor",
    "doctor",
    "patient",
    "ملف المريض للطبيب",
    "Doctor patient dashboard",
    S + "PatientScreen.tsx",
    patient,
  );
  add(
    "doctor",
    "doctor",
    "profile",
    "قراءة بيانات المريض الصحية",
    "Read patient health information",
    S + "ProfileScreen.tsx",
    patient,
  );
  add(
    "doctor",
    "doctor",
    "record",
    "السجل العلاجي مع تخصص الطبيب",
    "Patient record with prescriber specialty",
    S + "TreatmentScreen.tsx",
    patient,
  );
  add(
    "doctor",
    "doctor",
    "prescription",
    "قراءة روشتة المريض",
    "Read a patient prescription",
    S + "MedicineScreen.tsx",
    { ...patient, ...rx },
  );
  add(
    "doctor",
    "doctor",
    "compose",
    "كتابة روشتة: التشخيص والفترة",
    "New prescription: diagnosis and dates",
    S + "ComposerScreen.tsx",
    patient,
  );
  add(
    "doctor",
    "doctor",
    "compose",
    "كتابة روشتة: الدواء والجرعات معًا",
    "New prescription: medicine and schedule together",
    S + "ComposerScreen.tsx",
    patient,
    { step: "1" },
  );
  add(
    "doctor",
    "doctor",
    "compose",
    "كتابة روشتة: مراجعة ثم حفظ",
    "New prescription: review and save",
    S + "ComposerScreen.tsx",
    patient,
    { step: "2" },
  );
  add(
    "doctor",
    "doctor",
    "history",
    "تقرير المريض: الملخص وكل دواء",
    "Patient dose report for the doctor",
    S + "HistoryScreen.tsx",
    patient,
  );
  add(
    "doctor",
    "doctor",
    "history",
    "تقرير المريض: تفاصيل الجرعات",
    "Patient report dose details",
    S + "HistoryScreen.tsx",
    patient,
    { view: "details" },
  );
  add(
    "doctor",
    "doctor",
    "clinics",
    "عياداتي والظهور في البحث",
    "My clinics and search visibility",
    D + "PracticeScreen.tsx",
  );
  add(
    "doctor",
    "doctor",
    "clinic-edit",
    "إضافة عيادة: عنوان وموقع ومواعيد",
    "Add clinic: address, location and hours",
    D + "ClinicEditorScreen.tsx",
  );
  add(
    "doctor",
    "doctor",
    "clinic-edit",
    "تعديل عيادة موجودة",
    "Edit an existing clinic",
    D + "ClinicEditorScreen.tsx",
    { clinicId: "55555555-5555-4555-8555-555555555551" },
  );
  add(
    "doctor",
    "doctor",
    "doctor-public",
    "معاينة الطبيب لملفه العام",
    "Preview my public doctor profile",
    D + "PublicDoctorScreen.tsx",
    { ...doctor, preview: true },
  );
  add(
    "doctor",
    "doctor",
    "professional",
    "الحساب المهني المعتمد",
    "Approved professional account",
    S + "ProfessionalScreen.tsx",
  );
  add(
    "onboarding",
    "doctor_pending",
    "professional",
    "حساب طبيب: تأكيد البريد",
    "Doctor onboarding: verify email",
    S + "ProfessionalScreen.tsx",
    {},
    { verified: "0" },
  );
  add(
    "onboarding",
    "doctor_pending",
    "professional",
    "حساب طبيب: البيانات المهنية والتخصص",
    "Doctor onboarding: professional details",
    S + "ProfessionalScreen.tsx",
  );
  add(
    "onboarding",
    "doctor_pending",
    "professional",
    "حساب طبيب: انتظار المراجعة",
    "Doctor application pending review",
    S + "ProfessionalScreen.tsx",
    {},
    { application: "pending" },
  );
  add(
    "onboarding",
    "doctor_pending",
    "professional",
    "حساب طبيب: سبب الرفض وإعادة التقديم",
    "Doctor application: rejection and resubmission",
    S + "ProfessionalScreen.tsx",
    {},
    { application: "rejected" },
  );
  add(
    "caregiver",
    "caregiver",
    "patients",
    "المرافق: المرضى المرتبطون",
    "Caregiver shared patients",
    S + "PatientsScreen.tsx",
  );
  add(
    "caregiver",
    "caregiver",
    "request",
    "المرافق: إضافة مريض وقرابته",
    "Caregiver: patient request and relationship",
    S + "TeamScreen.tsx",
  );
  add(
    "caregiver",
    "caregiver",
    "patient",
    "المرافق: ملف المريض للقراءة",
    "Caregiver: read-only patient dashboard",
    S + "PatientScreen.tsx",
    patient,
  );
  add(
    "caregiver",
    "caregiver",
    "record",
    "المرافق: سجل المريض وروشتاته",
    "Caregiver: treatment record",
    S + "TreatmentScreen.tsx",
    patient,
  );
  add(
    "caregiver",
    "caregiver",
    "history",
    "المرافق: تقرير الجرعات",
    "Caregiver: dose report",
    S + "HistoryScreen.tsx",
    patient,
  );
  add(
    "caregiver",
    "caregiver",
    "inbox",
    "المرافق: التنبيهات",
    "Caregiver alerts",
    S + "InboxScreen.tsx",
  );
  for (const role of ["patient", "doctor", "caregiver"])
    add(
      "account",
      role,
      "account",
      `حسابي: ${role === "patient" ? "المريض" : role === "doctor" ? "الطبيب" : "المرافق"}`,
      `My space: ${role}`,
      S + "SpaceScreen.tsx",
    );
  add(
    "account",
    "patient",
    "settings",
    "الإعدادات واللغة",
    "Settings and language",
    S + "AccountScreen.tsx",
  );
  add(
    "account",
    "patient",
    "settings",
    "إعدادات منبّه Android",
    "Android alarm settings",
    S + "AccountScreen.tsx",
    {},
    { view: "reminders", platform: "android" },
    "فرع واجهة Android من نفس الكود مع حالة أذونات افتراضية. فتح إعدادات النظام وتجربة الرنين يحتاجان هاتفًا حقيقيًا.",
  );
  add(
    "account",
    "patient",
    "settings",
    "إعدادات تذكيرات iPhone",
    "iPhone reminder settings",
    S + "AccountScreen.tsx",
    {},
    { view: "reminders", platform: "ios" },
    "فرع واجهة iPhone من نفس الكود. لا توجد شاشة رنين Android على iPhone.",
  );
  add(
    "account",
    "patient",
    "settings",
    "أمان الحساب",
    "Account security",
    S + "AccountScreen.tsx",
    {},
    { view: "security" },
  );
  add(
    "account",
    "patient",
    "settings",
    "تغيير كلمة المرور",
    "Change password",
    S + "AccountScreen.tsx",
    {},
    { view: "security", mode: "password" },
  );
  add(
    "account",
    "patient",
    "settings",
    "تغيير البريد الإلكتروني",
    "Change email",
    S + "AccountScreen.tsx",
    {},
    { view: "security", mode: "email" },
  );
  add(
    "account",
    "patient",
    "settings",
    "الجلسات وتسجيل الخروج",
    "Sessions and sign-out",
    S + "AccountScreen.tsx",
    {},
    { view: "sessions" },
  );
  add(
    "account",
    "patient",
    "box",
    "ربط علبة الدواء الاختيارية",
    "Optional smart-box pairing",
    S + "SmartBoxScreen.tsx",
  );
  add(
    "account",
    "patient",
    "box",
    "علبة مربوطة وتوزيع الأدوية",
    "Paired box and compartment assignment",
    S + "SmartBoxScreen.tsx",
    {},
    { box: "paired" },
  );
  add(
    "account",
    "patient",
    "help",
    "المساعدة وطريقة الاستخدام",
    "Help and usage information",
    S + "HelpScreen.tsx",
  );
  add(
    "account",
    "patient",
    "today",
    "الجلسة منتهية والسجل المحفوظ",
    "Expired session and saved record",
    S + "TodayScreen.tsx",
    {},
    { reauth: "1" },
  );
  add(
    "account",
    "patient",
    "reauthenticate",
    "إعادة تسجيل الدخول للمزامنة",
    "Sign in again to synchronize",
    S + "AuthScreen.tsx",
    {},
    { reauth: "1" },
  );
  window.DawakScreens = rows;
  window.DawakScreenUrl = (entry, lang = "ar") => {
    const query = new URLSearchParams({
      role: entry.role,
      lang,
      screen: entry.screen,
      params: JSON.stringify(entry.params),
      ...entry.query,
    });
    return `current/index.html?${query}`;
  };
})();
