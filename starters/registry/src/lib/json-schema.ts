interface Scalars {
  string: string;
  number: number;
  boolean: boolean;
  null: null;
}
type Scalar = keyof Scalars;

export type JsonSchema = { readonly description?: string } & (
  | { readonly type: Scalar | readonly Scalar[] }
  | { readonly enum: readonly string[] }
  | { readonly type: "array"; readonly items: JsonSchema }
  | {
      readonly type: "object";
      readonly properties: Readonly<Record<string, JsonSchema>>;
      readonly required: readonly string[];
    }
);

type Flat<T> = { [K in keyof T]: T[K] };

export type FromSchema<S> = S extends { readonly enum: readonly (infer E)[] }
  ? E
  : S extends { readonly type: "array"; readonly items: infer I }
    ? FromSchema<I>[]
    : S extends { readonly type: "object"; readonly properties: infer P; readonly required: readonly (infer R)[] }
      ? Flat<
          { -readonly [K in keyof P as K extends R ? K : never]: FromSchema<P[K]> } & {
            -readonly [K in keyof P as K extends R ? never : K]?: FromSchema<P[K]> | null;
          }
        >
      : S extends { readonly type: readonly (infer T)[] }
        ? Scalars[T & Scalar]
        : S extends { readonly type: infer T }
          ? Scalars[T & Scalar]
          : never;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isScalar(type: Scalar, value: unknown): boolean {
  if (type === "null") return value === null;
  if (type === "number") return Number.isFinite(value);
  return typeof value === type;
}

export function findProblem(schema: JsonSchema, value: unknown, at = "data"): string | null {
  if ("enum" in schema)
    return schema.enum.some((option) => option === value) ? null : `${at} should be one of ${schema.enum.join(", ")}`;

  if ("items" in schema) {
    if (!Array.isArray(value)) return `${at} should be a list`;
    for (const [index, item] of value.entries()) {
      const problem = findProblem(schema.items, item, `${at}[${index}]`);
      if (problem) return problem;
    }
    return null;
  }

  if ("properties" in schema) {
    if (!isRecord(value)) return `${at} should be an object`;
    for (const [key, property] of Object.entries(schema.properties)) {
      const child = `${at}.${key}`;
      const required = schema.required.includes(key);
      if (value[key] === undefined || (value[key] === null && !required)) {
        if (required) return `${child} is missing`;
        continue;
      }
      const problem = findProblem(property, value[key], child);
      if (problem) return problem;
    }
    return null;
  }

  const types = Array.isArray(schema.type) ? (schema.type as readonly Scalar[]) : [schema.type as Scalar];
  return types.some((type) => isScalar(type, value)) ? null : `${at} should be a ${types.join(" or ")}`;
}
