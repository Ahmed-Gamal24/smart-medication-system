// Injected only into a disposable static export. Never imported by mobile/index.ts.
import { Alert } from "react-native";

// React Native Web does not render Alert.alert. Keep the same application text and
// callbacks in an explicitly labelled browser dialog; this is not native OS chrome.
Alert.alert = (title, message, buttons) => {
  document.getElementById("design-native-dialog")?.remove();
  const dialog = document.createElement("dialog");
  dialog.id = "design-native-dialog";
  dialog.dir =
    new URLSearchParams(location.search).get("lang") === "en" ? "ltr" : "rtl";
  dialog.style.cssText =
    "max-width:min(360px,90vw);border:1px solid #d4dfd3;border-radius:22px;padding:24px;color:#1d3b32;background:#fff;font:18px/1.7 system-ui;";
  const heading = document.createElement("h2");
  heading.textContent = title;
  dialog.append(heading);
  if (message) {
    const copy = document.createElement("p");
    copy.textContent = message;
    dialog.append(copy);
  }
  const label = document.createElement("small");
  label.textContent =
    dialog.dir === "rtl"
      ? "معاينة حوار النظام في المتصفح"
      : "Browser preview of a system dialog";
  dialog.append(label);
  for (const action of buttons?.length ? buttons : [{ text: "OK" }]) {
    const button = document.createElement("button");
    button.textContent = action.text || "OK";
    button.style.cssText =
      "display:block;width:100%;min-height:48px;margin-top:12px;border-radius:12px;border:1px solid #c7d4cc;background:#f5f7f1;color:#174e40;font:inherit;cursor:pointer;";
    button.onclick = () => {
      dialog.close();
      dialog.remove();
      action.onPress?.();
    };
    dialog.append(button);
  }
  document.body.append(dialog);
  dialog.showModal();
};

// A small review strip sits outside the application. Role/route controls live in
// the catalogue, and each deep link starts a fresh fictional session.
const strip = document.createElement("aside");
strip.id = "design-review-strip";
strip.dir = "rtl";
strip.style.cssText =
  "position:fixed;z-index:9999;inset:0 0 auto;background:#173d32;color:white;text-align:center;padding:5px;font:12px/1.6 system-ui;height:30px;box-sizing:border-box;";
const link = document.createElement("a");
link.href = "../index.html";
link.textContent = "فهرس الشاشات / Screen catalogue";
link.style.color = "#fff";
strip.append(
  link,
  document.createTextNode(" · بيانات تجريبية / Fictional data"),
);
document.body.append(strip);
const style = document.createElement("style");
style.textContent = "#root{height:calc(100% - 30px)!important;margin-top:30px}";
document.head.append(style);
