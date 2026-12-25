import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, "dist");

async function readVersion() {
  const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
  return typeof packageJson.version === "string" ? packageJson.version : "0.0.0";
}

async function collect(dir, prefix = "", files = {}) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      await collect(full, relative, files);
      continue;
    }
    const info = await stat(full);
    files[relative] = [new Uint8Array(await readFile(full)), { mtime: info.mtime }];
  }
  return files;
}

async function main() {
  const version = await readVersion();
  const target = path.join(root, `day-planner-extension-v${version}.zip`);
  const info = await stat(dist).catch(() => null);
  if (!info || !info.isDirectory()) {
    console.error("[package] dist/ is missing, run `npm run build` first.");
    process.exit(1);
  }
  const files = await collect(dist);
  const names = Object.keys(files).sort();
  if (!names.includes("manifest.json")) {
    console.error("[package] dist/manifest.json is missing.");
    process.exit(1);
  }
  const archive = zipSync(files, { level: 9 });
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, archive);
  const manifest = JSON.parse(await readFile(path.join(dist, "manifest.json"), "utf8"));
  console.log(`[package] ${path.basename(target)}`);
  console.log(`[package] version ${version} · ${names.length} files · ${(archive.byteLength / 1024).toFixed(1)} KB`);
  console.log(`[package] manifest version ${manifest.version} · ${manifest.name}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
