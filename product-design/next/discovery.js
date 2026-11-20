// Fictional design data only. Coordinates below are percentages on an illustration,
// not geographic coordinates. No GPS, map provider, phone call or API is accessed.
export function createDiscovery(ui) {
  const {
    w,
    escape: esc,
    icon,
    tag,
    avatar,
    go,
    note,
    button,
    field,
    dialog,
    close,
    toast,
    lang,
    role,
    render,
  } = ui;
  const areas = {
    all: w("All Cairo areas", "كل مناطق القاهرة"),
    nasr: w("Nasr City", "مدينة نصر"),
    maadi: w("Maadi", "المعادي"),
    heliopolis: w("Heliopolis", "مصر الجديدة"),
  };
  const specialties = {
    all: w("All specialties", "كل التخصصات"),
    internal: w("Internal medicine", "باطنة"),
    skin: w("Dermatology", "جلدية"),
    children: w("Pediatrics", "أطفال"),
  };
  const weekdays = {
    sat: w("Saturday", "السبت"),
    sun: w("Sunday", "الأحد"),
    mon: w("Monday", "الاثنين"),
    tue: w("Tuesday", "الثلاثاء"),
    wed: w("Wednesday", "الأربعاء"),
    thu: w("Thursday", "الخميس"),
    fri: w("Friday", "الجمعة"),
  };
  const doctors = [
    {
      id: "omar",
      name: w("Dr Omar Hassan", "د. عمر حسن"),
      initial: w("O", "ع"),
      specialty: "internal",
      bio: w(
        "Internal medicine and chronic condition follow-up.",
        "باطنة ومتابعة الأمراض المزمنة.",
      ),
      approved: true,
      listed: true,
    },
    {
      id: "salma",
      name: w("Dr Salma Adel", "د. سلمى عادل"),
      initial: w("S", "س"),
      specialty: "skin",
      bio: w(
        "Dermatology consultations and follow-up.",
        "كشف ومتابعة الأمراض الجلدية.",
      ),
      approved: true,
      listed: true,
    },
    {
      id: "youssef",
      name: w("Dr Youssef Amin", "د. يوسف أمين"),
      initial: w("Y", "ي"),
      specialty: "children",
      bio: w(
        "Child health consultations and follow-up.",
        "كشف ومتابعة صحة الأطفال.",
      ),
      approved: true,
      listed: true,
    },
  ];
  const positions = {
    nasr: { x: 72, y: 44 },
    maadi: { x: 51, y: 79 },
    heliopolis: { x: 84, y: 23 },
  };
  let clinics = [
    {
      id: "omar-nasr",
      doctorId: "omar",
      name: w("Nasr City clinic", "عيادة مدينة نصر"),
      area: "nasr",
      address: w("Example street · second floor", "شارع تجريبي · الدور الثاني"),
      phone: w("Example clinic contact", "رقم عيادة تجريبي"),
      hours: [
        { day: "sat", from: "18:00", to: "21:00" },
        { day: "mon", from: "18:00", to: "21:00" },
      ],
      published: true,
      position: positions.nasr,
      distances: { nasr: 1.2, maadi: 14.4, heliopolis: 5.8 },
    },
    {
      id: "omar-maadi",
      doctorId: "omar",
      name: w("Maadi clinic", "عيادة المعادي"),
      area: "maadi",
      address: w("Example square · first floor", "ميدان تجريبي · الدور الأول"),
      phone: w("Example Maadi contact", "رقم عيادة المعادي التجريبي"),
      hours: [
        { day: "sun", from: "17:00", to: "20:00" },
        { day: "wed", from: "17:00", to: "20:00" },
      ],
      published: true,
      position: positions.maadi,
      distances: { nasr: 13.6, maadi: 0.9, heliopolis: 18.4 },
    },
    {
      id: "salma-heliopolis",
      doctorId: "salma",
      name: w("Heliopolis clinic", "عيادة مصر الجديدة"),
      area: "heliopolis",
      address: w("Example avenue · ground floor", "شارع توضيحي · الدور الأرضي"),
      phone: w("Example clinic contact", "رقم عيادة تجريبي"),
      hours: [
        { day: "tue", from: "16:30", to: "20:00" },
        { day: "thu", from: "16:30", to: "20:00" },
      ],
      published: true,
      position: positions.heliopolis,
      distances: { nasr: 5.6, maadi: 19.2, heliopolis: 1.1 },
    },
    {
      id: "youssef-maadi",
      doctorId: "youssef",
      name: w("Maadi children’s clinic", "عيادة الأطفال بالمعادي"),
      area: "maadi",
      address: w("Example building · first floor", "مبنى تجريبي · الدور الأول"),
      phone: w("Example clinic contact", "رقم عيادة تجريبي"),
      hours: [
        { day: "sat", from: "15:00", to: "19:00" },
        { day: "wed", from: "15:00", to: "19:00" },
      ],
      published: true,
      position: { x: 67, y: 80 },
      distances: { nasr: 12.8, maadi: 1.4, heliopolis: 17.8 },
    },
  ];
  const preview = new URLSearchParams(location.search);
  const state = {
    specialty: Object.hasOwn(specialties, preview.get("specialty"))
      ? preview.get("specialty")
      : "all",
    area: Object.hasOwn(areas, preview.get("area"))
      ? preview.get("area")
      : "all",
    origin: "nasr",
    view: preview.get("view") === "list" ? "list" : "map",
    selectedClinic: "omar-nasr",
    draft: null,
    nextId: 1,
  };
  const number = (value) =>
    new Intl.NumberFormat(lang, {
      maximumFractionDigits: 1,
      numberingSystem: lang === "ar" ? "arab" : "latn",
    }).format(value);
  const time = (value) => {
    const [h, m] = value.split(":").map(Number);
    const minutes = new Intl.NumberFormat(lang, {
      minimumIntegerDigits: 2,
      useGrouping: false,
      numberingSystem: lang === "ar" ? "arab" : "latn",
    }).format(m);
    return `${number(h % 12 || 12)}:${minutes} ${h >= 12 ? w("PM", "مساءً") : w("AM", "صباحًا")}`;
  };
  const distance = (clinic) =>
    `${number(clinic.distances[state.origin] || 1.5)} ${w("km approx.", "كم تقريبًا")}`;
  const clinicHours = (clinic) =>
    clinic.hours.map(
      (h) =>
        `${weekdays[h.day]} · ${time(h.from)} – ${time(h.to)}${h.to <= h.from ? w(" (next day)", " (اليوم التالي)") : ""}`,
    );
  const publicClinics = () =>
    clinics.filter(
      (c) =>
        c.published &&
        doctors.some((d) => d.id === c.doctorId && d.approved && d.listed),
    );
  const matches = () =>
    publicClinics()
      .filter(
        (c) =>
          (state.area === "all" || c.area === state.area) &&
          (state.specialty === "all" ||
            doctors.find((d) => d.id === c.doctorId).specialty ===
              state.specialty),
      )
      .sort((a, b) => a.distances[state.origin] - b.distances[state.origin]);
  const grouped = () =>
    [...new Map(matches().map((c) => [c.doctorId, null])).keys()].map((id) => ({
      doctor: doctors.find((d) => d.id === id),
      nearest: matches().find((c) => c.doctorId === id),
    }));
  const link = (doctorId, clinicId) =>
    `doctor-public?doctor=${doctorId}${clinicId ? "&clinic=" + clinicId : ""}`;
  const hashParams = () =>
    new URLSearchParams(location.hash.split("?")[1] || "");
  const selectedDoctor = () =>
    doctors.find((d) => d.id === hashParams().get("doctor")) || doctors[0];
  function illustration() {
    return `<svg class="map-illustration" viewBox="0 0 360 230" preserveAspectRatio="none" aria-hidden="true">
      <rect width="360" height="230" fill="#eef0e6"/>
      <path d="M38-20C72 22 42 56 63 89S44 152 73 184s16 39 19 63" stroke="#c0dde0" stroke-width="32" fill="none"/>
      <path d="M96-15 123 245M166-10 188 245M263-10 242 245M337-10 299 245M65 34 380 59M80 98 380 109M86 157 380 171M85 210 380 220" stroke="white" stroke-width="12" fill="none"/>
      <path d="M98 0 118 230M180 0 201 230M0 72 360 142M91 200 360 15" stroke="#d9d9ca" stroke-width="3" fill="none"/>
      <path d="m126 12 27 6 4 28-27-6Zm77 111 28 5-3 25-25-3Zm94 46 30 5-10 25-29-7Z" fill="#cddfc7"/>
    </svg><span class="map-area nasr">${areas.nasr}</span><span class="map-area maadi">${areas.maadi}</span><span class="map-area heliopolis">${areas.heliopolis}</span>`;
  }
  function map(found, edit = false) {
    return `<div class="discovery-map ${edit ? "editor-map" : ""}" role="group" aria-label="${w("Illustrative clinic map, not a live map", "خريطة توضيحية للعيادات، وليست خريطة حقيقية")}">
      ${illustration()}
      ${found.map((c) => `<button type="button" class="clinic-pin ${c.id === state.selectedClinic || edit ? "selected" : ""}" style="left:${c.position.x}%;top:${c.position.y}%" data-action="directory-pin" data-clinic="${esc(c.id)}" aria-label="${esc(doctors.find((d) => d.id === c.doctorId)?.name || w("Clinic location", "موقع العيادة"))} · ${esc(c.name)}" aria-pressed="${c.id === state.selectedClinic || edit}">${icon("pin")}</button>`).join("")}
      <span class="map-demo-label">${w("Illustration · fictional locations", "رسم توضيحي · مواقع افتراضية")}</span>
    </div>`;
  }
  function branchSummary(clinic) {
    const d = doctors.find((d) => d.id === clinic.doctorId);
    return `<article class="card selected-clinic"><div class="row between"><div class="grow"><span class="eyebrow">${esc(clinic.name)}</span><h3>${d.name}</h3><p class="small muted">${specialties[d.specialty]} · ${distance(clinic)}</p></div>${avatar(d.initial)}</div><a class="button secondary" href="#${link(d.id, clinic.id)}">${w("Clinic details and hours", "تفاصيل العيادة ومواعيدها")}${icon("back", "chevron")}</a></article>`;
  }
  function doctorCard({ doctor: d, nearest: c }) {
    const count = publicClinics().filter((x) => x.doctorId === d.id).length;
    return `<article class="card directory-doctor" data-doctor="${d.id}"><div class="row align-start"><span class="doctor-avatar">${avatar(d.initial)}</span><div class="grow"><a class="card-link" href="#${link(d.id, c.id)}"><h2>${d.name}</h2></a><p class="small muted">${specialties[d.specialty]}</p><span class="reviewed-label">${icon("shield")}${w("Account reviewed", "تمت مراجعة الحساب")}</span></div></div><div class="clinic-snippet"><div class="row between wrap"><strong>${esc(c.name)}</strong>${tag(distance(c), "neutral")}</div><p>${esc(c.address)}</p><p class="small muted">${clinicHours(c)[0]}</p></div><div class="row between wrap"><span class="small muted">${count > 1 ? w(`${count} clinic locations`, `${number(count)} عيادات للطبيب`) : w("One clinic location", "عيادة واحدة")}</span><a class="text-button" href="#${link(d.id, c.id)}">${w("View doctor", "عرض الطبيب")}${icon("back", "chevron")}</a></div></article>`;
  }
  function searchResults() {
    const found = matches(),
      results = grouped();
    let selected = found.find((c) => c.id === state.selectedClinic) || found[0];
    if (selected) state.selectedClinic = selected.id;
    return `<div class="directory-count"><strong>${number(results.length)} ${w("doctors", "أطباء")}</strong><span>${number(found.length)} ${w("clinic locations", "مواقع عيادات")} · ${w("nearest first", "الأقرب أولًا")}</span></div>${found.length === 0 ? `<div class="empty-state"><div class="empty-icon">${icon("search")}</div><h2>${w("No matching clinics here", "لا توجد عيادات مطابقة هنا")}</h2><p>${w("Try another area or a different specialty. Only published clinics appear.", "جرّب منطقة أخرى أو تخصصًا مختلفًا. تظهر العيادات المنشورة فقط.")}</p>${button(w("Show all doctors", "عرض كل الأطباء"), "directory-reset", "secondary")}</div>` : state.view === "map" ? `${map(found)}${branchSummary(selected)}` : `<div class="stack compact directory-results">${results.map(doctorCard).join("")}</div>`}`;
  }
  function search() {
    return `<div class="stack discovery-stack"><div class="section-title"><div><h1>${w("Find a doctor", "ابحث عن طبيب")}</h1><p class="small muted">${w("Choose a specialty. Find the right clinic.", "اختار التخصص وشوف العيادة المناسبة.")}</p></div><button class="icon-button" data-action="directory-location" aria-label="${w("Choose search location", "اختيار موقع البحث")}">${icon("locate")}</button></div><div class="discovery-location">${icon("pin")}<span>${w("Search around", "البحث حول")} <strong>${areas[state.origin]}</strong></span><span class="small muted">${w("Demo", "تجريبي")}</span></div><div class="directory-filters"><label class="field"><span>${w("Specialty", "التخصص")}</span><select name="directory-specialty">${Object.entries(
      specialties,
    )
      .map(
        ([id, label]) =>
          `<option value="${id}" ${id === state.specialty ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select></label><label class="field"><span>${w("Area", "المنطقة")}</span><select name="directory-area">${Object.entries(
      areas,
    )
      .map(
        ([id, label]) =>
          `<option value="${id}" ${id === state.area ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select></label></div><div class="segmented" role="group" aria-label="${w("Result view", "طريقة عرض النتائج")}"><button data-action="directory-map" class="${state.view === "map" ? "selected" : ""}" aria-pressed="${state.view === "map"}">${icon("map")}${w("Map", "خريطة")}</button><button data-action="directory-list" class="${state.view === "list" ? "selected" : ""}" aria-pressed="${state.view === "list"}">${icon("list")}${w("List", "قائمة")}</button></div><section id="directory-results" class="stack compact" aria-live="polite">${searchResults()}</section></div>`;
  }
  function publicProfile() {
    const d = selectedDoctor(),
      own = d.id === "omar" && role === "doctor";
    const available = clinics.filter((c) => c.doctorId === d.id && c.published);
    const selected = hashParams().get("clinic");
    available.sort(
      (a, b) => Number(b.id === selected) - Number(a.id === selected),
    );
    if (!own && (!d.listed || !d.approved || !available.length))
      return `<div class="empty-state"><h1>${w("Profile unavailable", "الملف غير متاح")}</h1>${go(w("Back to search", "العودة للبحث"), "discover")}</div>`;
    return `<div class="stack"><div class="doctor-public-hero"><div class="profile-head">${avatar(d.initial, "lg")}<div><h1>${d.name}</h1><p>${specialties[d.specialty]}</p></div></div><span class="reviewed-label">${icon("shield")}${w("Professional account reviewed by the platform", "تمت مراجعة الحساب المهني بالمنصة")}</span><p class="small muted">${d.bio}</p></div>${own ? note(d.listed ? w("Owner preview. Published locations can appear in search.", "معاينة الطبيب. العيادات المنشورة تظهر في البحث.") : w("Your public profile is hidden from search.", "ملفك العام مخفي من البحث."), "soft") : ""}<div class="section-title"><h2>${w("Clinics and doctor hours", "العيادات ومواعيد الطبيب")}</h2><span class="small muted">${number(available.length)} ${w("locations", "مواقع")}</span></div>${available.map((c) => clinicCard(c, c.id === selected)).join("")}${note(w("Viewing a public profile does not share your health record. Clinic hours are supplied by the doctor.", "فتح الملف العام لا يشارك سجلك الصحي. المواعيد يحددها الطبيب."))}</div>`;
  }
  function clinicCard(c, selected = false) {
    return `<article class="card public-clinic ${selected ? "clinic-highlight" : ""}" data-clinic-card="${c.id}"><div class="row between wrap"><h3>${esc(c.name)}</h3>${tag(areas[c.area], "neutral")}</div><p class="clinic-address">${icon("pin")}<span>${esc(c.address)}</span></p><div class="clinic-schedule"><p class="eyebrow">${w("DOCTOR’S HOURS AT THIS CLINIC", "مواعيد وجود الطبيب في هذه العيادة")}</p>${c.hours.map((h) => `<div class="hours-row"><strong>${weekdays[h.day]}</strong><span>${time(h.from)} – ${time(h.to)}${h.to <= h.from ? w(" · next day", " · اليوم التالي") : ""}</span></div>`).join("")}</div><div class="clinic-contact"><span class="small muted">${icon("phone")}${esc(c.phone) || w("No contact provided", "رقم التواصل غير مسجّل")}</span></div><div class="clinic-actions"><button class="button secondary" data-action="directory-directions" data-clinic="${c.id}">${icon("map")}${w("Directions", "الاتجاهات")}</button><button class="button outline" data-action="directory-call" data-clinic="${c.id}" ${c.phone ? "" : "disabled"}>${icon("phone")}${w("Call clinic", "اتصال بالعيادة")}</button></div>${selected ? `<p class="small muted selected-hint">${w("Selected from your search results", "العيادة التي اخترتها من نتائج البحث")}</p>` : ""}</article>`;
  }
  function manage() {
    const own = clinics.filter((c) => c.doctorId === "omar");
    return `<div class="stack"><div><h1>${w("My clinics", "عياداتي")}</h1><p class="small muted">${w("A separate location and schedule for every clinic.", "مكان ومواعيد مستقلة لكل عيادة.")}</p></div><div class="card directory-visibility"><div class="row between"><div class="grow"><h3>${w("Appear in doctor search", "الظهور في بحث الأطباء")}</h3><p class="small muted">${doctors[0].listed ? w("Your published clinics can be found.", "يمكن العثور على عياداتك المنشورة.") : w("Your profile is currently hidden.", "ملفك العام مخفي حاليًا.")}</p></div><button class="switch" role="switch" aria-checked="${doctors[0].listed}" aria-label="${w("Public doctor profile visibility", "ظهور الملف العام للطبيب")}" data-action="directory-visibility"><span></span></button></div><a class="text-button" href="#${link("omar")}">${w("Preview my public profile", "معاينة ملفي العام")}${icon("back", "chevron")}</a></div>${own
      .map(
        (c) =>
          `<article class="card managed-clinic"><div class="row between wrap"><h2>${esc(c.name)}</h2>${tag(c.published ? w("Published", "منشورة") : w("Hidden", "مخفية"), c.published ? "" : "neutral")}</div><p class="small muted">${areas[c.area]} · ${esc(c.address)}</p><div class="managed-hours">${clinicHours(
            c,
          )
            .map((line) => `<p>${line}</p>`)
            .join(
              "",
            )}</div><a class="button outline" href="#clinic-edit?clinic=${c.id}">${icon("settings")}${w("Edit this clinic", "تعديل هذه العيادة")}</a></article>`,
      )
      .join(
        "",
      )}<div class="floating-action">${go(w("Add another clinic", "إضافة عيادة أخرى"), "clinic-edit", "", "plus")}</div></div>`;
  }
  function getDraft() {
    const id = hashParams().get("clinic") || "new";
    if (state.draft?.id === id) return state.draft;
    const existing = clinics.find((c) => c.id === id && c.doctorId === "omar");
    if (id !== "new" && !existing) return null;
    state.draft = existing
      ? structuredClone(existing)
      : {
          id: "new",
          doctorId: "omar",
          name: "",
          area: "nasr",
          address: "",
          phone: "",
          hours: [],
          published: false,
          position: null,
        };
    return state.draft;
  }
  function captureDraft() {
    const form = document.getElementById("clinic-form");
    if (!form || !state.draft) return;
    const values = new FormData(form);
    for (const key of ["name", "area", "address", "phone"])
      state.draft[key] = String(values.get("clinic-" + key) || "");
    state.draft.published = values.has("clinic-published");
    for (const h of state.draft.hours) {
      h.from = String(values.get("from-" + h.day) || h.from);
      h.to = String(values.get("to-" + h.day) || h.to);
    }
  }
  function timeOptions(selected) {
    return Array.from(
      { length: 48 },
      (_, n) =>
        `${String(Math.floor(n / 2)).padStart(2, "0")}:${n % 2 ? "30" : "00"}`,
    )
      .map(
        (value) =>
          `<option value="${value}" ${value === selected ? "selected" : ""}>${time(value)}</option>`,
      )
      .join("");
  }
  function edit() {
    const d = getDraft();
    if (!d)
      return `<div class="empty-state"><h1>${w("Clinic unavailable", "العيادة غير متاحة")}</h1>${go(w("Back to my clinics", "العودة لعياداتي"), "clinics")}</div>`;
    return `<div class="stack"><div><h1>${d.id === "new" ? w("Add a clinic", "إضافة عيادة") : w("Edit clinic", "تعديل العيادة")}</h1><p class="small muted">${w("These details belong to this location only.", "البيانات دي خاصة بمكان العيادة دي فقط.")}</p></div><form id="clinic-form" class="stack"><section class="card stack"><h2>${w("Location and contact", "المكان والتواصل")}</h2>${field("clinic-name", w("Clinic name", "اسم العيادة"), d.name, "", "text", 'required maxlength="120"')}<label class="field"><span>${w("Area", "المنطقة")}</span><select name="clinic-area">${Object.entries(
      areas,
    )
      .filter(([id]) => id !== "all")
      .map(
        ([id, label]) =>
          `<option value="${id}" ${d.area === id ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select></label>${field("clinic-address", w("Detailed address", "العنوان بالتفصيل"), d.address, w("Street, building and floor", "الشارع والمبنى والدور"), "text", 'required maxlength="300"')}<button type="button" class="location-picker ${d.position ? "chosen" : ""}" data-action="directory-pick-location">${icon("pin")}<span><strong>${d.position ? w("Location selected in preview", "تم تحديد المكان في المعاينة") : w("Choose location on map", "تحديد الموقع على الخريطة")}</strong><small>${w("Illustrative preview only", "معاينة توضيحية فقط")}</small></span>${icon("back", "chevron")}</button>${field("clinic-phone", w("Clinic contact number", "رقم تواصل العيادة"), d.phone, w("A clinic number you choose to publish, not your account phone.", "رقم العيادة الذي تختار نشره، مستقل عن رقم حسابك."), "tel", 'maxlength="30"')}</section><section class="card stack"><div><h2>${w("Your hours at this clinic", "مواعيد وجودك في العيادة")}</h2><p class="small muted">${w("Select your days, then set each day’s hours.", "اختار الأيام وحدد مواعيد كل يوم.")}</p></div><div class="weekday-picker" role="group" aria-label="${w("Doctor working days", "أيام وجود الطبيب")}">${Object.entries(
      weekdays,
    )
      .map(
        ([id, label]) =>
          `<button type="button" data-action="directory-day" data-day="${id}" class="day-button ${d.hours.some((h) => h.day === id) ? "selected" : ""}" aria-pressed="${d.hours.some((h) => h.day === id)}">${label}</button>`,
      )
      .join(
        "",
      )}</div>${d.hours.map((h) => `<div class="day-hours"><h3>${weekdays[h.day]}</h3><div class="directory-filters"><label class="field"><span>${w("From", "من")}</span><select name="from-${h.day}">${timeOptions(h.from)}</select></label><label class="field"><span>${w("Until", "إلى")}</span><select name="to-${h.day}">${timeOptions(h.to)}</select></label></div>${h.to <= h.from ? `<p class="small muted">${w("Ends the next day", "ينتهي في اليوم التالي")}</p>` : ""}</div>`).join("")}</section><label class="publish-choice"><input type="checkbox" name="clinic-published" ${d.published ? "checked" : ""}><span><strong>${w("Show this clinic in search", "إظهار العيادة في نتائج البحث")}</strong><small>${w("Your professional profile must also be visible.", "يشترط تفعيل ظهور ملفك المهني أيضًا.")}</small></span></label><p id="clinic-error" class="error-text" role="alert" hidden></p><div class="floating-action"><button class="button" type="submit">${icon("check")}${w("Save preview changes", "حفظ التعديلات في المعاينة")}</button></div></form></div>`;
  }
  function action(action, target) {
    if (!action.startsWith("directory-")) return false;
    switch (action) {
      case "directory-map":
        state.view = "map";
        render();
        break;
      case "directory-list":
        state.view = "list";
        render();
        break;
      case "directory-pin":
        if (document.getElementById("clinic-form")) break;
        state.selectedClinic = target.dataset.clinic;
        render();
        break;
      case "directory-reset":
        state.specialty = "all";
        state.area = "all";
        render();
        break;
      case "directory-location":
        dialog(
          w("Choose search location", "اختيار موقع البحث"),
          `<p>${w("The live app will ask for foreground location permission. This preview uses a fictional point in Nasr City and never accesses GPS. You can also choose an area manually.", "التطبيق الفعلي سيطلب صلاحية الموقع أثناء الاستخدام. المعاينة تستخدم نقطة افتراضية في مدينة نصر ولا تقرأ GPS. تقدر تختار المنطقة يدويًا.")}</p>`,
          button(
            w("Use example location", "استخدام الموقع التجريبي"),
            "directory-use-location",
            "secondary",
            "locate",
          ),
        );
        break;
      case "directory-use-location":
        state.origin = "nasr";
        state.area = "all";
        close();
        render();
        break;
      case "directory-call":
      case "directory-directions": {
        const c = clinics.find((x) => x.id === target.dataset.clinic);
        if (!c) break;
        dialog(
          action === "directory-call"
            ? w("Call this clinic", "الاتصال بهذه العيادة")
            : w("Directions to this clinic", "الاتجاهات لهذه العيادة"),
          `<div class="contact-target"><h3>${esc(c.name)}</h3><p>${areas[c.area]} · ${esc(c.address)}</p><p>${action === "directory-call" ? esc(c.phone) : ""}</p></div><p>${action === "directory-call" ? w("The native app will open the dialer for this clinic. No call is made from this fictional preview.", "التطبيق الفعلي يفتح الاتصال برقم هذه العيادة. المعاينة لا تجري اتصالًا.") : w("The native app will open directions to this clinic’s coordinates. This preview contains no real coordinates.", "التطبيق الفعلي يفتح الاتجاهات لإحداثيات هذه العيادة. المعاينة لا تحتوي على إحداثيات حقيقية.")}</p>`,
          "",
        );
        break;
      }
      case "directory-visibility":
        doctors[0].listed = !doctors[0].listed;
        render();
        break;
      case "directory-day": {
        captureDraft();
        const day = target.dataset.day;
        const d = state.draft;
        if (!d) break;
        const exists = d.hours.some((h) => h.day === day);
        d.hours = exists
          ? d.hours.filter((h) => h.day !== day)
          : [...d.hours, { day, from: "18:00", to: "21:00" }];
        d.hours.sort(
          (a, b) =>
            Object.keys(weekdays).indexOf(a.day) -
            Object.keys(weekdays).indexOf(b.day),
        );
        render();
        break;
      }
      case "directory-pick-location":
        captureDraft();
        dialog(
          w("Clinic map location", "موقع العيادة على الخريطة"),
          `<div class="discovery-map location-preview">${illustration()}<span class="static-map-pin" style="left:${positions[state.draft.area].x}%;top:${positions[state.draft.area].y}%">${icon("pin")}</span></div><p>${w("Illustrative position in", "موضع توضيحي في")} ${areas[state.draft.area]}. ${w("The native map picker will allow placing a precise geographic pin.", "خريطة التطبيق الفعلي ستتيح وضع دبوس جغرافي دقيق.")}</p>`,
          button(
            w("Confirm preview location", "تأكيد الموضع في المعاينة"),
            "directory-confirm-location",
          ),
        );
        break;
      case "directory-confirm-location":
        state.draft.position = { ...positions[state.draft.area] };
        close();
        render();
        break;
      case "directory-leave":
        if (state.draft) captureDraft();
        dialog(
          w("Leave clinic editing?", "الخروج من تعديل العيادة؟"),
          `<p>${w("Unsaved edits will be discarded.", "التعديلات غير المحفوظة ستُلغى.")}</p>`,
          button(
            w("Discard edits and leave", "إلغاء التعديلات والخروج"),
            "directory-discard",
            "danger",
          ),
        );
        break;
      case "directory-discard":
        state.draft = null;
        close();
        location.hash = "clinics";
        break;
    }
    return true;
  }
  function change(target) {
    if (target.name === "directory-specialty") {
      state.specialty = target.value;
      render();
    } else if (target.name === "directory-area") {
      state.area = target.value;
      if (target.value !== "all") state.origin = target.value;
      render();
    } else if (target.name === "clinic-area") {
      captureDraft();
      state.draft.position = null;
      render();
    } else if (
      target.name?.startsWith("from-") ||
      target.name?.startsWith("to-")
    ) {
      captureDraft();
    }
  }
  function submit(form) {
    if (form.id !== "clinic-form") return false;
    captureDraft();
    const d = state.draft;
    const error = document.getElementById("clinic-error");
    let message = "";
    if (!d.name.trim() || !d.address.trim())
      message = w(
        "Enter the clinic name and detailed address.",
        "اكتب اسم العيادة وعنوانها بالتفصيل.",
      );
    else if (!d.position)
      message = w(
        "Choose the clinic’s map location.",
        "حدّد موقع العيادة على الخريطة.",
      );
    else if (!d.hours.length)
      message = w(
        "Choose at least one working day.",
        "اختار يوم عمل واحدًا على الأقل.",
      );
    else if (d.hours.some((h) => h.from === h.to))
      message = w(
        "Start and end times must differ.",
        "موعد البداية والنهاية يجب أن يكونا مختلفين.",
      );
    if (message) {
      error.textContent = message;
      error.hidden = false;
      error.scrollIntoView({ block: "nearest" });
      return true;
    }
    const id = d.id === "new" ? `omar-extra-${state.nextId++}` : d.id;
    const distances = {
      nasr: 3.1,
      maadi: 4.2,
      heliopolis: 6.4,
      ...(clinics.find((c) => c.id === id)?.distances || {}),
    };
    const saved = { ...structuredClone(d), id, distances };
    const i = clinics.findIndex((c) => c.id === id);
    if (i < 0) clinics.push(saved);
    else clinics[i] = saved;
    state.draft = null;
    location.hash = "clinics";
    toast(
      w(
        "Preview updated only. No clinic was published to a live service.",
        "تم تحديث المعاينة فقط. لم تُنشر عيادة على خدمة فعلية.",
      ),
    );
    return true;
  }
  return {
    pages: {
      discover: search,
      "doctor-public": publicProfile,
      clinics: manage,
      "clinic-edit": edit,
    },
    titles: {
      discover: w("Find a doctor", "ابحث عن طبيب"),
      "doctor-public": w("Doctor profile", "ملف الطبيب"),
      clinics: w("My clinics", "عياداتي"),
      "clinic-edit": w("Clinic details", "بيانات العيادة"),
    },
    parent: (name) =>
      name === "doctor-public"
        ? role === "doctor"
          ? "clinics"
          : "discover"
        : name === "clinic-edit"
          ? "clinics"
          : "space",
    allowed: (name) =>
      name === "discover"
        ? role === "patient"
        : name === "doctor-public"
          ? ["patient", "doctor"].includes(role)
          : role === "doctor",
    action,
    change,
    submit,
  };
}
