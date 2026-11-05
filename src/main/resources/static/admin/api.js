// Tokens live only in this page's memory; no cookie/localStorage/sessionStorage auth.
export class ApiError extends Error {
  constructor(status) {
    super("HTTP " + status);
    this.status = status;
  }
}

export class AdminApi {
  #session = null;
  #generation = 0;
  #refreshing = null;
  constructor(onExpired = () => {}, transport = fetch) {
    this.onExpired = onExpired;
    // Calling a stored native Window.fetch as an object method has an illegal receiver.
    this.transport = (...args) => transport(...args);
  }
  async #fetch(path, method, body, accessToken) {
    const response = await this.transport(path, {
      method,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      referrerPolicy: "no-referrer",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new ApiError(response.status);
    return response.status === 204 ||
      response.headers.get("content-length") === "0"
      ? null
      : (await response.text()).trim() || null;
  }
  async #json(path, method, body, accessToken) {
    const value = await this.#fetch(path, method, body, accessToken);
    return value === null ? null : JSON.parse(value);
  }
  #remember(value) {
    if (
      value?.role !== "admin" ||
      !value.emailVerified ||
      !value.accessToken ||
      !value.refreshToken
    )
      throw new ApiError(403);
    this.#session = {
      ...value,
      expiresAt: Date.now() + value.expiresIn * 1000,
    };
  }
  async login(email, password) {
    const generation = ++this.#generation;
    this.#session = null;
    const value = await this.#json("/auth/admin-login", "POST", {
      email,
      password,
    });
    if (generation !== this.#generation) throw new ApiError(401);
    this.#remember(value);
  }
  clear() {
    this.#generation++;
    this.#session = null;
    this.#refreshing = null;
  }
  async #refresh() {
    if (this.#refreshing) return this.#refreshing;
    const generation = this.#generation,
      credential = this.#session?.refreshToken;
    if (!credential) throw new ApiError(401);
    const pending = (async () => {
      try {
        const value = await this.#json("/auth/refresh", "POST", {
          refreshToken: credential,
        });
        if (generation !== this.#generation) throw new ApiError(401);
        this.#remember(value);
      } catch (error) {
        // An uncertain rotation must never be retried with the same refresh token.
        if (generation === this.#generation) {
          this.clear();
          this.onExpired();
        }
        throw error;
      } finally {
        if (this.#refreshing === pending) this.#refreshing = null;
      }
    })();
    this.#refreshing = pending;
    return pending;
  }
  async request(path, { method = "GET", body } = {}) {
    if (!path.startsWith("/api/admin/") && path !== "/auth/logout")
      throw new Error("Invalid admin API path");
    if (!this.#session) throw new ApiError(401);
    if (Date.now() >= this.#session.expiresAt - 45000) await this.#refresh();
    const generation = this.#generation;
    try {
      const result = await this.#json(
        path,
        method,
        body,
        this.#session.accessToken,
      );
      if (generation !== this.#generation) throw new ApiError(401);
      return result;
    } catch (error) {
      if (generation === this.#generation && error.status === 401) {
        this.clear();
        this.onExpired();
      }
      throw error;
    }
  }
  async logout() {
    try {
      if (this.#session) await this.request("/auth/logout", { method: "POST" });
    } finally {
      this.clear();
    }
  }
}
