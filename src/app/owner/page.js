"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { fmtMoney, todayDate } from "@/lib/format";
import { Toast, useToast } from "@/components/ui";
import api from "@/lib/api";
import BusinessAnalytics from "@/components/BusinessAnalytics";

export default function OwnerPage() {
  const { message, show } = useToast();
  const [authStep, setAuthStep] = useState("loading");
  const [authData, setAuthData] = useState(null);
  const [otpMethod, setOtpMethod] = useState("sms");
  const [otpSent, setOtpSent] = useState(false);
  const [otpTarget, setOtpTarget] = useState("");
  const [otpInput, setOtpInput] = useState(["", "", "", "", "", ""]);
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [sessionVerified, setSessionVerified] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const otpRefs = Array(6).fill(null).map(() => useRef());

  const [setupForm, setSetupForm] = useState({
    mobile: "",
    email: "",
    fast2sms_api_key: "",
    gmail_address: "",
    gmail_app_password: ""
  });

  const [contactOtpSent, setContactOtpSent] = useState(false);
  const [contactOtpInput, setContactOtpInput] = useState(["", "", "", "", "", ""]);
  const [contactOtpError, setContactOtpError] = useState("");
  const [contactOtpVerified, setContactOtpVerified] = useState(false);
  const contactOtpRefs = Array(6).fill(null).map(() => useRef());
  const [contactEditForm, setContactEditForm] = useState({
    mobile: "",
    email: "",
    fast2sms_api_key: "",
    gmail_address: "",
    gmail_app_password: ""
  });

  const [tab, setTab] = useState("summary");
  const [month, setMonth] = useState(todayDate().slice(0, 7));
  const [summary, setSummary] = useState({ rows: [], khadRevenue: 0 });
  const [backupPath, setBackupPath] = useState("");
  const [lastBackupAt, setLastBackupAt] = useState("");
  const [recentBackups, setRecentBackups] = useState([]);
  const [backupInfo, setBackupInfo] = useState({
    backup_dir: null,
    last_backup_time: null,
    last_backup_path: null
  });
  const [backupMsg, setBackupMsg] = useState(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const isDesktop = typeof window !== "undefined" && !!window.electronAPI;
  const [cats, setCats] = useState([]);
  const [catForm, setCatForm] = useState({ id: null, category_name: "", subcategory_name: "", rate_per_bori: "" });
  const [catOpen, setCatOpen] = useState(false);
  const [panelPwd, setPanelPwd] = useState("");
  const [panelPwdError, setPanelPwdError] = useState("");
  const [panelPwdBusy, setPanelPwdBusy] = useState(false);
  const [panelCurrentPwd, setPanelCurrentPwd] = useState("");
  const [panelNewPwd, setPanelNewPwd] = useState("");
  const [panelConfirmPwd, setPanelConfirmPwd] = useState("");
  const [panelPwdMsg, setPanelPwdMsg] = useState("");
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState("");
  const [delPinForm, setDelPinForm] = useState({
    current: "",
    newPin: "",
    confirm: ""
  });
  const [delPinMsg, setDelPinMsg] = useState(null);
  const chartData = useMemo(() => summary.rows.slice(0, 10).map((r) => ({ name: `${r.custom_id}`, liters: r.liters })), [summary]);
  const load = async () => {
    setSummary((await api.call("owner:monthly", month)) || { rows: [], khadRevenue: 0 });
    setBackupPath((await api.call("settings:get", "backup_path")) || "");
    setLastBackupAt((await api.call("settings:get", "last_backup_at")) || "");
  };
  const loadCats = async () => {
    const rows = await api.call("khad:category:listAll");
    setCats(rows || []);
  };
  useEffect(() => { load(); }, [month]);
  useEffect(() => { if (tab === "cats") loadCats(); }, [tab]);
  const loadBackupInfo = async () => {
    if (isDesktop) {
      try {
        const info = await api.call("backup:getInfo");
        setBackupInfo(info || { backup_dir: null, last_backup_time: null, last_backup_path: null });
        if (info?.backup_dir) setBackupPath(info.backup_dir);
        if (info?.last_backup_time) setLastBackupAt(info.last_backup_time);
      } catch {
        /* Electron-only */
      }
    } else {
      setBackupPath((await api.call("settings:get", "backup_path")) || "");
      setLastBackupAt((await api.call("settings:get", "last_backup_at")) || "");
    }
  };

  const loadBackups = async () => {
    const rows = await api.call("backup:list");
    setRecentBackups(Array.isArray(rows) ? rows : []);
  };

  const handleSelectFolder = async () => {
    try {
      const result = await api.call("backup:selectFolder");
      console.log("[Backup UI] Folder result:", result);

      if (result?.ok) {
        setBackupInfo((prev) => ({
          ...prev,
          backup_dir: result.path
        }));
        setBackupPath(result.path);
        setBackupMsg({
          type: "success",
          text: `✅ फोल्डर निवडला:\n${result.path}`
        });
      } else if (!result?.canceled) {
        setBackupMsg({
          type: "error",
          text: `❌ फोल्डर निवडता आला नाही: ${result?.error || "Unknown error"}`
        });
      }
    } catch (e) {
      setBackupMsg({
        type: "error",
        text: `❌ Error: ${e.message}`
      });
    }
  };

  const handleBackupNow = async () => {
    const dir = backupInfo?.backup_dir || backupPath;
    if (!dir?.trim()) {
      setBackupMsg({
        type: "error",
        text: "⚠ आधी बॅकअप फोल्डर निवडा"
      });
      return;
    }

    setBackupLoading(true);
    setBackupMsg(null);

    try {
      const result = await api.call("backup:now");
      console.log("[Backup UI] Result:", result);

      if (result?.ok) {
        setBackupMsg({
          type: "success",
          text:
            `✅ बॅकअप यशस्वी!\n` +
            `📁 फाईल: ${result.filename}\n` +
            `📦 आकार: ${result.size_kb} KB\n` +
            `🕐 वेळ: ${result.time}`
        });

        if (isDesktop) {
          const info = await api.call("backup:getInfo");
          setBackupInfo(info || {});
          if (info?.last_backup_time) setLastBackupAt(info.last_backup_time);
        } else if (result.at) {
          setLastBackupAt(result.at);
        }
        loadBackups();
      } else {
        setBackupMsg({
          type: "error",
          text: `❌ बॅकअप अयशस्वी!\n${result?.error || result?.message || "Unknown error"}`
        });
      }
    } catch (e) {
      setBackupMsg({
        type: "error",
        text: `❌ Error: ${e.message}`
      });
    } finally {
      setBackupLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "backup") {
      loadBackupInfo();
      loadBackups();
    }
  }, [tab]);

  // HOW TO GET FAST2SMS API KEY:
  // 1. Go to fast2sms.com
  // 2. Register with your mobile number
  // 3. Verify your account
  // 4. Go to Dashboard → Dev API
  // 5. Copy the API key
  // 6. Free plan: 200 SMS free on signup
  // 7. Recharge: ₹200 = 1000+ SMS (enough for years)
  //
  // HOW TO GET GMAIL APP PASSWORD:
  // 1. Go to myaccount.google.com
  // 2. Security → 2-Step Verification (enable if not done)
  // 3. Security → App Passwords
  // 4. Select app: Mail, Select device: Windows Computer
  // 5. Copy the 16-character password shown
  // 6. Use THIS password in app, not your regular Gmail password

  useEffect(() => {
    const init = async () => {
      if (sessionVerified) {
        setAuthStep("verified");
        return;
      }
      if (typeof window !== "undefined" && sessionStorage.getItem("owner_panel_ok") === "1") {
        setSessionVerified(true);
        setAuthStep("verified");
        return;
      }
      const auth = await api.call("auth:getSetup");
      setAuthData(auth);
      if (auth?.sessionVerified) {
        if (typeof window !== "undefined") sessionStorage.setItem("owner_panel_ok", "1");
        setSessionVerified(true);
        setAuthStep("verified");
        return;
      }
      setAuthStep("password-login");
      if (auth) {
        setSetupForm({
          mobile: auth.mobile || "",
          email: auth.email || "",
          fast2sms_api_key: auth.fast2sms_api_key || "",
          gmail_address: auth.gmail_address || "",
          gmail_app_password: auth.gmail_app_password || ""
        });
        setContactEditForm({
          mobile: auth.mobile || "",
          email: auth.email || "",
          fast2sms_api_key: auth.fast2sms_api_key || "",
          gmail_address: auth.gmail_address || "",
          gmail_app_password: auth.gmail_app_password || ""
        });
      }
    };
    init();
  }, [sessionVerified]);

  const handleVerifyPanelPassword = async () => {
    if (!panelPwd.trim()) {
      setPanelPwdError("पासवर्ड टाका");
      return;
    }
    setPanelPwdBusy(true);
    setPanelPwdError("");
    const result = await api.call("owner:verifyPanelPassword", panelPwd);
    setPanelPwdBusy(false);
    if (result?.valid) {
      if (typeof window !== "undefined") sessionStorage.setItem("owner_panel_ok", "1");
      setSessionVerified(true);
      setAuthStep("verified");
      setPanelPwd("");
    } else {
      setPanelPwdError(result?.reason || "चुकीचा पासवर्ड");
    }
  };

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const t = setInterval(() => setResendSeconds((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendSeconds]);

  const handleOtpDigit = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const newOtp = [...otpInput];
    newOtp[index] = value;
    setOtpInput(newOtp);
    if (value && index < 5) otpRefs[index + 1].current?.focus();
    if (!value && index > 0) otpRefs[index - 1].current?.focus();
  };

  const handleSendOTP = async (method) => {
    setOtpLoading(true);
    setOtpError("");
    const result = await api.call("auth:sendOTP", method);
    setOtpLoading(false);
    if (result?.ok) {
      setOtpSent(true);
      setOtpMethod(method);
      setOtpTarget(result.target);
      setOtpInput(["", "", "", "", "", ""]);
      setResendSeconds(30);
      setTimeout(() => otpRefs[0].current?.focus(), 100);
    } else {
      setOtpError(result?.error || "OTP पाठवणे अयशस्वी. इंटरनेट तपासा.");
    }
  };

  const handleVerifyOTP = async () => {
    const entered = otpInput.join("");
    if (entered.length < 6) {
      setOtpError("6 अंक टाका");
      return;
    }
    setOtpLoading(true);
    const result = await api.call("auth:verifyOTP", entered);
    setOtpLoading(false);
    if (result?.valid) {
      setSessionVerified(true);
      setAuthStep("verified");
      setOtpError("");
      setOtpSent(false);
      setOtpAttempts(0);
    } else {
      const attempts = otpAttempts + 1;
      setOtpAttempts(attempts);
      setOtpInput(["", "", "", "", "", ""]);
      otpRefs[0].current?.focus();
      if (attempts >= 5) {
        setOtpError("5 चुकीचे प्रयत्न. नवीन OTP मागवा.");
        setOtpSent(false);
      } else {
        setOtpError(`${result?.reason || "चुकीचा OTP"} — ${5 - attempts} प्रयत्न शिल्लक`);
      }
    }
  };

  const maskedMobile = (m) => (m ? m.slice(-4).padStart(m.length, "*") : "-");
  const maskedEmail = (e) => {
    if (!e) return "-";
    const parts = String(e).split("@");
    if (parts.length !== 2) return "-";
    return parts[0].slice(0, 3) + "***@" + parts[1];
  };

  const handleContactOtpDigit = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const newOtp = [...contactOtpInput];
    newOtp[index] = value;
    setContactOtpInput(newOtp);
    if (value && index < 5) contactOtpRefs[index + 1].current?.focus();
    if (!value && index > 0) contactOtpRefs[index - 1].current?.focus();
  };

  const sendContactOTP = async () => {
    setContactOtpError("");
    const r = await api.call("auth:sendOTP", "sms");
    if (r?.ok) {
      setContactOtpSent(true);
      setContactOtpInput(["", "", "", "", "", ""]);
      setTimeout(() => contactOtpRefs[0].current?.focus(), 100);
    } else {
      setContactOtpError(r?.error || "OTP पाठवणे अयशस्वी");
    }
  };

  const verifyContactOTP = async () => {
    const entered = contactOtpInput.join("");
    if (entered.length < 6) {
      setContactOtpError("6 अंक टाका");
      return;
    }
    const r = await api.call("auth:verifyOTP", entered);
    if (r?.valid) {
      setContactOtpVerified(true);
      setContactOtpError("");
      setContactOtpSent(false);
    } else {
      setContactOtpError(r?.reason || "चुकीचा OTP");
      setContactOtpInput(["", "", "", "", "", ""]);
      contactOtpRefs[0].current?.focus();
    }
  };

  if (authStep === "loading") {
    return <div className="card" style={{ maxWidth: 420, margin: "40px auto", textAlign: "center" }}>लोड होत आहे...</div>;
  }

  if (authStep === "password-login") {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "70vh" }}>
        <div className="card" style={{ maxWidth: 420, width: "100%" }}>
          <div style={{ textAlign: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 40 }}>🔐</div>
            <h2 className="text-xl font-semibold">मालक पॅनल</h2>
            <p style={{ fontSize: 12, color: "#888", marginTop: 6 }}>प्रवेशासाठी पासवर्ड टाका</p>
          </div>
          <label style={{ fontSize: 12, color: "#555" }}>पासवर्ड</label>
          <input
            type="password"
            className="input"
            value={panelPwd}
            onChange={(e) => { setPanelPwd(e.target.value); setPanelPwdError(""); }}
            onKeyDown={(e) => e.key === "Enter" && handleVerifyPanelPassword()}
            placeholder="पासवर्ड टाका"
            autoFocus
          />
          {panelPwdError && (
            <p style={{ color: "#F44336", fontSize: 13, marginTop: 8 }}>{panelPwdError}</p>
          )}
          <button
            type="button"
            className="btn w-full mt-3"
            disabled={panelPwdBusy}
            onClick={handleVerifyPanelPassword}
          >
            {panelPwdBusy ? "तपासत आहे..." : "प्रवेश करा"}
          </button>
        </div>
      </div>
    );
  }

  if (authStep === "setup") {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "70vh" }}>
        <div className="card" style={{ maxWidth: 520, width: "100%" }}>
          <h2 className="text-xl font-semibold">🌾 मालक पॅनल सेटअप</h2>
          <p style={{ fontSize: 12, color: "#777", marginTop: 6 }}>पहिल्यांदा OTP साठी माहिती भरा</p>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
            <div>
              <label style={{ fontSize: 12, color: "#555" }}>मोबाईल नंबर</label>
              <input className="input" placeholder="9876543210" value={setupForm.mobile}
                onChange={(e) => setSetupForm({ ...setupForm, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "#555" }}>ईमेल पत्ता</label>
              <input className="input" placeholder="owner@gmail.com" value={setupForm.email}
                onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })}
              />
            </div>

            <div style={{ borderTop: "1px solid #eee", paddingTop: 12, marginTop: 6 }}>
              <div style={{ fontWeight: 600, color: "#1B5E20" }}>SMS साठी (Fast2SMS)</div>
              <div style={{ fontSize: 11, color: "#888", marginTop: 2 }}>fast2sms.com वर नोंदणी करा →</div>
              <input className="input" placeholder="fast2sms.com वरून मिळवा" value={setupForm.fast2sms_api_key}
                onChange={(e) => setSetupForm({ ...setupForm, fast2sms_api_key: e.target.value })}
              />
            </div>

            <div style={{ borderTop: "1px solid #eee", paddingTop: 12, marginTop: 6 }}>
              <div style={{ fontWeight: 600, color: "#1B5E20" }}>Email साठी (Gmail)</div>
              <div style={{ fontSize: 11, color: "#888", marginTop: 2 }}>myaccount.google.com → Security → App Passwords</div>
              <input className="input" placeholder="youremail@gmail.com" value={setupForm.gmail_address}
                onChange={(e) => setSetupForm({ ...setupForm, gmail_address: e.target.value })}
              />
              <input className="input" placeholder="16-character app password" value={setupForm.gmail_app_password}
                onChange={(e) => setSetupForm({ ...setupForm, gmail_app_password: e.target.value })}
              />
            </div>

            <button className="btn" onClick={async () => {
              const hasSms = setupForm.mobile?.length === 10 && setupForm.fast2sms_api_key;
              const hasEmail = setupForm.email && setupForm.gmail_address && setupForm.gmail_app_password;
              if (!hasSms && !hasEmail) {
                alert("* SMS किंवा Email पैकी किमान एक setup करणे आवश्यक");
                return;
              }
              await api.call("auth:saveSetup", setupForm);
              const auth = await api.call("auth:getSetup");
              setAuthData(auth);
              setAuthStep("otp-login");
              setOtpSent(false);
              setOtpError("");
            }}>सेटअप पूर्ण करा</button>
            <div style={{ fontSize: 11, color: "#888" }}>* SMS किंवा Email पैकी किमान एक setup करणे आवश्यक</div>
          </div>
        </div>
      </div>
    );
  }

  if (authStep === "otp-login") {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "70vh" }}>
        <div className="card" style={{ maxWidth: 440, width: "100%", textAlign: "center" }}>
          {!otpSent ? (
            <>
              <div style={{ fontSize: 40, marginBottom: 6 }}>🔐</div>
              <h3 style={{ fontWeight: 600 }}>मालक पॅनल</h3>
              <p style={{ fontSize: 12, color: "#888", marginTop: 4 }}>प्रवेशासाठी OTP आवश्यक</p>
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <button disabled={otpLoading} onClick={() => handleSendOTP("sms")} style={{ flex: 1, padding: 12, background: "#1B5E20", color: "white", border: "none", borderRadius: 10, cursor: "pointer" }}>
                  📱 SMS OTP मागवा
                </button>
                <button disabled={otpLoading} onClick={() => handleSendOTP("email")} style={{ flex: 1, padding: 12, background: "#1B5E20", color: "white", border: "none", borderRadius: 10, cursor: "pointer" }}>
                  📧 Email OTP मागवा
                </button>
              </div>
              <div style={{ marginTop: 12, fontSize: 12, color: "#666" }}>
                📱 {maskedMobile(authData?.mobile)} &nbsp; | &nbsp; 📧 {maskedEmail(authData?.email)}
              </div>
              {otpError && <div style={{ marginTop: 10, color: "#F44336", fontSize: 13 }}>{otpError}</div>}
            </>
          ) : (
            <>
              <div style={{ fontSize: 34, marginBottom: 6 }}>OTP टाका</div>
              <div style={{ fontSize: 12, color: "#666" }}>OTP पाठवला: {otpTarget}</div>
              <div style={{ fontSize: 12, color: "#888", marginBottom: 14 }}>
                {otpMethod === "sms" ? "SMS" : "Email"} वर 6 अंकी OTP पाठवला आहे
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 16 }}>
                {otpInput.map((d, i) => (
                  <input
                    key={i}
                    ref={otpRefs[i]}
                    value={d}
                    onChange={(e) => handleOtpDigit(i, e.target.value)}
                    maxLength={1}
                    style={{
                      width: 44, height: 52, textAlign: "center",
                      fontSize: 22, border: "2px solid #C8E6C9",
                      borderRadius: 10, outline: "none"
                    }}
                  />
                ))}
              </div>
              <button disabled={otpLoading} className="btn w-full" onClick={handleVerifyOTP}>OTP तपासा</button>
              <div style={{ marginTop: 12, fontSize: 12, color: "#666" }}>
                {resendSeconds > 0 ? `नवीन OTP ${resendSeconds} सेकंदात` : (
                  <button onClick={() => handleSendOTP(otpMethod)} style={{ background: "none", border: "none", color: "#1B5E20", cursor: "pointer", fontWeight: 600 }}>
                    नवीन OTP मागवा
                  </button>
                )}
              </div>
              <div style={{ marginTop: 8, fontSize: 12 }}>
                <button onClick={() => { setOtpSent(false); setOtpError(""); }} style={{ background: "none", border: "none", color: "#666", cursor: "pointer" }}>
                  दुसऱ्या पद्धतीने OTP मागवा
                </button>
              </div>
              {otpError && <div style={{ marginTop: 10, color: "#F44336", fontSize: 13 }}>{otpError}</div>}
            </>
          )}
        </div>
      </div>
    );
  }
  return <div className="space-y-4">
    <Toast message={message} />
    <div className="card flex gap-2">
      <button className={`h-11 px-4 rounded-lg ${tab === "summary" ? "bg-accentGreen text-white" : "bg-white border border-borderSoft"}`} onClick={() => setTab("summary")}>सारांश</button>
      <button className={`h-11 px-4 rounded-lg ${tab === "backup" ? "bg-accentGreen text-white" : "bg-white border border-borderSoft"}`} onClick={() => setTab("backup")}>बॅकअप</button>
      <button className={`h-11 px-4 rounded-lg ${tab === "cats" ? "bg-accentGreen text-white" : "bg-white border border-borderSoft"}`} onClick={() => setTab("cats")}>खाद्य श्रेणी व्यवस्थापन</button>
      <button className={`h-11 px-4 rounded-lg ${tab === "analytics" ? "bg-accentGreen text-white" : "bg-white border border-borderSoft"}`} onClick={() => setTab("analytics")}>विश्लेषण</button>
    </div>

    {tab === "summary" && <>
      <div className="card flex gap-3 items-end">
        <div><label className="text-sm">महिना</label><input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
        <div className="font-semibold">मासिक खाद्य महसूल: {fmtMoney(summary.khadRevenue)}</div>
      </div>
      <div className="card h-72">
        <h3 className="font-semibold mb-2">Top 10 शेतकरी (लिटर)</h3>
        <ResponsiveContainer width="100%" height="85%"><BarChart data={chartData}><XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="liters" fill="#1B5E20" /></BarChart></ResponsiveContainer>
      </div>
      <div className="card">
        <h3 className="font-semibold mb-2">मासिक सारांश</h3>
        <table className="w-full text-sm"><thead><tr><th>क्र.</th><th>नाव</th><th>लिटर</th><th>रक्कम</th></tr></thead><tbody>{summary.rows.map((r, i) => <tr key={r.custom_id} className={i % 2 ? "bg-[#f6f6f2]" : ""}><td>{r.custom_id}</td><td>{r.name}</td><td>{r.liters}</td><td>{fmtMoney(r.amount)}</td></tr>)}</tbody></table>
      </div>
    </>}

    {tab === "backup" && <div className="card space-y-2">
      <h3 className="font-semibold">बॅकअप</h3>
      <input
        className="input"
        placeholder="बॅकअप फोल्डर पाथ"
        value={backupPath}
        onChange={(e) => {
          setBackupPath(e.target.value);
          setBackupInfo((prev) => ({ ...prev, backup_dir: e.target.value }));
        }}
      />
      <button
        className="btn"
        type="button"
        onClick={async () => {
          await api.call("settings:set", { key: "backup_path", value: backupPath });
          setBackupInfo((prev) => ({ ...prev, backup_dir: backupPath }));
          show("सेटिंग जतन केले");
        }}
      >
        पाथ जतन करा
      </button>
      {isDesktop && (
        <button type="button" className="btn" onClick={handleSelectFolder}>
          📁 फोल्डर निवडा
        </button>
      )}
      <button type="button" className="btn" disabled={backupLoading} onClick={handleBackupNow}>
        {backupLoading ? "बॅकअप होत आहे..." : "💾 अभी बॅकअप घ्या"}
      </button>
      {backupMsg && (
        <div
          className="text-sm whitespace-pre-line rounded-lg p-3"
          style={{
            background: backupMsg.type === "success" ? "#E8F5E9" : "#FFEBEE",
            color: backupMsg.type === "success" ? "#1B5E20" : "#B71C1C",
            border: `1px solid ${backupMsg.type === "success" ? "#C8E6C9" : "#FFCDD2"}`
          }}
        >
          {backupMsg.text}
        </div>
      )}
      <div className="text-sm">
        शेवटचा बॅकअप:{" "}
        {(backupInfo?.last_backup_time || lastBackupAt)
          ? new Date(backupInfo?.last_backup_time || lastBackupAt).toLocaleString("mr-IN")
          : "—"}
      </div>
      {backupInfo?.last_backup_path && (
        <div className="text-xs text-gray-600 break-all">फाईल: {backupInfo.last_backup_path}</div>
      )}
      {recentBackups.length > 0 && (
        <ul className="text-xs text-gray-700 max-h-28 overflow-y-auto">
          {recentBackups.map((b) => <li key={b.name}>{b.name}</li>)}
        </ul>
      )}

      <div style={{ background: "white", borderRadius: 12, padding: 20, marginTop: 16, border: "1px solid #C8E6C9" }}>
        <h4 style={{ color: "#1B5E20", marginBottom: 12 }}>🔐 मालक पॅनल पासवर्ड बदला</h4>
        <p style={{ fontSize: 12, color: "#888", marginBottom: 12 }}>या पानावर प्रवेशासाठी</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
          <input type="password" className="input" placeholder="सध्याचा पासवर्ड" value={panelCurrentPwd}
            onChange={(e) => setPanelCurrentPwd(e.target.value)} />
          <input type="password" className="input" placeholder="नवीन पासवर्ड" value={panelNewPwd}
            onChange={(e) => setPanelNewPwd(e.target.value)} />
          <input type="password" className="input" placeholder="नवीन पासवर्ड पुन्हा" value={panelConfirmPwd}
            onChange={(e) => setPanelConfirmPwd(e.target.value)} />
          <button type="button" className="btn" onClick={async () => {
            setPanelPwdMsg("");
            if (panelNewPwd !== panelConfirmPwd) { setPanelPwdMsg("नवीन पासवर्ड जुळत नाही"); return; }
            const r = await api.call("owner:setPanelPassword", { current: panelCurrentPwd, next: panelNewPwd });
            if (r?.ok) {
              setPanelPwdMsg("✓ पासवर्ड बदलला");
              setPanelCurrentPwd(""); setPanelNewPwd(""); setPanelConfirmPwd("");
            } else setPanelPwdMsg(r?.message || "त्रुटी");
          }}>मालक पॅनल पासवर्ड बदला</button>
          {panelPwdMsg && <p style={{ fontSize: 13, color: panelPwdMsg.startsWith("✓") ? "#2E7D32" : "#F44336", textAlign: "center" }}>{panelPwdMsg}</p>}
        </div>
      </div>

      <div style={{ background: "white", borderRadius: 12, padding: 20, marginTop: 16, border: "1px solid #C8E6C9" }}>
        <h4 style={{ color: "#1B5E20", marginBottom: 12 }}>🔑 उधार/हिशोब पिन (4 अंक)</h4>
        <p style={{ fontSize: 12, color: "#888", marginBottom: 12 }}>
          उधार नोंद आणि हिशोब पानासाठी
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div>
            <label style={{ fontSize: 12, color: "#555" }}>सध्याचा पासवर्ड</label>
            <input type="password" maxLength={4} value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              style={{ width: "100%", padding: "10px", border: "1px solid #ddd", borderRadius: 8, fontSize: 16, letterSpacing: 8, marginTop: 4 }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, color: "#555" }}>नवीन पासवर्ड (4 अंक)</label>
            <input type="password" maxLength={4} value={newPwd}
              onChange={(e) => setNewPwd(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              style={{ width: "100%", padding: "10px", border: "1px solid #ddd", borderRadius: 8, fontSize: 16, letterSpacing: 8, marginTop: 4 }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, color: "#555" }}>नवीन पासवर्ड पुन्हा टाका</label>
            <input type="password" maxLength={4} value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              style={{ width: "100%", padding: "10px", border: "1px solid #ddd", borderRadius: 8, fontSize: 16, letterSpacing: 8, marginTop: 4 }}
            />
          </div>

          <button onClick={async () => {
            const stored = await api.call("settings:getPassword");
            const correct = stored?.value || "2805";
            if (currentPwd !== correct) {
              setPwdMsg({ type: "error", text: "सध्याचा पासवर्ड चुकीचा आहे" });
              return;
            }
            if (newPwd.length !== 4) {
              setPwdMsg({ type: "error", text: "नवीन पासवर्ड 4 अंकी असावा" });
              return;
            }
            if (newPwd !== confirmPwd) {
              setPwdMsg({ type: "error", text: "नवीन पासवर्ड जुळत नाही" });
              return;
            }
            await api.call("settings:setPassword", newPwd);
            setPwdMsg({ type: "success", text: "✓ पासवर्ड बदलला!" });
            setCurrentPwd(""); setNewPwd(""); setConfirmPwd("");
          }} style={{
            padding: "12px", background: "#1B5E20", color: "white",
            border: "none", borderRadius: 8, cursor: "pointer", fontSize: 14
          }}>
            पासवर्ड बदला
          </button>

          {pwdMsg && (
            <p style={{
              fontSize: 13,
              color: pwdMsg.type === "error" ? "#F44336" : "#2E7D32",
              textAlign: "center"
            }}>
              {pwdMsg.text}
            </p>
          )}
        </div>
      </div>

      <div style={{
        background: "white",
        borderRadius: 12,
        padding: 20,
        marginTop: 16,
        border: "1px solid #FFCDD2"
      }}>
        <h4 style={{
          color: "#C62828",
          marginBottom: 4,
          fontSize: 15
        }}>
          🗑️ व्यवहार हटवणे PIN बदला
        </h4>
        <p style={{
          fontSize: 12,
          color: "#888",
          marginBottom: 14
        }}>
          (Dashboard मधील व्यवहार हटवण्यासाठी वापरला जातो)
        </p>

        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: 10
        }}>
          <div>
            <label style={{ fontSize: 12, color: "#555" }}>सध्याचा PIN</label>
            <input
              type="password"
              maxLength={4}
              value={delPinForm.current}
              onChange={(e) => setDelPinForm((prev) => ({
                ...prev,
                current: e.target.value.replace(/\D/g, "")
              }))}
              placeholder="••••"
              style={{
                width: "100%",
                padding: "10px",
                border: "1px solid #FFCDD2",
                borderRadius: 8,
                fontSize: 18,
                letterSpacing: 8,
                textAlign: "center",
                marginTop: 4
              }}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: "#555" }}>नवीन PIN (4 अंक)</label>
            <input
              type="password"
              maxLength={4}
              value={delPinForm.newPin}
              onChange={(e) => setDelPinForm((prev) => ({
                ...prev,
                newPin: e.target.value.replace(/\D/g, "")
              }))}
              placeholder="••••"
              style={{
                width: "100%",
                padding: "10px",
                border: "1px solid #FFCDD2",
                borderRadius: 8,
                fontSize: 18,
                letterSpacing: 8,
                textAlign: "center",
                marginTop: 4
              }}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: "#555" }}>नवीन PIN पुन्हा टाका</label>
            <input
              type="password"
              maxLength={4}
              value={delPinForm.confirm}
              onChange={(e) => setDelPinForm((prev) => ({
                ...prev,
                confirm: e.target.value.replace(/\D/g, "")
              }))}
              placeholder="••••"
              style={{
                width: "100%",
                padding: "10px",
                border: "1px solid #FFCDD2",
                borderRadius: 8,
                fontSize: 18,
                letterSpacing: 8,
                textAlign: "center",
                marginTop: 4
              }}
            />
          </div>

          <button
            type="button"
            onClick={async () => {
              const stored = await api.call("settings:getDeletionPin");
              const correct = stored?.value || "2805";

              if (delPinForm.current !== correct) {
                setDelPinMsg({
                  type: "error",
                  text: "सध्याचा PIN चुकीचा आहे"
                });
                return;
              }
              if (delPinForm.newPin.length !== 4) {
                setDelPinMsg({
                  type: "error",
                  text: "नवीन PIN 4 अंकी असावा"
                });
                return;
              }
              if (delPinForm.newPin !== delPinForm.confirm) {
                setDelPinMsg({
                  type: "error",
                  text: "नवीन PIN जुळत नाही"
                });
                return;
              }

              await api.call("settings:setDeletionPin", delPinForm.newPin);

              setDelPinMsg({
                type: "success",
                text: "✓ Deletion PIN बदलला!"
              });
              setDelPinForm({
                current: "",
                newPin: "",
                confirm: ""
              });
            }}
            style={{
              padding: "12px",
              background: "#C62828",
              color: "white",
              border: "none",
              borderRadius: 8,
              cursor: "pointer",
              fontSize: 14,
              fontWeight: 500
            }}
          >
            PIN बदला
          </button>

          {delPinMsg && (
            <div style={{
              padding: "10px 14px",
              background: delPinMsg.type === "success"
                ? "#E8F5E9"
                : "#FFEBEE",
              border: `1px solid ${
                delPinMsg.type === "success"
                  ? "#A5D6A7"
                  : "#FFCDD2"
              }`,
              borderRadius: 8,
              fontSize: 13,
              color: delPinMsg.type === "success"
                ? "#1B5E20"
                : "#C62828",
              textAlign: "center"
            }}>
              {delPinMsg.text}
            </div>
          )}
        </div>
      </div>

      <div style={{ background: "white", borderRadius: 12, padding: 20, marginTop: 16, border: "1px solid #C8E6C9" }}>
        <h4 style={{ color: "#1B5E20", marginBottom: 8 }}>📱📧 संपर्क बदला</h4>
        <div style={{ fontSize: 12, color: "#666", marginBottom: 10 }}>
          📱 मोबाईल: {(authData?.mobile || "").slice(-4).padStart((authData?.mobile || "").length || 1, "*")} <br />
          📧 Email: {(() => {
            const e = authData?.email;
            if (!e) return "-";
            const parts = String(e).split("@");
            if (parts.length !== 2) return "-";
            return parts[0].slice(0, 3) + "***@" + parts[1];
          })()}
        </div>

        {!contactOtpVerified ? (
          <div>
            {!contactOtpSent ? (
              <button onClick={sendContactOTP} style={{ padding: 12, background: "#1B5E20", color: "white", border: "none", borderRadius: 10, cursor: "pointer", width: "100%" }}>
                संपर्क माहिती बदला (OTP आवश्यक)
              </button>
            ) : (
              <>
                <div style={{ fontSize: 12, color: "#888", marginBottom: 8 }}>OTP टाका (संपर्क बदलण्यासाठी)</div>
                <div style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 10 }}>
                  {contactOtpInput.map((d, i) => (
                    <input
                      key={i}
                      ref={contactOtpRefs[i]}
                      value={d}
                      onChange={(e) => handleContactOtpDigit(i, e.target.value)}
                      maxLength={1}
                      style={{
                        width: 44, height: 52, textAlign: "center",
                        fontSize: 22, border: "2px solid #C8E6C9",
                        borderRadius: 10, outline: "none"
                      }}
                    />
                  ))}
                </div>
                <button onClick={verifyContactOTP} style={{ padding: 12, background: "#1B5E20", color: "white", border: "none", borderRadius: 10, cursor: "pointer", width: "100%" }}>
                  OTP तपासा
                </button>
              </>
            )}
            {contactOtpError && <div style={{ marginTop: 8, color: "#F44336", fontSize: 13, textAlign: "center" }}>{contactOtpError}</div>}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: "#555" }}>मोबाईल</label>
              <input className="input" value={contactEditForm.mobile} onChange={(e) => setContactEditForm({ ...contactEditForm, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "#555" }}>ईमेल</label>
              <input className="input" value={contactEditForm.email} onChange={(e) => setContactEditForm({ ...contactEditForm, email: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "#555" }}>Fast2SMS API Key</label>
              <input className="input" value={contactEditForm.fast2sms_api_key} onChange={(e) => setContactEditForm({ ...contactEditForm, fast2sms_api_key: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "#555" }}>Gmail Address</label>
              <input className="input" value={contactEditForm.gmail_address} onChange={(e) => setContactEditForm({ ...contactEditForm, gmail_address: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "#555" }}>Gmail App Password</label>
              <input className="input" value={contactEditForm.gmail_app_password} onChange={(e) => setContactEditForm({ ...contactEditForm, gmail_app_password: e.target.value })} />
            </div>
            <button onClick={async () => {
              await api.call("auth:updateContact", contactEditForm);
              const auth = await api.call("auth:getSetup");
              setAuthData(auth);
              show("यशस्वीरित्या जतन केले");
              setContactOtpVerified(false);
            }} style={{ padding: 12, background: "#1B5E20", color: "white", border: "none", borderRadius: 10, cursor: "pointer" }}>
              जतन करा
            </button>
          </div>
        )}
      </div>
    </div>}

    {tab === "analytics" && (
      <div className="space-y-3">
        <h3 className="text-xl font-semibold">व्यवसाय विश्लेषण</h3>
        <BusinessAnalytics />
      </div>
    )}

    {tab === "cats" && <div className="space-y-3">
      <div className="card flex items-center justify-between">
        <h3 className="font-semibold">खाद्य श्रेणी व्यवस्थापन</h3>
        <button className="btn" onClick={() => { setCatOpen(true); setCatForm({ id: null, category_name: "", subcategory_name: "", rate_per_bori: "" }); }}>नवीन श्रेणी जोडा</button>
      </div>

      {catOpen && <div className="card grid grid-cols-4 gap-3 items-end">
        <div><label className="text-sm">श्रेणी नाव</label><input className="input" value={catForm.category_name} onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })} /></div>
        <div><label className="text-sm">उपश्रेणी</label><input className="input" value={catForm.subcategory_name} onChange={(e) => setCatForm({ ...catForm, subcategory_name: e.target.value })} /></div>
        <div><label className="text-sm">दर (₹/बोरी)</label><input className="input" value={catForm.rate_per_bori} onChange={(e) => setCatForm({ ...catForm, rate_per_bori: e.target.value })} /></div>
        <div className="flex gap-2">
          <button className="btn" onClick={async () => {
            if (!catForm.category_name || !catForm.subcategory_name) return alert("कृपया श्रेणी/उपश्रेणी भरा");
            if (catForm.id) await api.call("khad:category:update", { ...catForm, rate_per_bori: Number(catForm.rate_per_bori || 0) });
            else await api.call("khad:category:add", { ...catForm, rate_per_bori: Number(catForm.rate_per_bori || 0) });
            show("यशस्वीरित्या जतन केले");
            setCatOpen(false);
            loadCats();
          }}>जतन करा</button>
          <button className="h-11 px-4 rounded-lg border border-borderSoft bg-white" onClick={() => setCatOpen(false)}>बंद</button>
        </div>
      </div>}

      <div className="card">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left">
              <th>श्रेणी नाव</th>
              <th>उपश्रेणी</th>
              <th>दर (₹/बोरी)</th>
              <th>सक्रिय</th>
              <th>संपादन</th>
              <th>हटवा</th>
            </tr>
          </thead>
          <tbody>
            {cats.map((c, i) => (
              <tr key={c.id} className={i % 2 ? "bg-[#f6f6f2]" : ""}>
                <td>{c.category_name}</td>
                <td>{c.subcategory_name}</td>
                <td>{Number(c.rate_per_bori || 0).toFixed(2)}</td>
                <td>{c.is_active ? "होय" : "नाही"}</td>
                <td><button className="text-farmGreen" onClick={() => { setCatOpen(true); setCatForm({ id: c.id, category_name: c.category_name, subcategory_name: c.subcategory_name, rate_per_bori: String(c.rate_per_bori || 0) }); }}>संपादन</button></td>
                <td><button className="text-dueRed" onClick={async () => {
                  if (!confirm("ही श्रेणी हटवायची का?")) return;
                  await api.call("khad:category:delete", c.id);
                  show("यशस्वीरित्या जतन केले");
                  loadCats();
                }}>हटवा</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>}
  </div>;
}
