(() => {
  const rows = window.DawakScreens;
  const groups = [
    ["all", "كل الشاشات"],
    ["access", "الدخول"],
    ["patient", "المريض"],
    ["discovery", "البحث عن طبيب"],
    ["doctor", "الطبيب"],
    ["onboarding", "تسجيل الطبيب"],
    ["caregiver", "المرافق"],
    ["account", "الحساب والإعدادات"],
  ];
  const roles = {
    patient: "المريض",
    doctor: "الطبيب",
    caregiver: "المرافق",
    doctor_pending: "طبيب قيد المراجعة",
    auth: "زائر",
  };
  let group = "all";
  let language = "ar";
  let current;
  const $ = (id) => document.getElementById(id);
  const initial = location.hash.slice(1);
  const choose = (entry) => {
    current = entry;
    const url = window.DawakScreenUrl(entry, language);
    $("app-preview").src = url;
    $("open-screen").href = url;
    $("screen-title").textContent = entry.ar;
    $("screen-subtitle").textContent = entry.en;
    $("screen-note").textContent =
      entry.note ||
      "هذه واجهة التطبيق الحالية. جرّب الأزرار والبطاقات داخل المعاينة للوصول إلى التفاصيل والخطوات التالية.";
    $("screen-role").textContent = roles[entry.role];
    $("screen-route").textContent = entry.screen;
    $("screen-source").textContent = entry.source;
    history.replaceState(null, "", "#" + entry.id);
    document
      .querySelectorAll("#screens a")
      .forEach((a) =>
        a.setAttribute("aria-current", String(a.dataset.id === entry.id)),
      );
  };
  function render() {
    const query = $("search").value.trim().toLowerCase();
    const visible = rows.filter(
      (entry) =>
        (group === "all" || entry.group === group) &&
        `${entry.ar} ${entry.en} ${entry.screen}`.toLowerCase().includes(query),
    );
    $("screens").replaceChildren();
    for (const entry of visible) {
      const link = document.createElement("a");
      link.href = window.DawakScreenUrl(entry, language);
      link.dataset.id = entry.id;
      link.textContent = entry.ar;
      link.setAttribute("aria-current", String(current?.id === entry.id));
      const label = document.createElement("small");
      label.textContent = entry.en;
      label.dir = "ltr";
      link.append(label);
      link.onclick = (event) => {
        if (event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        choose(entry);
      };
      $("screens").append(link);
    }
    $("count").textContent =
      `${visible.length} من ${rows.length} شاشة وحالة عرض`;
  }
  for (const [key, label] of groups) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(group === key));
    button.onclick = () => {
      group = key;
      document
        .querySelectorAll("#groups button")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      render();
    };
    $("groups").append(button);
  }
  $("search").oninput = render;
  $("language").onchange = () => {
    language = $("language").value;
    render();
    choose(current);
  };
  if (window.DawakDesignVersion) {
    const v = window.DawakDesignVersion;
    $("version").textContent =
      `${v.generatedAt.slice(0, 10)} · ${v.commit.slice(0, 7)}`;
  }
  render();
  choose(
    rows.find((entry) => entry.id === initial) ||
      rows.find(
        (entry) => entry.screen === "today" && entry.role === "patient",
      ),
  );
})();
