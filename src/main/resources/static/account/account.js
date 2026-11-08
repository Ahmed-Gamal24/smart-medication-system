"use strict";
(() => {
  const parameters = new URLSearchParams(location.hash.slice(1));
  const token = parameters.get("token");
  const arabic = parameters.get("lang") === "ar";
  history.replaceState(null, "", location.pathname);
  document.documentElement.lang = arabic ? "ar" : "en";
  document.documentElement.dir = arabic ? "rtl" : "ltr";
  const text = arabic
    ? {
        verify: "تأكيد البريد الإلكتروني",
        reset: "تعيين كلمة مرور جديدة",
        change: "تأكيد تغيير البريد الإلكتروني",
        instructions: "أكمل الإجراء لحسابك. لا تشارك هذا الرابط مع أي شخص.",
        password: "كلمة المرور الجديدة (٨ أحرف على الأقل)",
        confirmation: "تأكيد كلمة المرور",
        submit: "تأكيد",
        missing: "الرابط غير صالح. اطلب رابطًا جديدًا من التطبيق.",
        mismatch: "كلمتا المرور غير متطابقتين.",
        success: "تم بنجاح. يمكنك العودة إلى التطبيق وتسجيل الدخول.",
        invalid:
          "الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا من التطبيق.",
        network: "تعذر الاتصال. تحقق من اتصالك وحاول مجددًا.",
        limited: "طلبات كثيرة. انتظر قليلًا وحاول مجددًا.",
      }
    : {
        verify: "Verify email",
        reset: "Reset password",
        change: "Confirm email change",
        instructions:
          "Complete this action for your account. Never share this link.",
        password: "New password (at least 8 characters)",
        confirmation: "Confirm password",
        submit: "Confirm",
        missing: "This link is invalid. Request a new link in the app.",
        mismatch: "Passwords do not match.",
        success: "Done. Return to the app and sign in.",
        invalid:
          "This link is invalid or expired. Request a new link in the app.",
        network: "Unable to connect. Check your connection and try again.",
        limited: "Too many requests. Wait a little and try again.",
      };
  const mode = document.body.dataset.action;
  document.querySelector("h1").textContent = text[mode];
  const brand = arabic ? "دواك" : "Dawak";
  document.querySelector(".brand").textContent = brand;
  document.title = text[mode] + " — " + brand;
  document.getElementById("instructions").textContent = text.instructions;
  const form = document.getElementById("action-form"),
    status = document.getElementById("status"),
    button = document.getElementById("submit");
  button.textContent = text.submit;
  const password = document.getElementById("password"),
    confirmation = document.getElementById("confirmation");
  if (mode === "reset") {
    document.getElementById("password-fields").hidden = false;
    password.required = confirmation.required = true;
    document.getElementById("password-label").textContent = text.password;
    document.getElementById("confirmation-label").textContent =
      text.confirmation;
  }
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    form.hidden = true;
    status.textContent = text.missing;
    return;
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (mode === "reset" && password.value !== confirmation.value) {
      status.textContent = text.mismatch;
      return;
    }
    button.disabled = true;
    status.textContent = "";
    try {
      const endpoint = {
        verify: "verify-email",
        reset: "reset-password",
        change: "confirm-email-change",
      }[mode];
      const body =
        mode === "reset" ? { token, newPassword: password.value } : { token };
      const response = await fetch("/auth/" + endpoint, {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        password.value = confirmation.value = "";
        form.hidden = true;
        status.textContent = text.success;
      } else {
        status.textContent =
          response.status === 429 ? text.limited : text.invalid;
        button.disabled = false;
      }
    } catch {
      status.textContent = text.network;
      button.disabled = false;
    }
  });
})();
