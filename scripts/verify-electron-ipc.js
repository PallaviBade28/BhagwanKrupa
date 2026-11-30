/**
 * Electron smoke test — same DB + dbFn wiring as electron/main.js
 * Run: npx electron scripts/verify-electron-ipc.js
 */
const path = require("path");
const { app } = require("electron");
const Database = require("better-sqlite3");
const createDbFn = require("../src/lib/db");

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath("userData"), "dairy.db");
  console.log("[DB] Opening database at:", dbPath);
  const sqliteDb = new Database(dbPath);
  console.log("[DB] Database opened successfully");

  const dbFn = createDbFn(sqliteDb);

  console.log("[IPC] dashboard:get");
  const dash = dbFn.getDashboardData();
  console.log("[IPC] dashboard:get — ok, transactions:", (dash.recentTransactions || []).length);

  console.log("[IPC] settings:getDeletionPin");
  const row = dbFn.getOwnerSetting("deletion_pin");
  const pin = row?.value || dbFn.getDeletionPin() || "2805";
  console.log("[PIN] getDeletionPin:", pin);
  console.log("[IPC] settings:getDeletionPin — value:", String(pin));

  console.log("[IPC] person:search", "1");
  const hits = dbFn.searchPersons("1");
  console.log("[IPC] person:search — results:", hits?.length ?? 0);

  sqliteDb.close();
  console.log("[VERIFY] Electron IPC smoke test PASSED");
  app.quit();
});

app.on("window-all-closed", () => app.quit());
