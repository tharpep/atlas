import { describe, expect, it, vi } from "vitest";

import { createCatalog, defineWidget } from "./catalog";

const isNumber = (data: unknown): boolean => typeof data === "number";
const isString = (data: unknown): boolean => typeof data === "string";

function numberWidget(render = (data: unknown) => `number:${String(data)}`) {
  return defineWidget({ type: "number", accepts: isNumber, render });
}

function stringWidget(render = (data: unknown) => `string:${String(data)}`) {
  return defineWidget({ type: "string", accepts: isString, render });
}

describe("defineWidget", () => {
  it("keeps the type it was given", () => {
    expect(numberWidget().type).toBe("number");
  });
});

describe("createCatalog", () => {
  it("lists the types in definition order", () => {
    const flag = defineWidget({ type: "flag", accepts: () => true, render: () => "f" });
    const catalog = createCatalog([stringWidget(), numberWidget(), flag]);
    expect([...catalog.types]).toEqual(["string", "number", "flag"]);
  });

  it("has no types for an empty catalog", () => {
    expect([...createCatalog([]).types]).toEqual([]);
  });

  it("throws on a duplicate type", () => {
    expect(() => createCatalog([numberWidget(), numberWidget()])).toThrow();
  });
});

describe("resolve", () => {
  it("returns render(data) when the type is known and accepts is true", () => {
    const catalog = createCatalog([numberWidget(), stringWidget()]);
    expect(catalog.resolve("number", 42)).toBe("number:42");
    expect(catalog.resolve("string", "hi")).toBe("string:hi");
  });

  it("passes the data to accepts and render", () => {
    const accepts = vi.fn(() => true);
    const render = vi.fn(() => "out");
    const catalog = createCatalog([defineWidget({ type: "t", accepts, render })]);
    const data = { a: 1 };
    expect(catalog.resolve("t", data)).toBe("out");
    expect(accepts).toHaveBeenCalledWith(data);
    expect(render).toHaveBeenCalledWith(data);
  });

  it("returns null for an unknown type", () => {
    const catalog = createCatalog([numberWidget()]);
    expect(catalog.resolve("missing", 1)).toBeNull();
  });

  it("returns null for an unknown type without calling any render", () => {
    const render = vi.fn(() => "x");
    const catalog = createCatalog([numberWidget(render)]);
    expect(catalog.resolve("missing", 1)).toBeNull();
    expect(render).not.toHaveBeenCalled();
  });

  it("returns null when accepts is false, without calling render", () => {
    const render = vi.fn(() => "x");
    const catalog = createCatalog([numberWidget(render)]);
    expect(catalog.resolve("number", "not a number")).toBeNull();
    expect(render).not.toHaveBeenCalled();
  });
});
