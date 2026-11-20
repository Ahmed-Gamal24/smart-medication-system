let lang = "ar";
let featureLang = "ar";
const featureRoutes = {
  search: { role: "patient", route: "discover", extra: "" },
  profile: {
    role: "patient",
    route: "doctor-public?doctor=omar&clinic=omar-nasr",
    extra: "",
  },
  clinics: { role: "doctor", route: "clinics", extra: "" },
};
function refreshFeature(name) {
  for (const key of name ? [name] : Object.keys(featureRoutes)) {
    const item = featureRoutes[key];
    const url = `app.html?embed=1&role=${item.role}&lang=${featureLang}&large=${document.getElementById("feature-large").checked ? "1" : "0"}${item.extra}#${item.route}`;
    document.querySelector(`[data-feature="${key}"]`).src = url;
    document.querySelector(`[data-feature-open="${key}"]`).href = url.replace(
      "embed=1&",
      "",
    );
  }
  document.querySelectorAll("[data-feature-language]").forEach((b) => {
    b.classList.toggle("selected", b.dataset.featureLanguage === featureLang);
    b.setAttribute(
      "aria-pressed",
      String(b.dataset.featureLanguage === featureLang),
    );
  });
}
document.querySelectorAll("[data-feature-language]").forEach((b) =>
  b.addEventListener("click", () => {
    featureLang = b.dataset.featureLanguage;
    refreshFeature();
  }),
);
document
  .getElementById("feature-large")
  .addEventListener("change", () => refreshFeature());
document.querySelectorAll("[data-feature-preview]").forEach((link) =>
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const [name, route, scenario] = link.dataset.featurePreview.split(":");
    featureRoutes[name].route = route;
    featureRoutes[name].extra =
      scenario === "empty" ? "&area=maadi&specialty=skin" : "";
    refreshFeature(name);
  }),
);
const routeByRole = {
  patient: "today",
  doctor: "patient",
  caregiver: "patients",
};
const scenarioByRole = {
  patient: "normal",
  doctor: "normal",
  caregiver: "normal",
};
function refresh(role) {
  const roles = role ? [role] : Object.keys(routeByRole);
  for (const current of roles) {
    const url = `app.html?embed=1&role=${current}&lang=${lang}&large=${document.getElementById("large-text").checked ? "1" : "0"}&state=${scenarioByRole[current]}#${routeByRole[current]}`;
    document.querySelector(`iframe[data-role="${current}"]`).src = url;
    document.querySelector(`[data-open="${current}"]`).href = url.replace(
      "embed=1&",
      "",
    );
  }
  for (const current of ["ar", "en"]) {
    const b = document.getElementById(current === "ar" ? "arabic" : "english");
    b.classList.toggle("selected", lang === current);
    b.setAttribute("aria-pressed", String(lang === current));
  }
}
document.getElementById("arabic").addEventListener("click", () => {
  lang = "ar";
  refresh();
});
document.getElementById("english").addEventListener("click", () => {
  lang = "en";
  refresh();
});
document
  .getElementById("large-text")
  .addEventListener("change", () => refresh());
document.querySelectorAll("[data-preview]").forEach((link) =>
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const [role, route, scenario = "normal"] = link.dataset.preview.split(":");
    routeByRole[role] = route;
    scenarioByRole[role] = scenario;
    refresh(role);
  }),
);
function pane() {
  const selected = ["architecture", "acceptance", "discovery"].includes(
    location.hash.slice(1),
  )
    ? location.hash.slice(1)
    : "design";
  document
    .querySelectorAll(".pane")
    .forEach((p) => (p.hidden = p.id !== selected));
  document.querySelectorAll("[data-pane]").forEach((a) => {
    a.classList.toggle("current", a.dataset.pane === selected);
    if (a.dataset.pane === selected) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
window.addEventListener("hashchange", pane);
pane();
