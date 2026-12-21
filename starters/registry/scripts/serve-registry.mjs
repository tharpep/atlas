import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const [outArg, portArg] = process.argv.slice(2);
if (!outArg) {
  console.error("usage: serve-registry.mjs <empty out dir> [port]");
  process.exit(2);
}
const out = path.resolve(outArg);
const port = Number(portArg ?? 8765);

const build = spawnSync("pnpm", ["dlx", "shadcn@4", "build", "./registry.json", "-o", out], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (build.status !== 0) process.exit(build.status ?? 1);

for (const name of fs.readdirSync(out)) {
  if (name === "registry.json") continue;
  const file = path.join(out, name);
  const item = JSON.parse(fs.readFileSync(file, "utf8"));
  item.registryDependencies = (item.registryDependencies ?? []).map((dep) =>
    dep.replace(/^tharpep\/atlas\/(.+)$/, (_, ref) => `http://127.0.0.1:${port}/${ref}.json`)
  );
  fs.writeFileSync(file, JSON.stringify(item, null, 2));
}

http
  .createServer((req, res) => {
    const file = path.join(out, path.basename(req.url ?? ""));
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": "application/json" }).end(fs.readFileSync(file));
  })
  .listen(port, "127.0.0.1", () => console.log(`serving ${out} on http://127.0.0.1:${port}`));
