import pngToIco from "png-to-ico";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const publicDir = path.join(root, "public");

const sources = [
  path.join(publicDir, "icon-256.png"),
  path.join(publicDir, "icon-64.png"),
  path.join(publicDir, "icon.png")
].filter((p) => fs.existsSync(p));

const input = sources.find((p) => p.includes("icon-256")) || sources[0];
if (!input) {
  console.error("No PNG found in public/. Add public/icon-256.png or icon.png");
  process.exit(1);
}

console.log("Converting:", input);
const buf = await pngToIco(input);
const out = path.join(publicDir, "icon.ico");
fs.writeFileSync(out, buf);
console.log("Real ICO created:", out);
console.log("Size:", buf.length, "bytes");
