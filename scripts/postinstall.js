/**
 * Skip Windows-only native rebuilds on Vercel/Render/Linux CI.
 * Cloud hosts use prebuilt better-sqlite3 binaries from npm install.
 */
const isCloud = !!(process.env.VERCEL || process.env.RENDER || process.env.CI);
const isWin = process.platform === "win32";

if (!isCloud && isWin) {
  const { execSync } = require("child_process");
  try {
    execSync("npm rebuild better-sqlite3", { stdio: "inherit" });
  } catch {
    console.warn("[postinstall] better-sqlite3 rebuild skipped");
  }
}
