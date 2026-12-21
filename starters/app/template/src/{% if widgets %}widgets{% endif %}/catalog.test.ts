import { describe, expect, it, vi } from "vitest";

import { createCatalog, defineWidget } from "./catalog";

const isNumber = (data: unknown): data is number => typeof data === "number";
const isString = (data: unknown): data is string => typeof data === "string";

function numberWidget(render: (n: number) => string = (n) => `number:${n}`) {
  return defineWidget({ type: "number", accepts: isNumber, render });
}

function stringWidget(render: (s: string) => string = (s) => `string:${s}`) {
  return defineWidget({ type: "string", accepts: isString, render });
}

describe("defineWidget", () => {
  it("keeps the type it was given", () => {
    expect(numberWidget().type).toBe("number");
  });
});

describe("createCatalog", () => {
  it("lists the types in definition order", () => {
    const flag = defineWidget({
      type: "flag",
      accepts: (_data: unknown): _data is true => true,
      render: () => "f",
    });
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
    type Data = { a: number };
    const accepts = vi.fn((_data: unknown) => true);
    const render = vi.fn((_data: Data) => "out");
    const catalog = createCatalog([
      defineWidget({ type: "t", accepts: (data: unknown): data is Data => accepts(data), render }),
    ]);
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
    const render = vi.fn((_n: number) => "x");
    const catalog = createCatalog([numberWidget(render)]);
    expect(catalog.resolve("missing", 1)).toBeNull();
    expect(render).not.toHaveBeenCalled();
  });

  it("returns null when accepts is false, without calling render", () => {
    const render = vi.fn((_n: number) => "x");
    const catalog = createCatalog([numberWidget(render)]);
    expect(catalog.resolve("number", "not a number")).toBeNull();
    expect(render).not.toHaveBeenCalled();
  });
});
