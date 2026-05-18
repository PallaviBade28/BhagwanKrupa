const path = require("path");
const { app, BrowserWindow, ipcMain, globalShortcut, dialog } = require("electron");
const dbApi = require("../src/lib/db");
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
const ownerSession = { verified: false };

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
  registerOwnerPanelIpc(ipcMain, dbApi, ownerSession);

  ipcMain.handle("dashboard:get", () => dbApi.getDashboard());
  ipcMain.handle("persons:search", (_, q) => dbApi.searchPersons(q));
  ipcMain.handle("milk:add", (_, p) => dbApi.addMilkEntry(p));
  ipcMain.handle("khad:add", async (_, data) => {
    const result = dbApi.addKhadEntry(data);
    return result;
  });
  ipcMain.handle("udhaar:add", (_, p) => dbApi.addUdhaar(p));
  ipcMain.handle("today:tables", () => dbApi.getTodayTables());
  ipcMain.handle("khad:categories", () => dbApi.getCategories());
  ipcMain.handle("khad:rate", (_, categoryId) => dbApi.getLatestRateForCategory(categoryId));
  ipcMain.handle("khad:category:list", () => dbApi.getCategories());
  ipcMain.handle("khad:category:listAll", () => dbApi.getAllCategories());
  ipcMain.handle("khad:category:add", (_, p) => dbApi.addCategory(p));
  ipcMain.handle("khad:category:update", (_, p) => dbApi.updateCategory(p));
  ipcMain.handle("khad:category:delete", (_, id) => dbApi.deleteCategory(id));
  ipcMain.handle("settlement:preview", (_, p) => dbApi.settlementPreview(p.personId, p.fromDate, p.toDate));
  ipcMain.handle("settlement:save", (_, p) => dbApi.saveSettlement(p));
  ipcMain.handle("person:ledger", (_, p) => dbApi.getPersonLedger(p.personId, p.fromDate, p.toDate));
  ipcMain.handle("stock:add", (_, data) => dbApi.addStock(data));
  ipcMain.handle("stock:get", () => dbApi.getStock());
  ipcMain.handle("stock:list", () => dbApi.getStockList());
  ipcMain.handle("stock:alerts", () => dbApi.getStockAlerts());
  ipcMain.handle("persons:all", () => dbApi.getPersonsAll());
  ipcMain.handle("person:add", (_, p) => dbApi.addPerson(p));
  ipcMain.handle("person:list", () => dbApi.getPersons());
  ipcMain.handle("person:update", (_, data) => dbApi.updatePerson(data));
  ipcMain.handle("person:search", (_, q) => dbApi.searchPersons(q));
  ipcMain.handle("person:deactivate", (_, id) => dbApi.deactivatePerson(id));
  ipcMain.handle("settings:get", (_, key) => dbApi.getSetting(key));
  ipcMain.handle("settings:set", (_, p) => dbApi.setSetting(p.key, p.value));
  ipcMain.handle("settings:getPassword", () => {
    return dbApi.getOwnerSetting("page_password") || { value: "2805" };
  });
  ipcMain.handle("settings:setPassword", (_, newPin) => {
    dbApi.setOwnerSetting("page_password", newPin);
    return { success: true };
  });

  ipcMain.handle("auth:getSetup", () => {
    const auth = dbApi.getOwnerAuth();
    const until = dbApi.getSetting("owner_session_until");
    const sessionOk =
      ownerSession.verified ||
      (until && new Date(until) > new Date());
    if (sessionOk) ownerSession.verified = true;
    return { ...(auth || {}), sessionVerified: sessionOk ? 1 : 0 };
  });

  ipcMain.handle("auth:saveSetup", (_, data) => {
    dbApi.updateOwnerAuth({ ...data, is_setup_complete: 1 });
    return { ok: true };
  });

  ipcMain.handle("auth:sendOTP", async (_, method) => {
    const auth = dbApi.getOwnerAuth();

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
        dbApi.saveOTP(otp, auth.mobile);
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
        dbApi.saveOTP(otp, auth.email);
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

  ipcMain.handle("auth:verifyOTP", (_, enteredOtp) => {
    const res = dbApi.verifyOTP(String(enteredOtp));
    if (res?.valid) ownerSession.verified = true;
    return res;
  });

  ipcMain.handle("auth:updateContact", (_, data) => {
    dbApi.updateOwnerAuth(data);
    return { ok: true };
  });

  ipcMain.handle("ledger:getByPerson", (_, personId) => dbApi.getLedgerByPerson(personId));
  ipcMain.handle("ledger:getBalance", (_, personId) => dbApi.getPersonBalance(personId));
  ipcMain.handle("ledger:getAllBalances", () => dbApi.getAllPersonBalances());
  ipcMain.handle("owner:monthly", (_, month) => dbApi.ownerMonthlySummary(month));
  ipcMain.handle("backup:now", () => {
    const configured = dbApi.getSetting("backup_path");
    const backupDir =
      configured ||
      path.join(app.getPath("documents"), "BhagwanKrupaBackups");
    const res = createBackup({
      dbPath,
      backupDir,
      checkpoint: () => dbApi.checkpointDb(),
      manual: true
    });
    if (res.ok) {
      dbApi.setSetting("last_backup_at", res.at);
      if (!configured) dbApi.setSetting("backup_path", backupDir);
    }
    return res;
  });

  ipcMain.handle("backup:chooseFolder", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "बॅकअप फोल्डर निवडा",
      properties: ["openDirectory", "createDirectory"]
    });
    if (result.canceled || !result.filePaths?.[0]) {
      return { ok: false, message: "रद्द केले" };
    }
    const chosen = result.filePaths[0];
    dbApi.setSetting("backup_path", chosen);
    return { ok: true, path: chosen };
  });

  ipcMain.handle("backup:list", () => {
    const { listBackups } = require("../src/lib/backupUtil");
    const backupDir = dbApi.getSetting("backup_path");
    return listBackups(backupDir);
  });
  ipcMain.handle("receipt:html", (_, payload) => generateReceiptHtml(payload));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1280,
    minHeight: 800,
    title: "भगवानकृपा - दूध व पशुखाद्य व्यवस्थापन",
    backgroundColor: "#fafafa",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  const devUrl = "http://localhost:3000";
  if (process.env.NODE_ENV === "production") {
    mainWindow.loadURL("http://localhost:3000");
  } else {
    mainWindow.loadURL(devUrl);
  }
  mainWindow.webContents.on("did-finish-load", async () => {
    const backupPath = dbApi.getSetting("backup_path");
    if (!backupPath) dialog.showMessageBox(mainWindow, { type: "warning", message: "कृपया मालक पॅनल मधून बॅकअप फोल्डर सेट करा." });
  });
}

app.whenReady().then(() => {
  dbPath = path.join(app.getPath("userData"), "dairy.db");
  dbApi.connectDb(dbPath);
  registerIpc();
  createWindow();
  scheduleBackup({
    dbPath,
    getBackupDir: () =>
      dbApi.getSetting("backup_path") ||
      path.join(app.getPath("documents"), "BhagwanKrupaBackups"),
    checkpoint: () => dbApi.checkpointDb(),
    onSuccess: (at) => dbApi.setSetting("last_backup_at", at)
  });
  globalShortcut.register("CommandOrControl+M", () => mainWindow.webContents.send("nav-shortcut", "/milk-entry"));
  globalShortcut.register("CommandOrControl+K", () => mainWindow.webContents.send("nav-shortcut", "/khad-entry"));
  globalShortcut.register("CommandOrControl+H", () => mainWindow.webContents.send("nav-shortcut", "/settlement"));
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", (e) => {
  const lastBackupAt = dbApi.getSetting("last_backup_at");
  const today = dbApi.today();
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
