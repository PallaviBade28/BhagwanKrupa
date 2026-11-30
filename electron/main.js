const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const { app, BrowserWindow, ipcMain, globalShortcut, dialog } = require("electron");
const Database = require("better-sqlite3");
const createDbFn = require("../src/lib/db");
const { scheduleBackup, createBackup } = require("./backup");
const { registerOwnerPanelIpc } = require("./ownerPanelIpc");
const { generateReceiptHtml } = require("../src/lib/receipt");
const https = require("https");

let nodemailer = null;
try {
  // eslint-disable-next-line global-require
  nodemailer = require("nodemailer");
} catch (e) {
  console.warn("nodemailer not installed. Email OTP disabled.");
}

let mainWindow;
let dbPath;
let sqliteDb;
let dbFn;
let nextProcess = null;
const ownerSession = { verified: false };

const CURRENT_VERSION = 2;

function getDbVersion() {
  try {
    const row = sqliteDb.prepare(
      "SELECT value FROM db_meta WHERE key = ?"
    ).get("schema_version");
    return row ? parseInt(row.value, 10) : 0;
  } catch (e) {
    return 0;
  }
}

function setDbVersion(version) {
  try {
    sqliteDb.prepare(`
      INSERT OR REPLACE INTO db_meta (key, value)
      VALUES ('schema_version', ?)
    `).run(String(version));
  } catch (e) {
    /* ignore */
  }
}

function runMigrations() {
  try {
    sqliteDb.prepare(`
      CREATE TABLE IF NOT EXISTS db_meta (
        key TEXT PRIMARY KEY,
        value TEXT
      )
    `).run();
  } catch (e) {
    /* ignore */
  }

  const ver = getDbVersion();
  console.log(`[Migration] Current: v${ver}, Target: v${CURRENT_VERSION}`);

  if (ver >= CURRENT_VERSION) {
    console.log("[Migration] Already up to date");
    return;
  }

  if (ver < 1) {
    console.log("[Migration] v1...");
    setDbVersion(1);
    console.log("[Migration] v1 done ✓");
  }

  if (ver < 2) {
    console.log("[Migration] v2...");

    try {
      sqliteDb.prepare(`
        CREATE TABLE IF NOT EXISTS kayam_baki (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          person_custom_id INTEGER NOT NULL,
          amount REAL NOT NULL,
          reason TEXT,
          set_date TEXT NOT NULL,
          is_active INTEGER DEFAULT 1,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `).run();
    } catch (e) {
      /* ignore */
    }

    try {
      sqliteDb.prepare(`
        CREATE TABLE IF NOT EXISTS db_meta (
          key TEXT PRIMARY KEY,
          value TEXT
        )
      `).run();
    } catch (e) {
      /* ignore */
    }

    try {
      sqliteDb.prepare(`
        CREATE TABLE IF NOT EXISTS archived_persons (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          original_custom_id INTEGER,
          name TEXT,
          mobile TEXT,
          address TEXT,
          joined_date TEXT,
          deactivated_date TEXT,
          archive_reason TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
      `).run();
    } catch (e) {
      /* ignore */
    }

    const cols = [
      ["milk_entries", "archive_id", "INTEGER DEFAULT NULL"],
      ["khad_entries", "archive_id", "INTEGER DEFAULT NULL"],
      ["udhaar_entries", "archive_id", "INTEGER DEFAULT NULL"],
      ["settlements", "archive_id", "INTEGER DEFAULT NULL"],
      ["person_ledger", "archive_id", "INTEGER DEFAULT NULL"]
    ];
    cols.forEach(([t, c, type]) => {
      try {
        sqliteDb.prepare(`ALTER TABLE ${t} ADD COLUMN ${c} ${type}`).run();
        console.log(`[Migration v2] Added ${t}.${c}`);
      } catch (e) {
        /* column may already exist */
      }
    });

    try {
      sqliteDb.prepare(`
        INSERT OR REPLACE INTO db_meta (key, value)
        VALUES ('update_notification',
        'v2.0 नवीन features:\n✅ कायमबाकी\n✅ ID reuse fix\n✅ Performance सुधारणा\n\nतुमचा सर्व जुना डेटा सुरक्षित आहे!')
      `).run();
    } catch (e) {
      /* ignore */
    }

    setDbVersion(2);
    console.log("[Migration] v2 done ✓");
  }

  console.log(`[Migration] Complete. DB at v${CURRENT_VERSION}`);
}

function getAppRoot() {
  return path.join(__dirname, "..");
}

function waitForUrl(url, maxAttempts = 60) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const tryOnce = () => {
      attempts += 1;
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (attempts >= maxAttempts) {
          reject(new Error(`Server not ready: ${url}`));
          return;
        }
        setTimeout(tryOnce, 500);
      });
      req.setTimeout(2000, () => {
        req.destroy();
      });
    };
    tryOnce();
  });
}

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function startWithPath(serverJs, resolve, reject) {
  const standaloneDir = path.dirname(serverJs);

  console.log("[Server] Starting with:", serverJs);

  const staticSrc = path.join(standaloneDir, "..", "static");
  const staticDest = path.join(standaloneDir, ".next", "static");
  const publicSrc = app.isPackaged
    ? path.join(process.resourcesPath, "app", "public")
    : path.join(__dirname, "..", "public");
  const publicDest = path.join(standaloneDir, "public");

  if (fs.existsSync(staticSrc) && !fs.existsSync(staticDest)) {
    try {
      fs.mkdirSync(path.dirname(staticDest), { recursive: true });
      copyDirSync(staticSrc, staticDest);
      console.log("[Server] Copied static files");
    } catch (e) {
      console.warn("[Server] Could not copy static:", e.message);
    }
  }

  if (fs.existsSync(publicSrc) && !fs.existsSync(publicDest)) {
    try {
      copyDirSync(publicSrc, publicDest);
      console.log("[Server] Copied public files");
    } catch (e) {
      console.warn("[Server] Could not copy public:", e.message);
    }
  }

  const env = {
    ...process.env,
    PORT: "3000",
    NODE_ENV: "production",
    HOSTNAME: "127.0.0.1",
    ELECTRON_RUN_AS_NODE: "1"
  };

  nextProcess = spawn(process.execPath, [serverJs], {
    env,
    cwd: standaloneDir,
    stdio: ["ignore", "pipe", "pipe"]
  });

  let started = false;

  const markReady = () => {
    if (started) return;
    started = true;
    console.log("[Server] Next.js is ready!");
    resolve();
  };

  nextProcess.stdout.on("data", (data) => {
    const out = data.toString();
    console.log("[Next.js stdout]", out);
    if (
      out.includes("Ready") ||
      out.includes("ready") ||
      out.includes("started") ||
      out.includes("3000") ||
      out.includes("listening")
    ) {
      markReady();
    }
  });

  nextProcess.stderr.on("data", (data) => {
    const err = data.toString();
    console.error("[Next.js stderr]", err);
    if (err.includes("Ready") || err.includes("3000")) {
      markReady();
    }
  });

  nextProcess.on("error", (err) => {
    console.error("[Server] Process error:", err);
    if (!started) reject(err);
  });

  nextProcess.on("close", (code) => {
    console.log("[Server] Process closed with code:", code);
    if (!started && code !== 0) {
      reject(new Error(`Next.js closed: ${code}`));
    }
  });

  waitForUrl("http://127.0.0.1:3000")
    .then(markReady)
    .catch((err) => {
      if (!started) console.warn("[Server] waitForUrl:", err.message);
    });

  setTimeout(() => {
    if (!started) {
      console.log("[Server] Timeout — assuming ready");
      markReady();
    }
  }, 15000);
}

function startProductionServer() {
  return new Promise((resolve, reject) => {
    const standaloneDir = app.isPackaged
      ? path.join(process.resourcesPath, "app", ".next", "standalone")
      : path.join(__dirname, "..", ".next", "standalone");

    const serverJs = path.join(standaloneDir, "server.js");

    console.log("[Server] isPackaged:", app.isPackaged);
    console.log("[Server] standaloneDir:", standaloneDir);
    console.log("[Server] serverJs:", serverJs);
    console.log("[Server] serverJs exists:", fs.existsSync(serverJs));

    if (!fs.existsSync(serverJs)) {
      const altPaths = [
        path.join(process.resourcesPath, ".next", "standalone", "server.js"),
        path.join(process.resourcesPath, "app.asar.unpacked", ".next", "standalone", "server.js"),
        path.join(__dirname, "..", ".next", "standalone", "server.js"),
        path.join(process.cwd(), ".next", "standalone", "server.js")
      ];

      console.log("[Server] Trying alternative paths...");
      let found = null;
      for (const p of altPaths) {
        console.log("[Server] Checking:", p, "→", fs.existsSync(p));
        if (fs.existsSync(p)) {
          found = p;
          break;
        }
      }

      if (!found) {
        console.error("[Server] server.js NOT FOUND anywhere!");
        reject(new Error("server.js not found"));
        return;
      }

      console.log("[Server] Found at:", found);
      startWithPath(found, resolve, reject);
      return;
    }

    startWithPath(serverJs, resolve, reject);
  });
}

async function tryStartServer(attempt = 1) {
  if (!app.isPackaged) {
    return;
  }

  console.log(`[Server] Attempt ${attempt}/3`);
  try {
    await startProductionServer();
    console.log("[Server] Started successfully");
  } catch (e) {
    console.error(`[Server] Attempt ${attempt} failed:`, e);
    if (nextProcess && !nextProcess.killed) {
      nextProcess.kill();
      nextProcess = null;
    }
    if (attempt < 3) {
      console.log("[Server] Retrying in 3 seconds...");
      await new Promise((r) => setTimeout(r, 3000));
      return tryStartServer(attempt + 1);
    }

    dialog
      .showMessageBox({
        type: "error",
        title: "सर्व्हर Error",
        message: "Next.js server सुरू झाला नाही",
        detail:
          "कृपया हे करा:\n\n" +
          "1. App बंद करा\n" +
          "2. काही सेकंद थांबा\n" +
          "3. परत उघडा\n\n" +
          "अजूनही error येत असेल तर:\n" +
          "developer ला contact करा",
        buttons: ["ठीक आहे", "App बंद करा"]
      })
      .then((result) => {
        if (result.response === 1) app.quit();
      });
  }
}

function generateOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function sendSMS(apiKey, mobile, otp) {
  return new Promise((resolve) => {
    const message = `भगवानकृपा डेअरी: तुमचा OTP आहे ${otp}. हा 10 मिनिटांत कालबाह्य होईल. कोणाला सांगू नका.`;
    const postData = JSON.stringify({
      route: "q",
      message,
      language: "unicode",
      flash: 0,
      numbers: mobile
    });

    const options = {
      hostname: "www.fast2sms.com",
      path: "/dev/bulkV2",
      method: "POST",
      headers: {
        authorization: apiKey,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ ok: parsed.return === true, raw: parsed });
        } catch (e) {
          resolve({ ok: false, error: e.message });
        }
      });
    });

    req.on("error", (e) => resolve({ ok: false, error: e.message }));
    req.write(postData);
    req.end();
  });
}

async function sendEmail(gmailAddress, appPassword, toEmail, otp) {
  if (!nodemailer) {
    return {
      ok: false,
      error: "nodemailer install नाही. npm install nodemailer चालवा."
    };
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: gmailAddress, pass: appPassword }
  });

  const mailOptions = {
    from: gmailAddress,
    to: toEmail,
    subject: "भगवानकृपा डेअरी - मालक पॅनल OTP",
    html: `
      <div style="font-family:sans-serif;max-width:400px;margin:0 auto;
        padding:24px;border:1px solid #e0e0e0;border-radius:8px;">
        <h2 style="color:#1B5E20;text-align:center;">
          🌾 भगवानकृपा डेअरी
        </h2>
        <p style="color:#333;text-align:center;font-size:15px;">
          मालक पॅनल साठी OTP
        </p>
        <div style="background:#E8F5E9;border-radius:8px;
          padding:20px;text-align:center;margin:20px 0;">
          <span style="font-size:36px;font-weight:bold;
            color:#1B5E20;letter-spacing:8px;">
            ${otp}
          </span>
        </div>
        <p style="color:#666;font-size:13px;text-align:center;">
          हा OTP 10 मिनिटांत कालबाह्य होईल.<br/>
          कोणाला सांगू नका.
        </p>
      </div>
    `
  };

  try {
    await transporter.sendMail(mailOptions);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function registerIpc() {
  registerOwnerPanelIpc(ipcMain, dbFn, ownerSession);

  // PERSONS
  ipcMain.handle("person:list", () => {
    console.log("[IPC] person:list");
    return dbFn.getPersons();
  });
  ipcMain.handle("persons:all", () => {
    console.log("[IPC] persons:all");
    return dbFn.getAllPersons();
  });
  ipcMain.handle("person:search", (e, query) => {
    console.log("[IPC] person:search", query);
    return dbFn.searchPersons(query);
  });
  ipcMain.handle("persons:search", (e, query) => {
    console.log("[IPC] persons:search", query);
    return dbFn.searchPersons(query);
  });
  ipcMain.handle("person:getById", (e, id) => {
    console.log("[IPC] person:getById", id);
    return dbFn.getPersonById(id);
  });
  ipcMain.handle("person:add", (e, data) => {
    console.log("[IPC] person:add", data);
    return dbFn.addPerson(data);
  });
  ipcMain.handle("person:update", (e, data) => {
    console.log("[IPC] person:update", data);
    return dbFn.updatePerson(data);
  });
  ipcMain.handle("person:deactivate", (e, customId) => {
    console.log("[IPC] person:deactivate", customId);
    return dbFn.deactivatePerson(Number(customId));
  });
  ipcMain.handle("person:archivedHistory", (e, customId) => {
    console.log("[IPC] person:archivedHistory", customId);
    return dbFn.getArchivedPersonHistory(Number(customId));
  });

  // MILK
  ipcMain.handle("milk:add", (e, data) => {
    console.log("[IPC] milk:add", data);
    return dbFn.addMilkEntry(data);
  });
  ipcMain.handle("milk:today", (e, date) => {
    console.log("[IPC] milk:today", date);
    return dbFn.getTodayMilkEntries(date || dbFn.today());
  });
  ipcMain.handle("milk:byPerson", (e, id) => {
    console.log("[IPC] milk:byPerson", id);
    return dbFn.getMilkByPerson(id);
  });
  ipcMain.handle("milk:delete", (e, id) => {
    console.log("[IPC] milk:delete", id);
    return dbFn.deleteMilkEntry(id);
  });
  ipcMain.handle("milk:update", (e, data) => {
    console.log("[IPC] milk:update", data);
    return dbFn.updateMilkEntry(data);
  });

  // KHAD
  ipcMain.handle("khad:add", (e, data) => {
    console.log("[IPC] khad:add", data);
    return dbFn.addKhadEntry(data);
  });
  ipcMain.handle("khad:today", (e, date) => {
    console.log("[IPC] khad:today", date);
    return dbFn.getTodayKhadEntries(date || dbFn.today());
  });
  ipcMain.handle("khad:byPerson", (e, id) => {
    console.log("[IPC] khad:byPerson", id);
    return dbFn.getKhadByPerson(id);
  });
  ipcMain.handle("khad:delete", (e, id) => {
    console.log("[IPC] khad:delete", id);
    return dbFn.deleteKhadEntry(id);
  });
  ipcMain.handle("khad:update", (e, data) => {
    console.log("[IPC] khad:update", data);
    return dbFn.updateKhadEntry(data);
  });
  ipcMain.handle("khad:categories", () => {
    console.log("[IPC] khad:categories");
    return dbFn.getKhadCategories();
  });
  ipcMain.handle("khad:category:list", () => {
    console.log("[IPC] khad:category:list");
    return dbFn.getKhadCategories();
  });
  ipcMain.handle("khad:category:listAll", () => {
    console.log("[IPC] khad:category:listAll");
    return dbFn.getAllCategories();
  });
  ipcMain.handle("khad:category:add", (e, data) => {
    console.log("[IPC] khad:category:add", data);
    return dbFn.addKhadCategory(data);
  });
  ipcMain.handle("khad:category:update", (e, data) => {
    console.log("[IPC] khad:category:update", data);
    return dbFn.updateKhadCategory(data);
  });
  ipcMain.handle("khad:category:delete", (e, id) => {
    console.log("[IPC] khad:category:delete", id);
    return dbFn.deleteKhadCategory(id);
  });
  ipcMain.handle("khad:rate", (e, categoryId) => {
    console.log("[IPC] khad:rate", categoryId);
    return dbFn.getLatestRateForCategory(categoryId);
  });

  // UDHAAR
  ipcMain.handle("udhaar:add", (e, data) => {
    console.log("[IPC] udhaar:add", data);
    return dbFn.addUdhaarEntry(data);
  });
  ipcMain.handle("udhaar:list", () => {
    console.log("[IPC] udhaar:list");
    return dbFn.getAllUdhaarEntries();
  });
  ipcMain.handle("udhaar:byPerson", (e, id) => {
    console.log("[IPC] udhaar:byPerson", id);
    return dbFn.getUdhaarByPerson(id);
  });
  ipcMain.handle("udhaar:delete", (e, id) => {
    console.log("[IPC] udhaar:delete", id);
    return dbFn.deleteUdhaarEntry(id);
  });
  ipcMain.handle("udhaar:update", (e, data) => {
    console.log("[IPC] udhaar:update", data);
    return dbFn.updateUdhaarEntry(data);
  });

  // SETTLEMENT
  ipcMain.handle("settlement:calculate", (e, data) => {
    console.log("[IPC] settlement:calculate", data);
    return dbFn.calculateSettlement(data);
  });
  ipcMain.handle("settlement:preview", (e, data) => {
    console.log("[IPC] settlement:preview", data);
    if (data?.person_custom_id) return dbFn.calculateSettlement(data);
    return dbFn.settlementPreview(data.personId, data.fromDate, data.toDate);
  });
  ipcMain.handle("settlement:save", (e, data) => {
    console.log("[IPC] settlement:save", data);
    return dbFn.saveSettlement(data);
  });
  ipcMain.handle("settlement:byPerson", (e, id) => {
    console.log("[IPC] settlement:byPerson", id);
    return dbFn.getSettlementsByPerson(id);
  });

  // STOCK
  ipcMain.handle("stock:list", () => {
    console.log("[IPC] stock:list");
    return dbFn.getStockList();
  });
  ipcMain.handle("stock:get", () => {
    console.log("[IPC] stock:get");
    return dbFn.getStock();
  });
  ipcMain.handle("stock:add", (e, data) => {
    console.log("[IPC] stock:add", data);
    return dbFn.addStock(data);
  });
  ipcMain.handle("stock:alerts", () => {
    console.log("[IPC] stock:alerts");
    return dbFn.getStockAlerts();
  });
  ipcMain.handle("stock:delete", (e, id) => {
    console.log("[IPC] stock:delete", id);
    return dbFn.deleteStockEntry(id);
  });
  ipcMain.handle("stock:update", (e, data) => {
    console.log("[IPC] stock:update", data);
    return dbFn.updateStockEntry(data);
  });

  // LEDGER
  ipcMain.handle("ledger:getByPerson", (e, id) => {
    console.log("[IPC] ledger:getByPerson", id);
    return dbFn.getLedgerByPerson(id);
  });
  ipcMain.handle("person:ledger", (e, payload) => {
    console.log("[IPC] person:ledger", payload);
    if (payload && typeof payload === "object") {
      return dbFn.getPersonLedger(payload.personId, payload.fromDate, payload.toDate);
    }
    return dbFn.getLedgerByPerson(payload);
  });
  ipcMain.handle("ledger:getBalance", (e, id) => {
    console.log("[IPC] ledger:getBalance", id);
    return dbFn.getPersonBalance(id);
  });
  ipcMain.handle("ledger:getAllBalances", () => {
    console.log("[IPC] ledger:getAllBalances");
    return dbFn.getAllPersonBalances();
  });
  ipcMain.handle("ledger:deleteEntry", (e, id) => {
    console.log("[IPC] ledger:deleteEntry called:", id);

    try {
      let result;

      if (typeof dbFn.deleteLedgerEntry === "function") {
        result = dbFn.deleteLedgerEntry(Number(id));
      } else if (sqliteDb) {
        const r = sqliteDb
          .prepare("DELETE FROM person_ledger WHERE id = ?")
          .run(Number(id));
        result = { ok: r.changes > 0, changes: r.changes };
      } else {
        result = { ok: false, error: "Database not available" };
      }

      console.log("[IPC] ledger:deleteEntry result:", result);
      return result;
    } catch (err) {
      console.error("[IPC] ledger:deleteEntry error:", err);
      return { ok: false, error: err.message };
    }
  });

  // DASHBOARD
  ipcMain.handle("dashboard:get", () => {
    console.log("[IPC] dashboard:get");
    return dbFn.getDashboardData();
  });
  ipcMain.handle("dashboard:data", () => {
    console.log("[IPC] dashboard:data");
    return dbFn.getDashboardData();
  });
  ipcMain.handle("today:tables", () => {
    console.log("[IPC] today:tables");
    return dbFn.getTodayTables();
  });

  // SETTINGS
  ipcMain.handle("settings:get", (e, key) => {
    console.log("[IPC] settings:get", key);
    return dbFn.getSetting(key);
  });
  ipcMain.handle("settings:set", (e, arg, value) => {
    if (arg && typeof arg === "object" && arg.key != null) {
      console.log("[IPC] settings:set", arg.key, arg.value);
      return dbFn.setSetting(arg.key, arg.value);
    }
    console.log("[IPC] settings:set", arg, value);
    return dbFn.setSetting(arg, value);
  });
  ipcMain.handle("settings:getPassword", () => {
    return dbFn.getOwnerSetting("page_password") || { value: "2805" };
  });
  ipcMain.handle("settings:setPassword", (e, pin) => {
    dbFn.setOwnerSetting("page_password", pin);
    return { ok: true, success: true };
  });
  ipcMain.handle("settings:getDeletionPin", () => {
    try {
      const pin =
        typeof dbFn.getDeletionPin === "function"
          ? dbFn.getDeletionPin()
          : dbFn.getOwnerSetting("deletion_pin")?.value || "2805";

      console.log("[IPC] getDeletionPin returning:", pin);
      return { value: String(pin).trim() };
    } catch (err) {
      console.error("[IPC] getDeletionPin error:", err);
      return { value: "2805" };
    }
  });
  ipcMain.handle("settings:setDeletionPin", (e, pin) => {
    console.log("[IPC] settings:setDeletionPin", pin);
    return dbFn.setDeletionPin(String(pin));
  });

  // AUTH
  ipcMain.handle("auth:getSetup", () => {
    console.log("[IPC] auth:getSetup");
    const auth = dbFn.getOwnerAuth();
    const until = dbFn.getSetting("owner_session_until");
    const sessionOk =
      ownerSession.verified || (until && new Date(until) > new Date());
    if (sessionOk) ownerSession.verified = true;
    return { ...(auth || {}), sessionVerified: sessionOk ? 1 : 0 };
  });
  ipcMain.handle("auth:saveSetup", (e, data) => {
    console.log("[IPC] auth:saveSetup");
    dbFn.updateOwnerAuth({ ...data, is_setup_complete: 1 });
    return { ok: true };
  });
  ipcMain.handle("auth:sendOTP", async (_, method) => {
    console.log("[IPC] auth:sendOTP", method);
    const auth = dbFn.getOwnerAuth();

    console.log("[OTP Debug] method:", method);
    console.log("[OTP Debug] auth record:", {
      has_mobile: !!auth?.mobile,
      mobile: auth?.mobile,
      has_api_key: !!auth?.fast2sms_api_key,
      api_key_length: auth?.fast2sms_api_key?.length,
      has_email: !!auth?.email,
      is_setup: auth?.is_setup_complete
    });

    if (!auth) {
      console.log("[OTP Debug] No auth record found");
      return { ok: false, error: "Setup नाही" };
    }

    const otp = generateOTP();
    console.log("[OTP Debug] Generated OTP:", otp);
    // TEMPORARY: log OTP so we can test manually
    // Remove this line in production!

    if (method === "sms") {
      if (!auth.fast2sms_api_key) {
        return { ok: false, error: "Fast2SMS API key नाही — Setup मध्ये टाका" };
      }
      if (!auth.mobile) {
        return { ok: false, error: "मोबाईल नंबर नाही — Setup मध्ये टाका" };
      }

      console.log("[OTP Debug] Sending SMS to:", auth.mobile);
      const result = await sendSMS(auth.fast2sms_api_key, auth.mobile, otp);
      console.log("[OTP Debug] SMS result:", result);

      if (result.ok) {
        dbFn.saveOTP(otp, auth.mobile);
        const m = String(auth.mobile).replace(/\D/g, "");
        const masked = m.slice(0, 2) + "*".repeat(Math.max(0, m.length - 5)) + m.slice(-3);
        return { ok: true, target: masked };
      }
      const smsErr =
        result.error ||
        (result.raw != null ? JSON.stringify(result.raw) : null) ||
        "अज्ञात";
      return {
        ok: false,
        error: `SMS अयशस्वी: ${smsErr}`
      };
    }

    if (method === "email") {
      if (!nodemailer) {
        return { ok: false, error: "Email उपलब्ध नाही. SMS वापरा." };
      }
      if (!auth.gmail_address || !auth.gmail_app_password) {
        return { ok: false, error: "Gmail setup नाही" };
      }
      if (!auth.email) {
        return { ok: false, error: "Email पत्ता नाही" };
      }

      console.log("[OTP Debug] Sending email to:", auth.email);
      const result = await sendEmail(
        auth.gmail_address,
        auth.gmail_app_password,
        auth.email,
        otp
      );
      console.log("[OTP Debug] Email result:", result);

      if (result.ok) {
        dbFn.saveOTP(otp, auth.email);
        const parts = auth.email.split("@");
        const masked = parts[0].slice(0, 3) + "***@" + parts[1];
        return { ok: true, target: masked };
      }
      const emailErr = result.error || "अज्ञात";
      return {
        ok: false,
        error: `Email अयशस्वी: ${emailErr}`
      };
    }

    return { ok: false, error: "Invalid method" };
  });

  ipcMain.handle("auth:devBypass", () => {
    // TEMPORARY: direct access without OTP for testing
    // Remove this handler before final deployment
    console.log("[DEV BYPASS] Owner panel accessed without OTP");
    ownerSession.verified = true;
    return { ok: true };
  });

  ipcMain.handle("auth:verifyOTP", (e, otp) => {
    console.log("[IPC] auth:verifyOTP", otp);
    const res = dbFn.verifyOTP(String(otp));
    if (res?.valid) ownerSession.verified = true;
    return res;
  });

  ipcMain.handle("auth:updateContact", (_, data) => {
    console.log("[IPC] auth:updateContact");
    dbFn.updateOwnerAuth(data);
    return { ok: true };
  });

  ipcMain.handle("owner:monthly", (_, month) => {
    console.log("[IPC] owner:monthly", month);
    return dbFn.ownerMonthlySummary(month);
  });

  ipcMain.handle("backup:now", async () => {
    console.log("[IPC] backup:now");
    try {
      const backupDir = String(dbFn.getSetting("backup_path") || "").trim();
      console.log("[Backup] backup_path setting:", backupDir);

      if (!backupDir) {
        return {
          ok: false,
          error: "बॅकअप फोल्डर सेट नाही. आधी फोल्डर निवडा."
        };
      }

      if (!fs.existsSync(backupDir)) {
        return {
          ok: false,
          error: `फोल्डर सापडला नाही: ${backupDir}`
        };
      }

      const possiblePaths = [
        dbPath,
        path.join(app.getPath("userData"), "dairy.db"),
        path.join(app.getPath("userData"), "database.db"),
        path.join(process.cwd(), "dairy.db"),
        path.join(__dirname, "..", "dairy.db"),
        path.join(__dirname, "dairy.db")
      ].filter(Boolean);

      let resolvedDbPath = null;
      for (const p of possiblePaths) {
        console.log("[Backup] Checking path:", p);
        if (fs.existsSync(p)) {
          resolvedDbPath = p;
          console.log("[Backup] Found DB at:", p);
          break;
        }
      }

      if (!resolvedDbPath) {
        console.error("[Backup] DB not found. Tried:", possiblePaths);
        return {
          ok: false,
          error: `Database सापडला नाही. Tried: ${possiblePaths.join(", ")}`
        };
      }

      try {
        dbFn.checkpointDb();
      } catch (checkpointErr) {
        console.warn("[Backup] Checkpoint warning:", checkpointErr);
      }

      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const timestamp =
        `${now.getFullYear()}-${pad(now.getMonth() + 1)}-` +
        `${pad(now.getDate())}_` +
        `${pad(now.getHours())}-${pad(now.getMinutes())}`;
      const backupFileName = `dairy_backup_${timestamp}.db`;
      const backupFilePath = path.join(backupDir, backupFileName);

      console.log("[Backup] Copying from:", resolvedDbPath);
      console.log("[Backup] Copying to:", backupFilePath);

      fs.copyFileSync(resolvedDbPath, backupFilePath);

      if (!fs.existsSync(backupFilePath)) {
        return {
          ok: false,
          error: "बॅकअप फाईल तयार झाली नाही"
        };
      }

      const stats = fs.statSync(backupFilePath);
      console.log("[Backup] Success! Size:", stats.size, "bytes");

      const timeStr = now.toISOString();
      dbFn.setSetting("last_backup_time", timeStr);
      dbFn.setSetting("last_backup_path", backupFilePath);
      dbFn.setSetting("last_backup_at", timeStr);

      try {
        const allFiles = fs
          .readdirSync(backupDir)
          .filter((f) => f.startsWith("dairy_backup_") && f.endsWith(".db"))
          .sort();

        if (allFiles.length > 30) {
          const toDelete = allFiles.slice(0, allFiles.length - 30);
          toDelete.forEach((f) => {
            try {
              fs.unlinkSync(path.join(backupDir, f));
              console.log("[Backup] Deleted old:", f);
            } catch (e) {
              console.warn("[Backup] Could not delete:", f);
            }
          });
        }
      } catch (cleanupErr) {
        console.warn("[Backup] Cleanup error:", cleanupErr);
      }

      return {
        ok: true,
        filename: backupFileName,
        path: backupFilePath,
        size_kb: Math.round(stats.size / 1024),
        time:
          `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/` +
          `${now.getFullYear()} ` +
          `${pad(now.getHours())}:${pad(now.getMinutes())}`
      };
    } catch (e) {
      console.error("[Backup] Unexpected error:", e);
      return {
        ok: false,
        error: `Error: ${e.message}`
      };
    }
  });

  ipcMain.handle("backup:selectFolder", async () => {
    try {
      const focusedWindow = BrowserWindow.getFocusedWindow() || mainWindow;

      const result = await dialog.showOpenDialog(focusedWindow, {
        title: "बॅकअप फोल्डर निवडा",
        properties: ["openDirectory", "createDirectory"],
        buttonLabel: "हा फोल्डर निवडा"
      });

      console.log("[Backup] Folder picker result:", result);

      if (!result.canceled && result.filePaths.length > 0) {
        const selectedPath = result.filePaths[0];
        dbFn.setSetting("backup_path", selectedPath);
        console.log("[Backup] Folder saved:", selectedPath);
        return { ok: true, path: selectedPath };
      }

      return { ok: false, canceled: true };
    } catch (e) {
      console.error("[Backup] Folder picker error:", e);
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("backup:chooseFolder", async () => {
    const focusedWindow = BrowserWindow.getFocusedWindow() || mainWindow;
    const result = await dialog.showOpenDialog(focusedWindow, {
      title: "बॅकअप फोल्डर निवडा",
      properties: ["openDirectory", "createDirectory"],
      buttonLabel: "हा फोल्डर निवडा"
    });
    if (!result.canceled && result.filePaths?.[0]) {
      const selectedPath = result.filePaths[0];
      dbFn.setSetting("backup_path", selectedPath);
      return { ok: true, path: selectedPath };
    }
    return { ok: false, canceled: true };
  });

  ipcMain.handle("backup:list", () => {
    const { listBackups } = require("../src/lib/backupUtil");
    const backupDir = dbFn.getSetting("backup_path");
    return listBackups(backupDir);
  });

  ipcMain.handle("backup:getInfo", () => {
    return {
      backup_dir: dbFn.getOwnerSetting("backup_path")?.value || dbFn.getSetting("backup_path") || null,
      last_backup_time:
        dbFn.getOwnerSetting("last_backup_time")?.value ||
        dbFn.getSetting("last_backup_time") ||
        null,
      last_backup_path: dbFn.getSetting("last_backup_path") || null
    };
  });

  // CHARTS
  ipcMain.handle("chart:milkHeatmap", () => dbFn.chartMilkHeatmap());
  ipcMain.handle("chart:khadHeatmap", () => dbFn.chartKhadHeatmap());
  ipcMain.handle("chart:moneyHeatmap", () => dbFn.chartMoneyHeatmap());
  ipcMain.handle("chart:udhaarHeatmap", () => dbFn.chartUdhaarHeatmap());
  ipcMain.handle("chart:revenueHeatmap", () => dbFn.chartRevenueHeatmap());
  ipcMain.handle("analytics:get", () => {
    console.log("[IPC] analytics:get");
    return dbFn.getBusinessAnalytics();
  });

  // RECEIPT
  ipcMain.handle("receipt:html", (e, data) => {
    console.log("[IPC] receipt:html");
    return generateReceiptHtml(data);
  });

  // EXCEL IMPORT
  ipcMain.handle("excel:import", async (e, filePath) => {
    console.log("[IPC] excel:import", filePath);
    return dbFn.importExcel(filePath);
  });

  // ML PREDICTIONS
  ipcMain.handle("ml:daily", () => dbFn.getDailyPrediction());
  ipcMain.handle("ml:weekly", () => dbFn.getWeeklyPrediction());
  ipcMain.handle("ml:monthly", () => dbFn.getMonthlyPattern());
  ipcMain.handle("ml:person", (e, id) => dbFn.getPersonTrend(id));
  ipcMain.handle("ml:accuracy", () => dbFn.getModelAccuracy());

  ipcMain.handle("kayambaki:get", (e, personId) => {
    console.log("[IPC] kayambaki:get", personId);
    try {
      return dbFn.getKayamBaki(Number(personId));
    } catch (err) {
      console.error("[IPC] kayambaki:get error:", err);
      return null;
    }
  });

  ipcMain.handle("kayambaki:set", (e, data) => {
    console.log("[IPC] kayambaki:set", data);
    try {
      return dbFn.setKayamBaki(
        data.person_custom_id,
        data.amount,
        data.reason
      );
    } catch (err) {
      console.error("[IPC] kayambaki:set error:", err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("kayambaki:all", () => {
    console.log("[IPC] kayambaki:all");
    try {
      return dbFn.getAllKayamBaki();
    } catch (err) {
      return [];
    }
  });
}

function getIconPath() {
  const iconName = process.platform === "win32" ? "icon.ico" : "icon.png";
  if (app.isPackaged) {
    const packaged = path.join(process.resourcesPath, "app", "public", iconName);
    if (fs.existsSync(packaged)) return packaged;
    return path.join(process.resourcesPath, "app", "public", "icon.png");
  }
  const local = path.join(__dirname, "..", "public", iconName);
  if (fs.existsSync(local)) return local;
  return path.join(__dirname, "..", "public", "icon.png");
}

function createWindow() {
  const iconPath = getIconPath();
  console.log("[Icon] Path:", iconPath);
  console.log("[Icon] Exists:", fs.existsSync(iconPath));

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 600,
    backgroundColor: "#fafafa",
    show: false,
    icon: iconPath,
    title: "भगवानकृपा - दूध व पशुखाद्य व्यवस्थापन",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });
  mainWindow.loadURL("http://127.0.0.1:3000");
  mainWindow.webContents.on("did-finish-load", async () => {
    const backupPath = dbFn.getSetting("backup_path");
    if (!backupPath) dialog.showMessageBox(mainWindow, { type: "warning", message: "कृपया मालक पॅनल मधून बॅकअप फोल्डर सेट करा." });
  });
}

app.whenReady().then(async () => {
  if (process.platform === "win32") {
    app.setAppUserModelId("com.bhagwankrupa.dairy");
  }
  dbPath = path.join(app.getPath("userData"), "dairy.db");
  console.log("[DB] Opening database at:", dbPath);
  sqliteDb = new Database(dbPath);
  console.log("[DB] Database opened successfully");
  try {
    runMigrations();
    console.log("[Migration] Success");
  } catch (e) {
    console.error("[Migration] Error:", e.message);
  }
  dbFn = createDbFn(sqliteDb);
  registerIpc();
  await tryStartServer();
  createWindow();

  setTimeout(async () => {
    try {
      const note = sqliteDb.prepare(`
        SELECT value FROM db_meta
        WHERE key = 'update_notification'
      `).get();

      if (note?.value && mainWindow) {
        await dialog.showMessageBox(mainWindow, {
          type: "info",
          title: "🎉 भगवानकृपा डेअरी v2.0",
          message: "App अपडेट झाला!",
          detail: note.value,
          buttons: ["✅ ठीक आहे"]
        });
        sqliteDb.prepare(`
          DELETE FROM db_meta
          WHERE key = 'update_notification'
        `).run();
      }
    } catch (e) {
      console.log("[Update notify] Error:", e.message);
    }
  }, 4000);
  scheduleBackup({
    dbPath,
    getBackupDir: () =>
      dbFn.getSetting("backup_path") ||
      path.join(app.getPath("documents"), "BhagwanKrupaBackups"),
    checkpoint: () => dbFn.checkpointDb(),
    onSuccess: (at) => dbFn.setSetting("last_backup_at", at)
  });
  globalShortcut.register("CommandOrControl+M", () => mainWindow.webContents.send("nav-shortcut", "/milk-entry"));
  globalShortcut.register("CommandOrControl+K", () => mainWindow.webContents.send("nav-shortcut", "/khad-entry"));
  globalShortcut.register("CommandOrControl+H", () => mainWindow.webContents.send("nav-shortcut", "/settlement"));
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", (e) => {
  if (nextProcess && !nextProcess.killed) {
    nextProcess.kill();
  }
  const lastBackupAt = dbFn?.getSetting("last_backup_at");
  const today = dbFn?.today() || new Date().toISOString().slice(0, 10);
  if (!String(lastBackupAt).startsWith(today)) {
    const result = dialog.showMessageBoxSync(mainWindow, {
      type: "warning",
      buttons: ["तरीही बंद करा", "थांबा"],
      defaultId: 1,
      message: "आजचा बॅकअप घेतलेला नाही. तरीही बंद करायचे का?"
    });
    if (result === 1) e.preventDefault();
  }
});
