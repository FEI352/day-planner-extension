import { access, cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";
import { generateIcons, ICON_SIZES } from "./icons.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, "dist");

const REQUIRED = [
  "manifest.json",
  "background.js",
  "content.js",
  "sidepanel.html",
  "options.html",
  "assets/sidepanel.js",
  "assets/options.js",
  "styles/dsw-theme.css",
  "styles/options.css",
  "icons/icon.svg",
  ...ICON_SIZES.map((size) => `icons/icon-${size}.png`),
];

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function ensureIcons() {
  const missing = [];
  for (const size of ICON_SIZES) {
    const file = path.join(root, "public", "icons", `icon-${size}.png`);
    if (!(await exists(file))) missing.push(size);
  }
  if (missing.length === 0) return;
  console.log(`[build] rasterizing icons: ${missing.join(", ")}`);
  await generateIcons();
}

async function bundle() {
  const shared = {
    bundle: true,
    minify: true,
    sourcemap: false,
    legalComments: "none",
    target: ["chrome116"],
    jsx: "automatic",
    logLevel: "warning",
    alias: {
      "@deepseek-ai/dsh-client-ui-primitives/client": path.join(root, "src/dsh-port/ui-primitives-shim.tsx"),
    },
    define: { "process.env.NODE_ENV": '"production"' },
  };

  await esbuild({
    ...shared,
    entryPoints: [path.join(root, "src/background/index.ts")],
    outfile: path.join(dist, "background.js"),
    format: "esm",
  });

  await esbuild({
    ...shared,
    entryPoints: [path.join(root, "src/content/index.ts")],
    outfile: path.join(dist, "content.js"),
    format: "iife",
  });

  await esbuild({
    ...shared,
    entryPoints: [path.join(root, "src/sidepanel/main.tsx")],
    outfile: path.join(dist, "assets/sidepanel.js"),
    format: "iife",
  });

  await esbuild({
    ...shared,
    entryPoints: [path.join(root, "src/options/main.tsx")],
    outfile: path.join(dist, "assets/options.js"),
    format: "iife",
  });
}

async function copyStatic() {
  await mkdir(path.join(dist, "styles"), { recursive: true });
  await cp(path.join(root, "public"), dist, { recursive: true });
  for (const page of ["sidepanel.html", "options.html"]) {
    await cp(path.join(root, page), path.join(dist, page));
  }
  await cp(path.join(root, "src/dsh-port/dsw-theme.css"), path.join(dist, "styles/dsw-theme.css"));
  await cp(path.join(root, "src/options/styles.css"), path.join(dist, "styles/options.css"));
}

async function summarize() {
  const rows = [];
  const walk = async (dir, prefix = "") => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full, `${prefix}${entry.name}/`);
      } else {
        const info = await stat(full);
        rows.push([`${prefix}${entry.name}`, info.size]);
      }
    }
  };
  await walk(dist);
  rows.sort((a, b) => b[1] - a[1]);
  let total = 0;
  for (const [name, size] of rows) {
    total += size;
    console.log(`  ${String(Math.round(size / 1024)).padStart(5)} KB  ${name}`);
  }
  console.log(`  ${String(Math.round(total / 1024)).padStart(5)} KB  total`);
}

async function main() {
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await ensureIcons();

  console.log("[build] bundling background, content script, side panel, options page");
  await bundle();
  await copyStatic();

  const missing = [];
  for (const relative of REQUIRED) {
    if (!(await exists(path.join(dist, relative)))) missing.push(relative);
  }
  if (missing.length > 0) {
    console.error(`[build] missing outputs: ${missing.join(", ")}`);
    process.exit(1);
  }
  console.log("[build] dist ready:");
  await summarize();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
