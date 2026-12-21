export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface RequestInitExtra<T = unknown> {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  parse?: (data: unknown) => T;
}

export interface ClientOptions {
  baseUrl: string;
  getKey?: () => string | null | undefined;
  headers?: Record<string, string>;
}

const ABSOLUTE = /^https?:\/\//;

function resolve(url: string): URL | null {
  try {
    return new URL(url, globalThis.location?.href);
  } catch {
    return null;
  }
}

function isUnder(baseUrl: string, url: string): boolean {
  const base = resolve(baseUrl);
  const target = resolve(url);
  if (!base || !target || base.origin !== target.origin) return false;
  const prefix = base.pathname.replace(/\/+$/, "");
  return target.pathname === prefix || target.pathname.startsWith(`${prefix}/`);
}

function joinUrl(baseUrl: string, path: string): string {
  if (ABSOLUTE.test(path)) return path;
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

export function createClient(opts: ClientOptions) {
  async function request<T>(
    method: string,
    path: string,
    body: unknown,
    init: RequestInitExtra<T> = {}
  ): Promise<T> {
    const url = joinUrl(opts.baseUrl, path);
    const headers: Record<string, string> = { ...opts.headers };
    const key = opts.getKey?.();
    if (key && isUnder(opts.baseUrl, url)) headers["X-API-Key"] = key;

    let payload: BodyInit | undefined;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    Object.assign(headers, init.headers);

    const res = await fetch(url, {
      method,
      headers,
      body: payload,
      signal: init.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new ApiError(text || `HTTP ${res.status}`, res.status, text);
    }
    if (res.status === 204) return null as T;
    const contentType = res.headers.get("Content-Type") ?? "";
    if (contentType.includes("application/json")) {
      const data: unknown = await res.json();
      return init.parse ? init.parse(data) : (data as T);
    }
    return (await res.text()) as T;
  }

  return {
    get: <T = unknown>(path: string, init?: RequestInitExtra<T>) => request<T>("GET", path, undefined, init),
    del: <T = unknown>(path: string, init?: RequestInitExtra<T>) => request<T>("DELETE", path, undefined, init),
    post: <T = unknown>(path: string, body?: unknown, init?: RequestInitExtra<T>) =>
      request<T>("POST", path, body, init),
    put: <T = unknown>(path: string, body?: unknown, init?: RequestInitExtra<T>) =>
      request<T>("PUT", path, body, init),
    patch: <T = unknown>(path: string, body?: unknown, init?: RequestInitExtra<T>) =>
      request<T>("PATCH", path, body, init),
  };
}

export type ApiClient = ReturnType<typeof createClient>;
