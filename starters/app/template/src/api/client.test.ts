import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, createClient } from "./client";

type FetchMock = ReturnType<typeof vi.fn>;

let fetchMock: FetchMock;

function respond(body: string | null, init: ResponseInit = {}): Response {
  return new Response(body, init);
}

function jsonResponse(value: unknown, contentType = "application/json"): Response {
  return respond(JSON.stringify(value), { status: 200, headers: { "Content-Type": contentType } });
}

function lastCall(): { url: string; init: RequestInit; headers: Headers } {
  const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  const requestInit = (init ?? {}) as RequestInit;
  return { url: String(url), init: requestInit, headers: new Headers(requestInit.headers) };
}

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("URL joining", () => {
  const cases: Array<[string, string]> = [
    ["http://api.test", "items"],
    ["http://api.test", "/items"],
    ["http://api.test/", "items"],
    ["http://api.test/", "/items"],
  ];

  it.each(cases)("joins base %s and path %s with exactly one slash", async (baseUrl, path) => {
    const client = createClient({ baseUrl });
    await client.get(path);
    expect(lastCall().url).toBe("http://api.test/items");
  });

  it("joins a base with a path segment", async () => {
    const client = createClient({ baseUrl: "http://api.test/v1/" });
    await client.get("/items/3");
    expect(lastCall().url).toBe("http://api.test/v1/items/3");
  });

  it.each(["http://other.test/x", "https://other.test/x?y=1"])(
    "uses an absolute path %s as-is",
    async (path) => {
      const client = createClient({ baseUrl: "http://api.test" });
      await client.get(path);
      expect(lastCall().url).toBe(path);
    },
  );
});

describe("methods", () => {
  it("sends GET for get", async () => {
    await createClient({ baseUrl: "http://api.test" }).get("/a");
    expect(lastCall().init.method).toBe("GET");
  });

  it("sends POST for post", async () => {
    await createClient({ baseUrl: "http://api.test" }).post("/a", { x: 1 });
    expect(lastCall().init.method).toBe("POST");
  });

  it("sends PUT for put", async () => {
    await createClient({ baseUrl: "http://api.test" }).put("/a", { x: 1 });
    expect(lastCall().init.method).toBe("PUT");
  });

  it("sends PATCH for patch", async () => {
    await createClient({ baseUrl: "http://api.test" }).patch("/a", { x: 1 });
    expect(lastCall().init.method).toBe("PATCH");
  });

  it("sends DELETE for del", async () => {
    await createClient({ baseUrl: "http://api.test" }).del("/a");
    expect(lastCall().init.method).toBe("DELETE");
  });

  it("passes the abort signal through on every helper", async () => {
    const client = createClient({ baseUrl: "http://api.test" });
    const controller = new AbortController();
    const { signal } = controller;

    await client.get("/a", { signal });
    expect(lastCall().init.signal).toBe(signal);
    await client.del("/a", { signal });
    expect(lastCall().init.signal).toBe(signal);
    await client.post("/a", {}, { signal });
    expect(lastCall().init.signal).toBe(signal);
    await client.put("/a", {}, { signal });
    expect(lastCall().init.signal).toBe(signal);
    await client.patch("/a", {}, { signal });
    expect(lastCall().init.signal).toBe(signal);
  });
});

describe("request body", () => {
  it("sends an object body as JSON with a JSON content type", async () => {
    await createClient({ baseUrl: "http://api.test" }).post("/a", { name: "x", n: 2 });
    const { init, headers } = lastCall();
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ name: "x", n: 2 }));
  });

  it.each(["put", "patch"] as const)("sends %s bodies as JSON", async (method) => {
    await createClient({ baseUrl: "http://api.test" })[method]("/a", { k: "v" });
    const { init, headers } = lastCall();
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(init.body).toBe('{"k":"v"}');
  });

  it("sends FormData as the same object with no Content-Type", async () => {
    const form = new FormData();
    form.append("file", "contents");
    await createClient({ baseUrl: "http://api.test" }).post("/upload", form);
    const { init, headers } = lastCall();
    expect(init.body).toBe(form);
    expect(headers.has("Content-Type")).toBe(false);
  });

  it("sends no Content-Type on a GET", async () => {
    await createClient({ baseUrl: "http://api.test" }).get("/a");
    expect(lastCall().headers.has("Content-Type")).toBe(false);
  });
});

describe("headers", () => {
  it("sends X-API-Key when getKey returns a non-empty string", async () => {
    await createClient({ baseUrl: "http://api.test", getKey: () => "secret" }).get("/a");
    expect(lastCall().headers.get("X-API-Key")).toBe("secret");
  });

  it.each([["empty string", ""], ["null", null], ["undefined", undefined]])(
    "sends no X-API-Key when getKey returns %s",
    async (_label, value) => {
      await createClient({
        baseUrl: "http://api.test",
        getKey: () => value as string,
      }).get("/a");
      expect(lastCall().headers.has("X-API-Key")).toBe(false);
    },
  );

  it("sends no X-API-Key when getKey is not given", async () => {
    await createClient({ baseUrl: "http://api.test" }).get("/a");
    expect(lastCall().headers.has("X-API-Key")).toBe(false);
  });

  it("reads the key on every call", async () => {
    let key = "one";
    const client = createClient({ baseUrl: "http://api.test", getKey: () => key });
    await client.get("/a");
    expect(lastCall().headers.get("X-API-Key")).toBe("one");
    key = "two";
    await client.get("/a");
    expect(lastCall().headers.get("X-API-Key")).toBe("two");
  });

  it("sends the client headers", async () => {
    await createClient({ baseUrl: "http://api.test", headers: { "X-App": "demo" } }).get("/a");
    expect(lastCall().headers.get("X-App")).toBe("demo");
  });

  it("lets per-call headers override client headers on a clash", async () => {
    const client = createClient({
      baseUrl: "http://api.test",
      headers: { "X-App": "client", "X-Keep": "kept" },
    });
    await client.get("/a", { headers: { "X-App": "call", "X-Extra": "extra" } });
    const { headers } = lastCall();
    expect(headers.get("X-App")).toBe("call");
    expect(headers.get("X-Keep")).toBe("kept");
    expect(headers.get("X-Extra")).toBe("extra");
  });
});

describe("API key scope", () => {
  const base = "https://api.example.com/v1";

  async function keyHeaderFor(path: string, baseUrl = base): Promise<string | null> {
    await createClient({ baseUrl, getKey: () => "secret" }).get(path);
    return lastCall().headers.get("X-API-Key");
  }

  it("sends the key on a relative path", async () => {
    expect(await keyHeaderFor("/items")).toBe("secret");
    expect(lastCall().url).toBe("https://api.example.com/v1/items");
  });

  it("sends the key on an absolute URL under the base", async () => {
    expect(await keyHeaderFor("https://api.example.com/v1/items?x=1")).toBe("secret");
  });

  it("sends the key on an absolute URL equal to the base", async () => {
    expect(await keyHeaderFor("https://api.example.com/v1")).toBe("secret");
  });

  it("sends no key to an absolute URL on another origin", async () => {
    expect(await keyHeaderFor("https://other.example.org/v1/items")).toBeNull();
    expect(lastCall().url).toBe("https://other.example.org/v1/items");
  });

  it("sends no key to the same origin outside the base path prefix", async () => {
    expect(await keyHeaderFor("https://api.example.com/admin")).toBeNull();
  });

  it("sends no key to a path that only shares the base prefix as text", async () => {
    expect(await keyHeaderFor("https://api.example.com/v10/items")).toBeNull();
  });

  it("sends no key to a lookalike origin", async () => {
    expect(await keyHeaderFor("https://api.example.com.evil.test/v1/x")).toBeNull();
  });

  it("sends no key to a URL that climbs out of the base path with dot segments", async () => {
    expect(await keyHeaderFor("https://api.example.com/v1/../admin")).toBeNull();
  });

  it("sends no key to a relative path that climbs out of the base path", async () => {
    expect(await keyHeaderFor("../admin")).toBeNull();
  });

  it("sends the key when dot segments stay inside the base path", async () => {
    expect(await keyHeaderFor("https://api.example.com/v1/a/../b")).toBe("secret");
  });

  it("sends no key to the same host over another scheme or port", async () => {
    expect(await keyHeaderFor("http://api.example.com/v1/x")).toBeNull();
    expect(await keyHeaderFor("https://api.example.com:8443/v1/x")).toBeNull();
  });

  it("sends no key to another origin on every method", async () => {
    const client = createClient({ baseUrl: base, getKey: () => "secret" });
    const url = "https://evil.test/v1/x";
    await client.post(url, {});
    expect(lastCall().headers.has("X-API-Key")).toBe(false);
    await client.put(url, {});
    expect(lastCall().headers.has("X-API-Key")).toBe(false);
    await client.patch(url, {});
    expect(lastCall().headers.has("X-API-Key")).toBe(false);
    await client.del(url);
    expect(lastCall().headers.has("X-API-Key")).toBe(false);
  });

  it("keeps the client headers on another origin", async () => {
    await createClient({
      baseUrl: base,
      getKey: () => "secret",
      headers: { "X-App": "demo" },
    }).get("https://other.example.org/x");
    expect(lastCall().headers.get("X-App")).toBe("demo");
  });

  it("lets a per-call X-API-Key header through on another origin", async () => {
    await createClient({ baseUrl: base, getKey: () => "secret" }).get("https://other.example.org/x", {
      headers: { "X-API-Key": "explicit" },
    });
    expect(lastCall().headers.get("X-API-Key")).toBe("explicit");
  });
});

describe("responses", () => {
  it("throws ApiError with status and body text on a non-ok response", async () => {
    fetchMock.mockResolvedValueOnce(respond("nope, bad input", { status: 422 }));
    const err = await createClient({ baseUrl: "http://api.test" })
      .get("/a")
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    const apiError = err as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.body).toBe("nope, bad input");
    expect(apiError.message).toBe("nope, bad input");
  });

  it("falls back to 'HTTP 503' as the message when the body is empty", async () => {
    fetchMock.mockResolvedValueOnce(respond("", { status: 503 }));
    const err = (await createClient({ baseUrl: "http://api.test" })
      .get("/a")
      .catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(503);
    expect(err.body).toBe("");
    expect(err.message).toBe("HTTP 503");
  });

  it("throws on a non-ok response for every method", async () => {
    const client = createClient({ baseUrl: "http://api.test" });
    for (const call of [
      () => client.get("/a"),
      () => client.post("/a", {}),
      () => client.put("/a", {}),
      () => client.patch("/a", {}),
      () => client.del("/a"),
    ]) {
      fetchMock.mockResolvedValueOnce(respond("fail", { status: 500 }));
      await expect(call()).rejects.toBeInstanceOf(ApiError);
    }
  });

  it("resolves null on 204", async () => {
    fetchMock.mockResolvedValueOnce(respond(null, { status: 204 }));
    await expect(createClient({ baseUrl: "http://api.test" }).del("/a")).resolves.toBeNull();
  });

  it("resolves the parsed value of an application/json response", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 7, tags: ["a"] }));
    await expect(createClient({ baseUrl: "http://api.test" }).get("/a")).resolves.toEqual({
      id: 7,
      tags: ["a"],
    });
  });

  it("treats application/json with a charset as JSON", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 8 }, "application/json; charset=utf-8"));
    await expect(createClient({ baseUrl: "http://api.test" }).get("/a")).resolves.toEqual({
      id: 8,
    });
  });

  it("runs the parsed JSON through parse when given", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ n: 2 }));
    const parse = vi.fn((raw: unknown) => (raw as { n: number }).n * 10);
    const value = await createClient({ baseUrl: "http://api.test" }).get("/a", { parse });
    expect(parse).toHaveBeenCalledWith({ n: 2 });
    expect(value).toBe(20);
  });

  it("resolves the text of a text/plain response", async () => {
    fetchMock.mockResolvedValueOnce(
      respond("hello there", { status: 200, headers: { "Content-Type": "text/plain" } }),
    );
    await expect(createClient({ baseUrl: "http://api.test" }).get("/a")).resolves.toBe(
      "hello there",
    );
  });
});
