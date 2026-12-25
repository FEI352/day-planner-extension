import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ICON_SIZES = [16, 32, 48, 128];

const root = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.join(root, "public", "icons");

/** Rasterize public/icons/icon.svg into the MV3 icon set. */
export async function generateIcons() {
  const { default: sharp } = await import("sharp");
  const svg = await readFile(path.join(iconsDir, "icon.svg"));
  await mkdir(iconsDir, { recursive: true });
  for (const size of ICON_SIZES) {
    const output = path.join(iconsDir, `icon-${size}.png`);
    await sharp(svg, { density: 512 })
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toFile(output);
    console.log(`[icons] ${path.relative(root, output)} (${size}x${size})`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateIcons().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
