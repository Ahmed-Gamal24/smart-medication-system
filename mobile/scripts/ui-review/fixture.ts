// Fictional browser QA only. The preparation script injects this into an isolated copy.
const params = new URLSearchParams(window.location.search);
let role = params.get('role') || 'patient';
export const pid = '11111111-1111-4111-8111-111111111111';
const uid =
  role === 'doctor'
    ? '22222222-2222-4222-8222-222222222222'
    : role === 'caregiver'
      ? '33333333-3333-4333-8333-333333333333'
      : pid;
const date = (delta = 0) => new Date(Date.now() + delta * 86400000).toISOString().slice(0, 10);
const rx1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  rx2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  med1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  med2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const session = {
  ...(params.get('reauth') === '1' ? { reauthenticationRequired: true } : {}),
  userId: uid,
  role,
  accessToken: 'fictional-ui-token',
  refreshToken: 'fictional-ui-refresh',
  emailVerified: params.get('verified') !== '0',
  tokenType: 'Bearer',
  expiresIn: 3600,
  refreshExpiresIn: 86400,
};
export const seed = new Map<string, string>([
  ['session', JSON.stringify(session)],
  ['language', params.get('lang') || 'ar'],
]);
if (role === 'auth') seed.delete('session');
const user = {
  id: uid,
  fullName: role === 'doctor' ? 'د. عمر حسن' : role === 'caregiver' ? 'منى أحمد' : 'ليلى أحمد',
  email: 'fictional@example.invalid',
  role,
  emailVerified: params.get('verified') !== '0',
  preferredLanguage: params.get('lang') || 'ar',
};
const profile = {
  id: 'p-profile',
  userId: pid,
  timezone: 'UTC',
  dateOfBirth: '1965-02-10',
  gender: 'female',
  bloodType: 'O+',
  medicalHistory:
    'بيانات تجريبية للمراجعة البصرية فقط. Fictional information for visual review only.',
};
const treatments: any[] = [
  {
    id: rx1,
    patientId: pid,
    patientName: 'ليلى أحمد',
    doctorId: '22222222-2222-4222-8222-222222222222',
    doctorName: 'د. عمر حسن',
    doctorSpecialty: 'قلب وأوعية دموية',
    diagnosis: 'تشخيص تجريبي · Design review',
    notes: '',
    startDate: date(-4),
    endDate: date(6),
    status: 'active',
    source: 'doctor',
    remindersEnabled: true, // Previously selected explicitly by the fictional patient.
    medications: [
      {
        id: med1,
        drugName: 'Sample medicine A',
        dosage: 'قرص واحد · 1 tablet',
        instructions: 'تعليمات منقولة للمراجعة فقط · Fictional instructions',
        totalDays: 10,
        active: true,
        assignable: true,
        schedules: [
          {
            id: '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            time: '09:00:00',
            frequency: 'daily',
            days: [],
          },
        ],
      },
    ],
  },
  {
    id: rx2,
    patientId: pid,
    patientName: 'ليلى أحمد',
    doctorId: null,
    doctorName: null,
    reportedPrescriber: 'طبيب مذكور بواسطة المريض',
    diagnosis: null,
    startDate: date(-2),
    endDate: null,
    status: 'active',
    source: 'personal',
    remindersEnabled: true,
    medications: [
      {
        id: med2,
        drugName: 'Sample medicine B',
        dosage: 'الجرعة المسجّلة · Entered dose',
        instructions: 'تذكير شخصي تجريبي · Fictional personal reminder',
        totalDays: null,
        active: true,
        assignable: true,
        schedules: [
          {
            id: '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            time: '21:00:00',
            frequency: 'specific_days',
            days: [1, 3, 5],
          },
        ],
      },
    ],
  },
];
// Directory fixture stays in this disposable browser harness, never in the shipped application.
const directoryDoctor = '22222222-2222-4222-8222-222222222222';
const clinics: any[] = [
  {
    id: '55555555-5555-4555-8555-555555555551',
    name: 'عيادة المهندسين',
    area: 'المهندسين',
    governorate: 'giza',
    address: 'عنوان تجريبي · Fictional address',
    phone: '+201000000001',
    latitude: 30.053,
    longitude: 31.201,
    timezone: 'Africa/Cairo',
    published: true,
    revision: 1,
    hours: [{ day: 1, from: '17:00', to: '21:00' }],
  },
  {
    id: '55555555-5555-4555-8555-555555555552',
    name: 'عيادة مدينة نصر',
    area: 'مدينة نصر',
    governorate: 'cairo',
    address: 'عنوان تجريبي آخر',
    phone: '+201000000002',
    latitude: 30.055,
    longitude: 31.34,
    timezone: 'Africa/Cairo',
    published: true,
    revision: 1,
    hours: [{ day: 3, from: '20:00', to: '02:00' }],
  },
];
let directoryVisible = true;
let doses: any[] = [
  {
    id: 'due-one',
    patientId: pid,
    prescriptionId: rx1,
    medicationId: med1,
    scheduleId: '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    localDate: date(),
    scheduledAt: new Date(Date.now() - 20 * 60000).toISOString(),
    timezone: 'UTC',
    drugName: 'Sample medicine A',
    dosage: 'قرص واحد · 1 tablet',
    instructions: 'تعليمات تجريبية فقط · Fictional instructions',
    status: 'pending',
  },
  {
    id: 'next-one',
    patientId: pid,
    prescriptionId: rx2,
    medicationId: med2,
    scheduleId: '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    localDate: date(),
    scheduledAt: new Date(Date.now() + 90 * 60000).toISOString(),
    timezone: 'UTC',
    drugName: 'Sample medicine B',
    dosage: 'الجرعة المسجّلة · Entered dose',
    status: 'pending',
  },
];
const summary = {
  taken: 6,
  late: 2,
  missed: 1,
  skipped: 1,
  pending: 3,
  cancelled: 3,
  evaluated: 10,
  confirmedPercentage: 80,
};
const visits: any[] = [
  {
    id: 'visit-one',
    patientId: pid,
    visitedOn: date(-3),
    reportedDoctor: 'طبيب مذكور بواسطة المريض',
    place: 'عيادة تجريبية',
    notes: 'ملاحظة للمراجعة البصرية فقط',
    prescriptionId: rx1,
    createdAt: new Date().toISOString(),
  },
];
const replay = new Map<string, unknown>();
let revoked = false;
let professional: any = null;
Object.assign(window, {
  __uiVerifyEmail: () => {
    user.emailVerified = true;
  },
  __uiRevoke: () => {
    revoked = true;
    document.dispatchEvent(new Event('visibilitychange'));
  },
});
let accessRequestStatus = 'pending';
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input: any, options?: RequestInit) => {
  const url = new URL(typeof input === 'string' ? input : input.url, window.location.origin);
  // Expo web may expose the emulator development origin from its cached manifest.
  // Intercept both explicit QA and default emulator origins; neither reaches a live API.
  if (!['http://127.0.0.1:18080', 'http://10.0.2.2:8080'].includes(url.origin))
    return originalFetch(input, options);
  if (sessionStorage.getItem('qa-force-offline') === 'true')
    throw new TypeError('Fictional offline phone');
  const path = url.pathname,
    method = options?.method || 'GET',
    body = options?.body ? JSON.parse(String(options.body)) : {};
  const result = (value: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(value), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  if (path === '/auth/login') return result({ ...session, reauthenticationRequired: false });
  if (path === '/api/doctor-directory/specialties') return result(['قلب وأوعية دموية', 'باطنة']);
  if (path === '/api/doctor-directory') {
    const matching = clinics.filter(
      (c) =>
        c.published &&
        (c.area + ' ' + c.address).includes(url.searchParams.get('area') || '') &&
        (!url.searchParams.get('governorate') ||
          c.governorate === url.searchParams.get('governorate')),
    );
    return result({
      items:
        directoryVisible &&
        matching.length &&
        (!url.searchParams.get('name') || 'د. عمر حسن'.includes(url.searchParams.get('name')!)) &&
        (!url.searchParams.get('specialty') ||
          ['cardiology', 'Cardiology', 'قلب وأوعية دموية'].includes(
            url.searchParams.get('specialty')!,
          ))
          ? [
              {
                id: directoryDoctor,
                name: 'د. عمر حسن',
                specialty: 'قلب وأوعية دموية',
                clinic: matching[0],
                clinics: matching,
                clinicCount: matching.length,
                distanceKm: url.searchParams.has('latitude') ? 1.4 : null,
              },
            ]
          : [],
      hasMore: false,
    });
  }
  if (path === '/api/doctor-directory/' + directoryDoctor)
    return directoryVisible
      ? result({
          id: directoryDoctor,
          name: 'د. عمر حسن',
          specialty: 'قلب وأوعية دموية',
          bio: 'نبذة مهنية تجريبية للمراجعة فقط',
          clinics: clinics.filter((c) => c.published),
        })
      : result({}, 404);
  if (path === '/api/my-practice/profile')
    return result({
      visible: directoryVisible,
      name: user.fullName,
      specialty: 'قلب وأوعية دموية',
      clinics,
      bio: body.bio,
    });
  if (path === '/api/my-practice/visibility') {
    directoryVisible = body.visible;
    return result({
      visible: directoryVisible,
      name: user.fullName,
      specialty: 'قلب وأوعية دموية',
      clinics,
    });
  }
  if (path === '/api/my-practice')
    return result({
      visible: directoryVisible,
      name: user.fullName,
      specialty: 'قلب وأوعية دموية',
      clinics,
    });
  if (path.startsWith('/api/my-practice/clinics/')) {
    const id = path.split('/').pop(),
      existing = clinics.find((c) => c.id === id);
    if (method === 'DELETE') {
      const index = clinics.findIndex((c) => c.id === id);
      if (index >= 0) clinics.splice(index, 1);
      return result({});
    }
    const saved = { ...body, id, revision: (existing?.revision ?? 0) + 1 };
    if (existing) Object.assign(existing, saved);
    else clinics.push(saved);
    return result(saved);
  }
  if (path === '/auth/register') {
    role = body.role === 'doctor' ? 'doctor_pending' : body.role;
    Object.assign(user, { role, fullName: body.fullName, email: body.email, emailVerified: false });
    return result({ ...session, role, emailVerified: false }, 201);
  }
  if (path === '/api/doctor-applications/me')
    return professional ? result(professional) : result({ detail: 'No application yet' }, 404);
  if (path === '/api/doctor-applications' && method === 'POST') {
    professional = {
      ...body,
      id: 'professional-one',
      status: 'pending',
      revision: (professional?.revision ?? -1) + 1,
    };
    return result(professional, 201);
  }
  if (path.startsWith('/users/')) return result(user);
  if (path.startsWith('/patients/by-user/'))
    return revoked && role !== 'patient'
      ? result({ detail: 'Consent ended' }, 403)
      : result(profile);
  if (path === '/api/doctor-patient-relations/99999999-9999-4999-8999-999999999999') {
    if (method === 'PUT') accessRequestStatus = body.status;
    return result({
      id: '99999999-9999-4999-8999-999999999999',
      patientId: pid,
      doctorId: '22222222-2222-4222-8222-222222222222',
      doctorName: 'د. عمر حسن',
      patientName: user.fullName,
      status: accessRequestStatus,
    });
  }
  if (path === '/api/doctor-patient-relations') {
    if (url.searchParams.get('status') === 'pending') return result([]);
    if (url.searchParams.get('q') && !'ليلى أحمد'.includes(url.searchParams.get('q')!))
      return result([]);
    return result([
      {
        id: 'clinical-relation',
        patientId: pid,
        patientName: 'ليلى أحمد',
        doctorId: '22222222-2222-4222-8222-222222222222',
        doctorName: 'د. عمر حسن',
        status: 'accepted',
      },
    ]);
  }
  if (path === '/caregivers')
    return method === 'POST'
      ? result({ id: 'requested', status: 'pending' })
      : result([
          {
            id: 'caregiver-relation',
            patientUserId: pid,
            patientName: 'ليلى أحمد',
            caregiverUserId: '33333333-3333-4333-8333-333333333333',
            caregiverName: 'منى أحمد',
            status: 'accepted',
            canReceiveAlerts: false,
            relationType: 'family',
          },
        ]);
  if (path === '/api/push-devices/capabilities') return result({ enabled: false });
  if (path === '/auth/sessions')
    return result([
      {
        id: 'session-one',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    ]);
  if (path === '/api/notifications')
    return result([
      {
        id: 'notice-one',
        title: 'تنبيه تجريبي · Review notification',
        body: 'محتوى تجريبي للمراجعة · Fictional review content',
        read: false,
        sentAt: new Date().toISOString(),
      },
    ]);
  if (path === '/api/adherence-summary') return result(summary);
  if (path === '/api/dose-report')
    return result({
      summary,
      courses: treatments.map((rx, i) => ({
        prescriptionId: rx.id,
        medicationId: rx.medications[0].id,
        drugName: rx.medications[0].drugName,
        dosage: rx.medications[0].dosage,
        doctorName: rx.doctorName,
        source: rx.source,
        startDate: rx.startDate,
        endDate: rx.endDate,
        counts: i
          ? { taken: 3, late: 0, missed: 1, skipped: 0, pending: 1, cancelled: 1 }
          : { taken: 3, late: 2, missed: 0, skipped: 1, pending: 2, cancelled: 2 },
      })),
      days: [
        { date: date(), counts: summary },
        {
          date: date(-1),
          counts: { taken: 0, late: 0, missed: 0, skipped: 0, pending: 0, cancelled: 0 },
        },
      ],
    });
  if (path === '/api/dose-occurrences') return result(doses);
  if (path.endsWith('/confirm')) {
    const id = path.split('/')[3];
    doses = doses.map((dose) =>
      dose.id === id ? { ...dose, status: body.status, takenAt: body.takenAt } : dose,
    );
    return result(doses.find((dose) => dose.id === id));
  }
  if (path === '/api/treatments' && method === 'GET')
    return result(
      treatments.filter(
        (rx) => !url.searchParams.get('status') || rx.status === url.searchParams.get('status'),
      ),
    );
  if (path.endsWith('/versions')) {
    const rx = treatments.find((rx) => path.includes(rx.id));
    return result([
      {
        revision: 1,
        recordedAt: new Date().toISOString(),
        baseline: false,
        actorId: uid,
        snapshot: { ...rx, timezone: 'UTC' },
      },
    ]);
  }
  if (path.endsWith('/reminders') && method === 'PUT') {
    const rx = treatments.find((rx) => rx.id === path.split('/')[3]);
    if (!rx || rx.patientId !== uid || role !== 'patient') return result({}, 404);
    rx.remindersEnabled = body.enabled;
    if (!body.enabled)
      doses = doses.map((dose) =>
        dose.prescriptionId === rx.id && dose.status === 'pending'
          ? { ...dose, status: 'cancelled' }
          : dose,
      );
    return result({ prescriptionId: rx.id, enabled: body.enabled });
  }
  if (path.startsWith('/api/treatments/') && method === 'GET')
    return result(
      treatments.find((rx) => rx.id === path.split('/')[3]) || {},
      treatments.some((rx) => rx.id === path.split('/')[3]) ? 200 : 404,
    );
  if ((path === '/api/personal-plans' || path === '/api/treatments') && method === 'POST') {
    if (replay.has(body.eventId)) return result(replay.get(body.eventId));
    const personal = path === '/api/personal-plans',
      id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    treatments.push({
      id,
      patientId: pid,
      patientName: 'ليلى أحمد',
      doctorId: personal ? null : uid,
      doctorName: personal ? null : user.fullName,
      source: personal ? 'personal' : 'doctor',
      remindersEnabled: personal,
      startDate: body.startDate,
      endDate: body.endDate,
      diagnosis: body.diagnosis,
      reportedPrescriber: body.reportedPrescriber,
      status: 'active',
      medications: (personal ? [body.medication] : body.medications).map(
        (drug: any, i: number) => ({
          ...drug,
          id: 'new-med-' + i,
          active: true,
          assignable: true,
          schedules: drug.schedules.map((slot: any, n: number) => ({
            ...slot,
            id: 'new-slot-' + n,
          })),
        }),
      ),
    });
    replay.set(body.eventId, { prescriptionId: id });
    return result({ prescriptionId: id });
  }
  if (path === '/api/patient-visits') {
    if (method === 'POST') {
      const visit = {
        ...body,
        id: 'visit-new',
        patientId: pid,
        createdAt: new Date().toISOString(),
      };
      visits.push(visit);
      return result(visit);
    }
    return result(visits);
  }
  if (path.startsWith('/api/patient-visits/'))
    return result(visits.find((visit) => path.endsWith(visit.id)));
  if (path === '/api/smart-boxes') return result([]);
  if (path === '/api/doctor-patient-relations/pending')
    return result({
      count: params.get('request') === '1' && accessRequestStatus === 'pending' ? 1 : 0,
      latestId: params.get('request') === '1' ? '99999999-9999-4999-8999-999999999999' : null,
    });
  if (path === '/api/reminder-plan')
    return result({
      patientId: pid,
      timezone: 'UTC',
      rules: [],
      dismissals: [],
      iosNotifications: [],
      iosRepeats: [],
      iosRequiresPush: false,
    });
  return result({ detail: 'Unsupported fictional UI fixture: ' + path }, 404);
};
