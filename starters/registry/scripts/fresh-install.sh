#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/../../.." && pwd)
work=${1:?usage: fresh-install.sh <empty work dir>}
port=${PORT:-8765}
mkdir -p "$work"
work=$(cd "$work" && pwd)

(cd "$root" && pnpm dlx shadcn@4 build ./registry.json -o "$work/r")

if [ -z "${REGISTRY_REF:-}" ]; then
node - "$work/r" "$port" <<'NODE'
const fs = require("fs");
const path = require("path");
const [dir, port] = process.argv.slice(2);
for (const name of fs.readdirSync(dir)) {
  if (name === "registry.json") continue;
  const file = path.join(dir, name);
  const item = JSON.parse(fs.readFileSync(file, "utf8"));
  item.registryDependencies = (item.registryDependencies ?? []).map((d) =>
    d.replace(/^tharpep\/atlas\/(.+)$/, (_, n) => `http://127.0.0.1:${port}/${n}.json`)
  );
  fs.writeFileSync(file, JSON.stringify(item, null, 2));
}
NODE

node -e '
const http = require("http");
const fs = require("fs");
const path = require("path");
const [dir, port] = process.argv.slice(1);
http.createServer((req, res) => {
  const file = path.join(dir, path.basename(req.url));
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": "application/json" }).end(fs.readFileSync(file));
}).listen(Number(port), "127.0.0.1");
' "$work/r" "$port" &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
fi

cd "$work"
pnpm create vite@latest app --template react-ts --no-interactive
cd app
pnpm install
pnpm add tailwindcss @tailwindcss/vite

cat > vite.config.ts <<'CONFIG'
import path from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
});
CONFIG
printf '@import "tailwindcss";\n' > src/index.css
set_paths() {
  node -e '
const fs = require("fs");
for (const file of ["tsconfig.json", "tsconfig.app.json"]) {
  const json = JSON.parse(fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));
  const { baseUrl, ...rest } = json.compilerOptions ?? {};
  json.compilerOptions = { ...rest, paths: { "@/*": ["./src/*"] } };
  fs.writeFileSync(file, JSON.stringify(json, null, 2));
}
'
}
set_paths

pnpm dlx shadcn@4 init --template vite --base base --defaults --yes

# TypeScript 7 removed baseUrl, and shadcn init still writes it.
set_paths

if [ -z "${REGISTRY_REF:-}" ]; then
  urls=$(cd "$work/r" && for f in *.json; do [ "$f" = registry.json ] || echo "http://127.0.0.1:$port/$f"; done)
else
  urls=$(for item in ${REGISTRY_ITEMS:?set REGISTRY_ITEMS with REGISTRY_REF}; do echo "tharpep/atlas/$item#$REGISTRY_REF"; done)
fi
pnpm dlx shadcn@4 add $urls --yes --overwrite

node - "$work/r" "${REGISTRY_REF:-}" <<'NODE'
const fs = require("fs");
const path = require("path");
const [dir, ref] = process.argv.slice(2);
const missing = [];
const modules = [];
const named = (process.env.REGISTRY_ITEMS ?? "").split(/\s+/).filter(Boolean).map((n) => `${n}.json`);
for (const name of ref ? named : fs.readdirSync(dir)) {
  if (name === "registry.json") continue;
  const item = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
  for (const file of item.files ?? []) {
    const base = path.basename(file.path);
    const rel = file.target
      ? file.target.replace("@components/", "src/components/")
      : { "registry:ui": `src/components/ui/${base}`, "registry:hook": `src/hooks/${base}`, "registry:lib": `src/lib/${base}` }[file.type];
    if (!fs.existsSync(rel)) missing.push(`${item.name}: ${rel}`);
    else if (!ref) modules.push(rel.replace(/^src\//, "@/").replace(/\.tsx?$/, ""));
  }
}
if (ref) {
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) modules.push(p.replace(/\\/g, "/").replace(/^src\//, "@/").replace(/\.tsx?$/, ""));
    });
  for (const d of ["src/components", "src/hooks", "src/lib"]) if (fs.existsSync(d)) walk(d);
}
if (missing.length) {
  console.error("items that did not install:\n" + missing.join("\n"));
  process.exit(1);
}
const imports = modules.map((m, i) => `import * as m${i} from "${m}";`).join("\n");
fs.writeFileSync(
  "src/App.tsx",
  `${imports}\n\nexport const modules = [${modules.map((_, i) => `m${i}`).join(", ")}];\n\nexport default function App() {\n  return <p className="phone:text-ink desk:text-ink-2 text-meta">{modules.length} modules</p>;\n}\n`
);
console.log(`${modules.length} files installed`);
NODE

pnpm exec tsc --noEmit -p tsconfig.app.json
pnpm exec vite build
grep -q "pointer:coarse" dist/assets/*.css
