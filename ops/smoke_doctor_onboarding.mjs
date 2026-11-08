// Creates only its own synthetic local account and erases it through mailbox proof.
// Node 24: node --experimental-strip-types ops/smoke_doctor_onboarding.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ApiClient, ApiError } from "../mobile/src/core/client.ts";

function loopback(value) {
  const url = new URL(value);
  if (
    url.protocol !== "http:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("This smoke check accepts loopback HTTP origins only.");
  return url.origin;
}
const origin = loopback(
  process.env.SMOKE_API_ORIGIN || "http://127.0.0.1:8080",
);
const mailbox = loopback(process.env.MAILPIT_ORIGIN || "http://127.0.0.1:8025");
const email = `doctor-onboarding-qa-${randomUUID()}@example.test`;
const memory = new Map();
const api = new ApiClient({
  baseURL: origin,
  storage: {
    get: async (key) => memory.get(key) ?? null,
    set: async (key, value) => {
      memory.set(key, value);
    },
    remove: async (key) => {
      memory.delete(key);
    },
  },
});
async function read(url) {
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok)
    throw new Error(`Local service returned HTTP ${response.status}.`);
  return response.json();
}
async function tokenFor(page) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const found = await read(
      mailbox + "/api/v1/search?query=" + encodeURIComponent("to:" + email),
    );
    for (const item of found.messages ?? []) {
      const mail = await read(
        mailbox + "/api/v1/message/" + encodeURIComponent(item.ID),
      );
      if (!mail.To?.some((recipient) => recipient.Address === email)) continue;
      const token = String(mail.Text || "").match(
        new RegExp(page + "\\.html#token=([A-Za-z0-9_-]+)"),
      )?.[1];
      if (token) return token;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(
    "Mail for the synthetic account did not arrive in local Mailpit.",
  );
}
const denied = (status) => (error) =>
  error instanceof ApiError && error.status === status;
const credentials = {
  licenseNumber: "SYNTHETIC-QA-" + randomUUID(),
  specialty: "Synthetic QA only",
};
let created = false;
try {
  await read(origin + "/readyz");
  const session = await api.authenticate("/auth/register", {
    fullName: "Synthetic doctor onboarding QA",
    email,
    password: "Local-QA-" + randomUUID(),
    role: "doctor",
    preferredLanguage: "en",
  });
  created = true;
  assert.equal(session.role, "doctor_pending");
  assert.equal(session.emailVerified, false);
  await assert.rejects(
    api.request("/api/doctor-applications", "POST", credentials),
    denied(403),
  );
  await api.publicRequest("/auth/verify-email", {
    token: await tokenFor("verify-email"),
  });
  assert.equal(
    (await api.request("/users/" + session.userId)).emailVerified,
    true,
  );
  const application = await api.request(
    "/api/doctor-applications",
    "POST",
    credentials,
  );
  assert.equal(application.status, "pending");
  assert.equal(
    (await api.request("/api/doctor-applications/me")).id,
    application.id,
  );
  await assert.rejects(
    api.request(
      "/api/admin/doctor-applications/" + application.id + "/review",
      "POST",
      {
        decision: "approved",
        reason: "Synthetic self-approval must fail",
        revision: application.revision,
      },
    ),
    denied(403),
  );
  await assert.rejects(
    api.request("/api/doctor-patient-relations", "POST", {
      patientId: randomUUID(),
    }),
    denied(403),
  );
  console.log(
    "PASS: direct pending registration, mailbox verification, submission without logout, and approval/clinical access guards.",
  );
} finally {
  if (created) {
    await api.publicRequest("/auth/request-account-deletion", { email });
    await api.publicRequest("/auth/confirm-account-deletion", {
      token: await tokenFor("delete-account"),
    });
    console.log(
      "PASS: only the synthetic smoke-test account was erased through mailbox proof.",
    );
  }
  await api.clear();
}
