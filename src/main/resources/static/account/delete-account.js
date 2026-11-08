"use strict";
(() => {
  const parameters = new URLSearchParams(location.hash.slice(1)),
    token = parameters.get("token"),
    arabic = parameters.get("lang") === "ar";
  history.replaceState(null, "", location.pathname);
  document.documentElement.lang = arabic ? "ar" : "en";
  document.documentElement.dir = arabic ? "rtl" : "ltr";
  const text = arabic
    ? {
        title: "حذف حسابك",
        description:
          "يحذف الإجراء حسابك وسجلات المريض وروابط الأجهزة وعلاقات المشاركة والجلسات. تبقى الوصفات التي أصدرتها لمرضى آخرين في سجلاتهم بمرجع لطبيب حذف حسابه. قد تبقى سجلات الأمان والنسخ الاحتياطية وفق سياسة احتفاظ الجهة المشغلة.",
        warning:
          "لا يمكن التراجع عن الحذف. لن تتم مزامنة التأكيدات المعلقة على هاتفك بعد الحذف.",
        email: "البريد الإلكتروني للحساب",
        send: "إرسال رابط التأكيد",
        confirm: "أؤكد حذف حسابي وبياناتي",
        sent: "إذا كان الحساب مؤهلًا، ستصلك رسالة تأكيد الحذف.",
        deleted: "تم حذف الحساب. يمكنك إغلاق هذه الصفحة.",
        error: "تعذر إكمال الإجراء. اطلب رابطًا جديدًا أو حاول مجددًا لاحقًا.",
      }
    : {
        title: "Delete your account",
        description: document.getElementById("description").textContent,
        warning: document.getElementById("warning").textContent,
        email: "Account email address",
        send: "Send confirmation link",
        confirm: "Confirm deletion of my account and data",
        sent: "If the account is eligible, a deletion confirmation email will arrive shortly.",
        deleted: "Your account has been deleted. You can close this page.",
        error:
          "Unable to complete this action. Request a new link or try again later.",
      };
  const brand = arabic ? "دواك" : "Dawak";
  document.querySelector(".brand").textContent = brand;
  document.title = text.title + " — " + brand;
  for (const id of ["title", "description", "warning"])
    document.getElementById(id).textContent = text[id];
  document.getElementById("email-label").textContent = text.email;
  const form = document.getElementById("delete-form"),
    button = document.getElementById("submit"),
    email = document.getElementById("email"),
    status = document.getElementById("status");
  if (token) {
    document.getElementById("email-fields").hidden = true;
    email.required = false;
    button.textContent = text.confirm;
  } else button.textContent = text.send;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      const response = await fetch(
        token
          ? "/auth/confirm-account-deletion"
          : "/auth/request-account-deletion",
        {
          method: "POST",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(token ? { token } : { email: email.value }),
        },
      );
      if (response.ok) {
        form.hidden = true;
        status.textContent = token ? text.deleted : text.sent;
      } else {
        status.textContent = text.error;
        button.disabled = false;
      }
    } catch {
      status.textContent = text.error;
      button.disabled = false;
    }
  });
})();
