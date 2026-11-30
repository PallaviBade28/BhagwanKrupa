const fs = require("fs");
const path = require("path");
const rcedit = require("rcedit");

const root = path.join(__dirname, "..");
const iconPath = path.join(root, "public", "icon.ico");

function findPackagedExe() {
  const outputs = ["release", "release_new"].map((dir) =>
    path.join(root, dir, "win-unpacked")
  );
  for (const outDir of outputs) {
    if (!fs.existsSync(outDir)) continue;
    const matches = fs
      .readdirSync(outDir)
      .filter((name) => name.endsWith(".exe") && !name.toLowerCase().includes("uninstall"));
    if (matches.length) {
      return path.join(outDir, matches[0]);
    }
  }
  return null;
}

async function main() {
  if (process.platform !== "win32") {
    console.log("[Icon] Skipped (Windows only)");
    return;
  }
  if (!fs.existsSync(iconPath)) {
    console.error("[Icon] Missing public/icon.ico — run: npm run build:icon");
    process.exit(1);
  }

  const exePath = findPackagedExe();
  if (!exePath) {
    console.warn("[Icon] No packaged exe found in release/ or release_new/");
    return;
  }

  console.log("[Icon] Embedding into:", exePath);
  await rcedit(exePath, {
    icon: iconPath,
    "product-name": "BhagwanKrupa Dairy",
    "file-description": "BhagwanKrupa Dairy Management"
  });
  console.log("[Icon] Embedded successfully");
}

main().catch((err) => {
  console.error("[Icon] embed failed:", err.message);
  process.exit(1);
});
