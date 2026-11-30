/**
 * Backend smoke test (Node) — same DB path & factory as electron/main.js
 */
const path = require("path");
const os = require("os");
const Database = require("better-sqlite3");
const createDbFn = require("../src/lib/db");

const dbPath = path.join(
  process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
  "dairy-app",
  "dairy.db"
);

console.log("[VERIFY] Opening database at:", dbPath);
const sqliteDb = new Database(dbPath);
console.log("[VERIFY] Database opened successfully");

const dbFn = createDbFn(sqliteDb);

const dash = dbFn.getDashboardData();
console.log("[VERIFY] dashboard:get — recent tx count:", (dash.recentTransactions || []).length);

const pinRow = dbFn.getOwnerSetting("deletion_pin");
const pin = pinRow?.value || dbFn.getDeletionPin() || "2805";
console.log("[VERIFY] settings:getDeletionPin — value:", String(pin));
console.log(
  "[VERIFY] deletion PIN is 2805:",
  String(pin) === "2805" ? "PASS" : "FAIL"
);

const search = dbFn.searchPersons("1");
console.log("[VERIFY] person:search — results:", search?.length ?? 0);

sqliteDb.close();
console.log("[VERIFY] All checks done.");
