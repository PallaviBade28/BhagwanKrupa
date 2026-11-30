const { generateReceiptHtml } = require("./receipt");
const { sendSMS, sendEmail } = require("./otpService");
const { runWithDb, uploadToBlob } = require("./serverDb");

function generateOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function isOwnerSessionValid(dbApi) {
  const until = dbApi.getSetting("owner_session_until");
  if (!until) return false;
  return new Date(until) > new Date();
}

function setOwnerSession(dbApi) {
  const until = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  dbApi.setSetting("owner_session_until", until);
}

function getOwnerPanelPassword(dbApi) {
  return dbApi.getOwnerSetting("owner_panel_password")?.value || "@Pallavi2805";
}

async function handleIpc(channel, args = []) {
  return runWithDb(async (dbApi) => {
    switch (channel) {
      case "dashboard:get":
        return dbApi.getDashboard();
      case "persons:search":
      case "person:search":
        return dbApi.searchPersons(args[0]);
      case "milk:add":
        return dbApi.addMilkEntry(args[0]);
      case "khad:add":
        return dbApi.addKhadEntry(args[0]);
      case "udhaar:add":
        return dbApi.addUdhaar(args[0]);
      case "udhaar:list":
        return dbApi.getAllUdhaarEntries();
      case "udhaar:update":
        return dbApi.updateUdhaarEntry(args[0]);
      case "udhaar:delete":
        return dbApi.deleteUdhaarEntry(args[0]);
      case "milk:today":
        return dbApi.getTodayMilkEntries(args[0] || dbApi.today());
      case "milk:delete":
        return dbApi.deleteMilkEntry(args[0]);
      case "milk:update":
        return dbApi.updateMilkEntry(args[0]);
      case "milk:byPerson":
        return dbApi.getMilkByPerson(Number(args[0]));
      case "khad:today":
        return dbApi.getTodayKhadEntries(args[0] || dbApi.today());
      case "khad:delete":
        return dbApi.deleteKhadEntry(args[0]);
      case "khad:update":
        return dbApi.updateKhadEntry(args[0]);
      case "today:tables":
        return dbApi.getTodayTables();
      case "khad:categories":
      case "khad:category:list":
        return dbApi.getCategories();
      case "khad:category:listAll":
        return dbApi.getAllCategories();
      case "khad:rate":
        return dbApi.getLatestRateForCategory(args[0]);
      case "khad:category:add":
        return dbApi.addCategory(args[0]);
      case "khad:category:update":
        return dbApi.updateCategory(args[0]);
      case "khad:category:delete":
        return dbApi.deleteCategory(args[0]);
      case "settlement:preview": {
        const p = args[0] || {};
        return dbApi.settlementPreview(p.personId, p.fromDate, p.toDate);
      }
      case "settlement:calculate":
        return dbApi.calculateSettlement(args[0]);
      case "settlement:save":
        return dbApi.saveSettlement(args[0]);
      case "person:ledger": {
        const p = args[0] || {};
        return dbApi.getPersonLedger(p.personId, p.fromDate, p.toDate);
      }
      case "stock:add":
        return dbApi.addStock(args[0]);
      case "stock:update":
        return dbApi.updateStockEntry(args[0]);
      case "stock:delete":
        return dbApi.deleteStockEntry(args[0]);
      case "stock:get":
        return dbApi.getStock();
      case "stock:list":
        return dbApi.getStockList();
      case "stock:alerts":
        return dbApi.getStockAlerts();
      case "persons:all":
        return dbApi.getPersonsAll();
      case "person:add":
        return dbApi.addPerson(args[0]);
      case "person:list":
        return dbApi.getPersons();
      case "person:update":
        return dbApi.updatePerson(args[0]);
      case "person:deactivate":
        return dbApi.deactivatePerson(args[0]);
      case "person:getById":
        return dbApi.getPersonById(args[0]) || null;
      case "settings:get":
        return dbApi.getSetting(args[0]);
      case "settings:set": {
        const p = args[0] || {};
        return dbApi.setSetting(p.key, p.value);
      }
      case "settings:getPassword":
        return dbApi.getOwnerSetting("page_password") || { value: "2805" };
      case "settings:setPassword":
        dbApi.setOwnerSetting("page_password", args[0]);
        return { success: true };
      case "ledger:getByPerson":
        return dbApi.getLedgerByPerson(args[0]);
      case "ledger:getBalance":
        return dbApi.getPersonBalance(args[0]);
      case "ledger:getAllBalances":
        return dbApi.getAllPersonBalances();
      case "ledger:deleteEntry":
        return dbApi.deleteLedgerEntry(args[0]);
      case "settings:getDeletionPin": {
        const pin =
          typeof dbApi.getDeletionPin === "function"
            ? dbApi.getDeletionPin()
            : dbApi.getOwnerSetting("deletion_pin")?.value || "2805";
        return { value: String(pin).trim() };
      }
      case "settings:setDeletionPin":
        return dbApi.setDeletionPin(String(args[0]));
      case "owner:monthly":
        return dbApi.ownerMonthlySummary(args[0]);
      case "receipt:html":
        return generateReceiptHtml(args[0]);
      case "chart:milkHeatmap":
        return dbApi.chartMilkHeatmap();
      case "chart:khadHeatmap":
        return dbApi.chartKhadHeatmap();
      case "chart:moneyHeatmap":
        return dbApi.chartMoneyHeatmap();
      case "chart:udhaarHeatmap":
        return dbApi.chartUdhaarHeatmap();
      case "chart:revenueHeatmap":
        return dbApi.chartRevenueHeatmap();
      case "analytics:get":
        return dbApi.getBusinessAnalytics();
      case "auth:getSetup": {
        const auth = dbApi.getOwnerAuth();
        return {
          ...(auth || {}),
          sessionVerified: isOwnerSessionValid(dbApi) ? 1 : 0
        };
      }
      case "auth:saveSetup":
        dbApi.updateOwnerAuth({ ...args[0], is_setup_complete: 1 });
        return { ok: true };
      case "auth:updateContact":
        dbApi.updateOwnerAuth(args[0]);
        return { ok: true };
      case "auth:verifyOTP": {
        const res = dbApi.verifyOTP(String(args[0]));
        if (res?.valid) setOwnerSession(dbApi);
        return res;
      }
      case "auth:devBypass":
        setOwnerSession(dbApi);
        return { ok: true };
      case "auth:sendOTP":
        return sendOtp(dbApi, args[0]);
      case "owner:verifyPanelPassword": {
        const entered = String(args[0] || "");
        if (entered === getOwnerPanelPassword(dbApi)) {
          setOwnerSession(dbApi);
          return { valid: true };
        }
        return { valid: false, reason: "चुकीचा पासवर्ड" };
      }
      case "owner:setPanelPassword": {
        const { current, next } = args[0] || {};
        if (String(current) !== getOwnerPanelPassword(dbApi)) {
          return { ok: false, message: "सध्याचा पासवर्ड चुकीचा आहे" };
        }
        if (!next || String(next).length < 4) {
          return { ok: false, message: "नवीन पासवर्ड किमान 4 अक्षरे असावा" };
        }
        dbApi.setOwnerSetting("owner_panel_password", String(next));
        return { ok: true };
      }
      case "backup:getInfo":
        return {
          backup_dir:
            dbApi.getOwnerSetting("backup_path")?.value ||
            dbApi.getSetting("backup_path") ||
            null,
          last_backup_time:
            dbApi.getOwnerSetting("last_backup_time")?.value ||
            dbApi.getSetting("last_backup_time") ||
            null,
          last_backup_path: dbApi.getSetting("last_backup_path") || null
        };
      case "backup:selectFolder":
        return {
          ok: false,
          error:
            "Electron मध्ये run करा — folder picker फक्त desktop app मध्ये काम करतो"
        };
      case "backup:now":
        return runBackup(dbApi);
      case "backup:list": {
        const { listBackups, getDefaultBackupDir } = require("./backupUtil");
        const dir = dbApi.getSetting("backup_path") || getDefaultBackupDir();
        return listBackups(dir);
      }
      case "backup:chooseFolder":
        return {
          ok: false,
          message: "फोल्डर निवड फक्त Windows desktop ॲपमध्ये उपलब्ध आहे"
        };
      default:
        return null;
    }
  });
}

async function sendOtp(dbApi, method) {
  const auth = dbApi.getOwnerAuth();
  if (!auth) return { ok: false, error: "Setup नाही" };

  const otp = generateOTP();
  if (process.env.NODE_ENV !== "production") {
    console.log("[OTP Debug] Generated OTP:", otp);
  }

  if (method === "sms") {
    if (!auth.fast2sms_api_key) {
      return { ok: false, error: "Fast2SMS API key नाही — Setup मध्ये टाका" };
    }
    if (!auth.mobile) {
      return { ok: false, error: "मोबाईल नंबर नाही — Setup मध्ये टाका" };
    }
    const result = await sendSMS(auth.fast2sms_api_key, auth.mobile, otp);
    if (result.ok) {
      dbApi.saveOTP(otp, auth.mobile);
      const m = String(auth.mobile).replace(/\D/g, "");
      const masked = m.slice(0, 2) + "*".repeat(Math.max(0, m.length - 5)) + m.slice(-3);
      return { ok: true, target: masked };
    }
    const smsErr =
      result.error || (result.raw != null ? JSON.stringify(result.raw) : null) || "अज्ञात";
    return { ok: false, error: `SMS अयशस्वी: ${smsErr}` };
  }

  if (method === "email") {
    if (!auth.gmail_address || !auth.gmail_app_password) {
      return { ok: false, error: "Gmail setup नाही" };
    }
    if (!auth.email) return { ok: false, error: "Email पत्ता नाही" };
    const result = await sendEmail(
      auth.gmail_address,
      auth.gmail_app_password,
      auth.email,
      otp
    );
    if (result.ok) {
      dbApi.saveOTP(otp, auth.email);
      const parts = auth.email.split("@");
      const masked = parts[0].slice(0, 3) + "***@" + parts[1];
      return { ok: true, target: masked };
    }
    return { ok: false, error: `Email अयशस्वी: ${result.error || "अज्ञात"}` };
  }

  return { ok: false, error: "Invalid method" };
}

async function runBackup(dbApi) {
  const fs = require("fs");
  const { createBackup, getDefaultBackupDir } = require("./backupUtil");
  const { getDbPath } = require("./serverDb");
  const { blobPut } = require("./vercelBlob");

  const dbPath = getDbPath();
  const configuredDir = String(dbApi.getSetting("backup_path") || "").trim();
  const backupDir = configuredDir || getDefaultBackupDir();

  const localRes = createBackup({
    dbPath,
    backupDir,
    checkpoint: () => dbApi.checkpointDb(),
    manual: true
  });

  if (!localRes.ok) {
    return localRes;
  }

  dbApi.setSetting("last_backup_at", localRes.at);

  let cloudUrl = "";
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const data = fs.readFileSync(dbPath);
      const stamp = localRes.at.slice(0, 10);
      const uploaded = await blobPut(`backups/dairy_${stamp}.db`, data, {
        addRandomSuffix: true
      });
      cloudUrl = uploaded?.url || "";
      await uploadToBlob();
    } catch (e) {
      return {
        ok: true,
        at: localRes.at,
        target: localRes.target,
        cloudOk: false,
        message: `${localRes.message} (cloud: ${e.message})`
      };
    }
  }

  const parts = [localRes.message];
  if (cloudUrl) parts.push(`Cloud: ${cloudUrl}`);
  else if (process.env.VERCEL) {
    parts.push("Cloud बॅकअपसाठी Vercel → Storage → Blob सक्षम करा");
  }

  return {
    ok: true,
    at: localRes.at,
    target: localRes.target,
    cloudUrl,
    message: parts.join(" | ")
  };
}

module.exports = { handleIpc };
