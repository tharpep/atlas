import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

const packages = [
  "react",
  "react-dom",
  "@base-ui/react",
  "class-variance-authority",
  "clsx",
  "lucide-react",
  "recharts",
  "tailwind-merge",
];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "../src") },
    dedupe: packages,
  },
  server: { fs: { allow: [path.resolve(import.meta.dirname, "../../..")] } },
  test: { environment: "happy-dom" },
});
