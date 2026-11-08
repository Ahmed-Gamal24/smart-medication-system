import { test } from "node:test";
import assert from "node:assert/strict";
import { AdminApi } from "../../src/main/resources/static/admin/api.js";

const session = (accessToken = "access", expiresIn = 900) => ({
  role: "admin",
  emailVerified: true,
  accessToken,
  refreshToken: "refresh-" + accessToken,
  expiresIn,
});
const response = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

test("the browser transport is invoked without an AdminApi receiver", async () => {
  const api = new AdminApi(
    () => {},
    function () {
      assert.equal(this, undefined);
      return Promise.resolve(response(session()));
    },
  );
  await api.login("owner@example.com", "fictional-password");
});

test("concurrent requests share one refresh rotation and use the replacement access token", async () => {
  const rotation = deferred(),
    entered = deferred();
  let refreshes = 0;
  const seen = [];
  const api = new AdminApi(
    () => {},
    async (path, options) => {
      assert.equal(options.credentials, "omit");
      assert.equal(options.redirect, "error");
      if (path === "/auth/admin-login") return response(session("old", 0));
      if (path === "/auth/refresh") {
        refreshes++;
        entered.resolve();
        await rotation.promise;
        return response(session("new"));
      }
      seen.push(options.headers.Authorization);
      return response({ ok: true });
    },
  );
  await api.login("owner@example.com", "fictional-password");
  const first = api.request("/api/admin/platform/overview"),
    second = api.request("/api/admin/platform/accounts");
  await entered.promise;
  assert.equal(refreshes, 1);
  rotation.resolve();
  await Promise.all([first, second]);
  assert.deepEqual(seen, ["Bearer new", "Bearer new"]);
});

test("an uncertain refresh is discarded and is never retried with the consumed credential", async () => {
  let refreshes = 0,
    expired = 0;
  const api = new AdminApi(
    () => {
      expired++;
    },
    async (path) => {
      if (path === "/auth/admin-login") return response(session("old", 0));
      if (path === "/auth/refresh") {
        refreshes++;
        throw new TypeError("Connection lost after commit");
      }
      throw new Error("Unexpected authenticated request");
    },
  );
  await api.login("owner@example.com", "fictional-password");
  await assert.rejects(api.request("/api/admin/platform/overview"));
  await assert.rejects(api.request("/api/admin/platform/overview"), {
    status: 401,
  });
  assert.equal(refreshes, 1);
  assert.equal(expired, 1);
});

test("a stale login response cannot replace a newer session", async () => {
  const old = deferred();
  let logins = 0;
  const api = new AdminApi(
    () => {},
    async (path, options) => {
      if (path === "/auth/admin-login")
        return ++logins === 1 ? old.promise : response(session("new"));
      assert.equal(options.headers.Authorization, "Bearer new");
      return response({ ok: true });
    },
  );
  const first = api.login("first@example.com", "fictional-password");
  await api.login("second@example.com", "fictional-password");
  old.resolve(response(session("old")));
  await assert.rejects(first, { status: 401 });
  await api.request("/api/admin/platform/overview");
});

test("clearing the session rejects a late authenticated response and removes further access", async () => {
  const delayed = deferred(),
    entered = deferred();
  const api = new AdminApi(
    () => {},
    async (path) => {
      if (path === "/auth/admin-login") return response(session());
      entered.resolve();
      return delayed.promise;
    },
  );
  await api.login("owner@example.com", "fictional-password");
  const request = api.request("/api/admin/platform/accounts");
  await entered.promise;
  api.clear();
  delayed.resolve(response({ private: "must not render after logout" }));
  await assert.rejects(request, { status: 401 });
  await assert.rejects(api.request("/api/admin/platform/accounts"), {
    status: 401,
  });
});

test("non-administrator sessions and API path escape attempts are rejected", async () => {
  const api = new AdminApi(
    () => {},
    async () => response({ ...session(), role: "patient" }),
  );
  await assert.rejects(api.login("patient@example.com", "fictional-password"), {
    status: 403,
  });
  await assert.rejects(api.request("https://other.example/api/admin/overview"));
});
