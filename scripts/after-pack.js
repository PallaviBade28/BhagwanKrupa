const fs = require("fs");
const path = require("path");
const rcedit = require("rcedit");

module.exports = async function afterPack(context) {
  if (process.platform !== "win32") return;

  const iconPath = path.join(context.packager.projectDir, "public", "icon.ico");
  if (!fs.existsSync(iconPath)) {
    console.warn("[afterPack] public/icon.ico missing — skipping icon embed");
    return;
  }

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  if (!fs.existsSync(exePath)) {
    console.warn("[afterPack] exe not found:", exePath);
    return;
  }

  console.log("[afterPack] Embedding icon into:", exePath);
  await rcedit(exePath, {
    icon: iconPath,
    "product-name": "BhagwanKrupa Dairy",
    "file-description": "BhagwanKrupa Dairy Management"
  });
  console.log("[afterPack] Icon embedded OK");
};
