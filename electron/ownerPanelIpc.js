/**
 * Owner panel password IPC — registered separately so handlers are never missing.
 */
function registerOwnerPanelIpc(ipcMain, dbApi, session) {
  try {
    ipcMain.removeHandler("owner:verifyPanelPassword");
  } catch {
    /* ignore */
  }
  try {
    ipcMain.removeHandler("owner:setPanelPassword");
  } catch {
    /* ignore */
  }

  ipcMain.handle("owner:verifyPanelPassword", (_, pwd) => {
    const stored =
      dbApi.getOwnerSetting("owner_panel_password")?.value || "@Pallavi2805";
    if (String(pwd) === String(stored)) {
      session.verified = true;
      const until = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
      dbApi.setSetting("owner_session_until", until);
      return { valid: true };
    }
    return { valid: false, reason: "चुकीचा पासवर्ड" };
  });

  ipcMain.handle("owner:setPanelPassword", (_, { current, next } = {}) => {
    const stored =
      dbApi.getOwnerSetting("owner_panel_password")?.value || "@Pallavi2805";
    if (String(current) !== String(stored)) {
      return { ok: false, message: "सध्याचा पासवर्ड चुकीचा आहे" };
    }
    if (!next || String(next).length < 4) {
      return { ok: false, message: "नवीन पासवर्ड किमान 4 अक्षरे असावा" };
    }
    dbApi.setOwnerSetting("owner_panel_password", String(next));
    return { ok: true };
  });
}

module.exports = { registerOwnerPanelIpc };
