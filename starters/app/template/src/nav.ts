export const NAV = [
  { path: "/", label: "Home" },
  { path: "/kit", label: "Kit" },
] as const;

export type NavPath = (typeof NAV)[number]["path"];
