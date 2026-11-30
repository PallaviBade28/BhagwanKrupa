"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fmtDate, fmtMoney } from "@/lib/format";
import api from "@/lib/api";

export default function DashboardPage() {
  const [todayLiters, setTodayLiters] = useState(0);
  const [todayFarmers, setTodayFarmers] = useState(0);
  const [todayKhadSale, setTodayKhadSale] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [recentTx, setRecentTx] = useState([]);
  const [personBalances, setPersonBalances] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [dashTab, setDashTab] = useState("balances");
  const [deleteModal, setDeleteModal] = useState(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState("");
  const pinRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];

  const thStyle = {
    padding: "10px 12px",
    textAlign: "left",
    fontWeight: 500,
    color: "#6b7280",
    fontSize: 12,
    borderBottom: "1px solid #e5e7eb",
    whiteSpace: "nowrap"
  };
  const tdStyle = {
    padding: "10px 12px",
    borderBottom: "1px solid #f3f4f6",
    verticalAlign: "middle"
  };

  const loadDashboard = useCallback(async () => {
    const data = await api.call("dashboard:get");
    if (data) {
      setTodayLiters(data.todayLiters || 0);
      setTodayFarmers(data.todayFarmers || 0);
      setTodayKhadSale(data.todayKhadSale || 0);
      setPendingCount(data.pendingCount || 0);
      setRecentTx(data.recentTransactions || []);
      setPersonBalances(data.personBalances || []);
      setLowStock(data.lowStock || []);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(loadDashboard, 30000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  const handleDeleteWithPinDirect = async (pin) => {
    if (!pin || pin.length < 4) return;
    if (!deleteModal) return;

    setPinLoading(true);
    setPinError("");

    try {
      const stored = await api.call("settings:getDeletionPin");
      const correctPin = String(stored?.value ?? stored ?? "2805").trim();
      const enteredPin = String(pin).trim();

      if (enteredPin !== correctPin) {
        setPinError("चुकीचा PIN — पुन्हा प्रयत्न करा");
        setPinInput("");
        pinRefs[0].current?.focus();
        setPinLoading(false);
        return;
      }

      const deleteResult = await api.call(
        "ledger:deleteEntry",
        deleteModal.txId
      );

      if (deleteResult?.ok) {
        const desc = deleteModal.txDesc || "व्यवहार";
        setDeleteModal(null);
        setPinInput("");
        setPinError("");
        setDeleteSuccess(`✓ "${desc}" हटवला`);
        setTimeout(() => setDeleteSuccess(""), 3000);
        await loadDashboard();
      } else {
        setPinError(deleteResult?.error || "हटवता आले नाही — पुन्हा प्रयत्न करा");
        console.error("[DELETE] Failed:", deleteResult);
      }
    } catch (e) {
      setPinError("Error: " + e.message);
    } finally {
      setPinLoading(false);
    }
  };

  const handleDeleteWithPin = async () => {
    const enteredPin = String(pinInput || "").trim();

    console.log("[DELETE] PIN entered:", enteredPin);
    console.log("[DELETE] Modal data:", deleteModal);

    if (enteredPin.length < 4) {
      setPinError("4 अंकी PIN टाका");
      return;
    }

    setPinLoading(true);
    setPinError("");

    try {
      const stored = await api.call("settings:getDeletionPin");
      console.log("[DELETE] Stored PIN response:", stored);

      const correctPin = String(stored?.value ?? "2805").trim();

      console.log("[DELETE] Comparing:", `"${enteredPin}" === "${correctPin}"`);

      if (enteredPin !== correctPin) {
        setPinError("चुकीचा PIN — पुन्हा प्रयत्न करा");
        setPinInput("");
        setTimeout(() => pinRefs[0].current?.focus(), 50);
        setPinLoading(false);
        return;
      }

      console.log("[DELETE] PIN correct! Deleting:", deleteModal.txId);

      const result = await api.call("ledger:deleteEntry", deleteModal.txId);
      console.log("[DELETE] Delete result:", result);

      if (result?.ok) {
        const desc = deleteModal.txDesc || "व्यवहार";
        setDeleteModal(null);
        setPinInput("");
        setPinError("");
        setDeleteSuccess(`✓ "${desc}" हटवला`);
        setTimeout(() => setDeleteSuccess(""), 3000);
        await loadDashboard();
      } else {
        setPinError(result?.error || "हटवता आले नाही — पुन्हा प्रयत्न करा");
        console.error("[DELETE] Failed:", result);
      }
    } catch (e) {
      console.error("[DELETE] Exception:", e);
      setPinError("Error: " + e.message);
    } finally {
      setPinLoading(false);
    }
  };

  const handlePinDigit = (index, value) => {
    if (!/^\d?$/.test(value)) return;

    const currentPin = (pinInput || "").padEnd(4, " ").split("");
    currentPin[index] = value;
    const newPin = currentPin.join("").trimEnd();
    setPinInput(newPin);

    if (value && index < 3) {
      setTimeout(() => pinRefs[index + 1].current?.focus(), 10);
    }

    if (value && index === 3) {
      setTimeout(() => {
        const fullPin = currentPin.join("").trimEnd();
        if (fullPin.length === 4) {
          handleDeleteWithPinDirect(fullPin);
        }
      }, 100);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">डॅशबोर्ड</h2>
      <div className="grid grid-cols-4 gap-4">
        <Card
          title="आजचे एकूण दूध पगार"
          value={fmtMoney(todayLiters)}
        />
        <Card title="आजचे शेतकरी" value={todayFarmers} />
        <Card title="खाद्य विक्री आज" value={fmtMoney(todayKhadSale)} />
        <Card title="बाकी असलेले" value={pendingCount} />
      </div>

      {!!lowStock?.length && (
        <div className="card border-dueRed">
          <h3 className="font-semibold text-dueRed mb-2">कमी स्टॉक सूचना</h3>
          {lowStock.map((s) => (
            <div key={s.id}>
              {s.category_name} - {s.subcategory_name}: {s.remaining_bories} बोऱ्या
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div
          style={{
            display: "flex",
            gap: 0,
            borderBottom: "2px solid #e5e7eb",
            marginBottom: 16
          }}
        >
          {[
            { key: "transactions", label: "📋 अलीकडील व्यवहार" },
            { key: "balances", label: "⚖️ शिल्लक यादी" }
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setDashTab(tab.key)}
              style={{
                padding: "10px 20px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: dashTab === tab.key ? 600 : 400,
                color: dashTab === tab.key ? "#1B5E20" : "#888",
                borderBottom:
                  dashTab === tab.key
                    ? "2px solid #1B5E20"
                    : "2px solid transparent",
                marginBottom: -2
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {dashTab === "transactions" && (
          <div style={{ overflowX: "auto" }}>
            {recentTx.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: 40,
                  color: "#aaa",
                  fontSize: 14
                }}
              >
                अजून कोणताही व्यवहार नाही
              </div>
            ) : (
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 13
                }}
              >
                <thead>
                  <tr style={{ background: "#f9fafb" }}>
                    <th style={thStyle}>तारीख</th>
                    <th style={thStyle}>व्यक्ती</th>
                    <th style={thStyle}>प्रकार</th>
                    <th style={thStyle}>तपशील</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>जमा (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>नावे (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>एकूण शिल्लक</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>कृती</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTx.map((tx, i) => {
                    const typeInfo = {
                      milk_payment: {
                        label: "🥛 दूध पगार",
                        bg: "#E8F5E9",
                        border: "#4CAF50"
                      },
                      khad_purchase: {
                        label: "🌾 पशुखाद्य",
                        bg: "#FFEBEE",
                        border: "#F44336"
                      },
                      udhaar: {
                        label: "💸 उधार",
                        bg: "#FFEBEE",
                        border: "#F44336"
                      },
                      settlement: {
                        label: "✅ हिशोब",
                        bg: "#E3F2FD",
                        border: "#1976D2"
                      }
                    }[tx.entry_type] || {
                      label: tx.entry_type,
                      bg: "white",
                      border: "#ddd"
                    };

                    const bal = tx.current_balance || 0;

                    return (
                      <tr
                        key={tx.id || i}
                        style={{
                          background: typeInfo.bg,
                          borderLeft: `3px solid ${typeInfo.border}`
                        }}
                      >
                        <td style={tdStyle}>{fmtDate(tx.entry_date)}</td>
                        <td style={tdStyle}>
                          <span style={{ fontWeight: 500, color: "#1B5E20" }}>
                            #{tx.person_custom_id}
                          </span>{" "}
                          {tx.person_name || "—"}
                        </td>
                        <td style={tdStyle}>
                          <span style={{ fontWeight: 500, fontSize: 12 }}>
                            {typeInfo.label}
                          </span>
                        </td>
                        <td style={{ ...tdStyle, fontSize: 12, color: "#666" }}>
                          {tx.description || "—"}
                        </td>
                        <td
                          style={{
                            ...tdStyle,
                            textAlign: "right",
                            color: tx.debit > 0 ? "#2E7D32" : "#bbb",
                            fontWeight: tx.debit > 0 ? 600 : 400
                          }}
                        >
                          {tx.debit > 0
                            ? `₹${Number(tx.debit).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td
                          style={{
                            ...tdStyle,
                            textAlign: "right",
                            color: tx.credit > 0 ? "#C62828" : "#bbb",
                            fontWeight: tx.credit > 0 ? 600 : 400
                          }}
                        >
                          {tx.credit > 0
                            ? `₹${Number(tx.credit).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td
                          style={{
                            ...tdStyle,
                            textAlign: "right",
                            fontWeight: 600,
                            color: bal > 0 ? "#1B5E20" : bal < 0 ? "#B71C1C" : "#888"
                          }}
                        >
                          {bal > 0
                            ? `₹${Number(bal).toLocaleString("en-IN")} मिळणारे`
                            : bal < 0
                              ? `₹${Math.abs(bal).toLocaleString("en-IN")} द्यायचे`
                              : "क्लिअर ✓"}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "center" }}>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteModal({
                                txId: tx.id,
                                txDesc: tx.description || typeInfo.label,
                                personName:
                                  tx.person_name || `#${tx.person_custom_id}`
                              });
                              setPinInput("");
                              setPinError("");
                              setTimeout(() => pinRefs[0].current?.focus(), 100);
                            }}
                            title="हटवा"
                            style={{
                              padding: "4px 8px",
                              background: "#FFEBEE",
                              color: "#C62828",
                              border: "1px solid #FFCDD2",
                              borderRadius: 6,
                              cursor: "pointer",
                              fontSize: 12
                            }}
                          >
                            🗑️
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {dashTab === "balances" && (
          <div style={{ overflowX: "auto" }}>
            {personBalances.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: 40,
                  color: "#aaa",
                  fontSize: 14
                }}
              >
                अजून कोणताही व्यवहार नाही
              </div>
            ) : (
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 13
                }}
              >
                <thead>
                  <tr style={{ background: "#f9fafb" }}>
                    <th style={thStyle}>क्र.</th>
                    <th style={thStyle}>नाव</th>
                    <th style={{ ...thStyle, textAlign: "right", color: "#2E7D32" }}>
                      🥛 दूध (₹)
                    </th>
                    <th style={{ ...thStyle, textAlign: "right", color: "#C62828" }}>
                      🌾 खाद्य (₹)
                    </th>
                    <th style={{ ...thStyle, textAlign: "right", color: "#C62828" }}>
                      💸 उधार (₹)
                    </th>
                    <th style={{ ...thStyle, textAlign: "right" }}>✅ हिशोब (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right", fontWeight: 600 }}>
                      शिल्लक स्थिती
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {personBalances.map((p, i) => {
                    const bal = p.balance || 0;
                    const isPositive = bal > 0;
                    const isZero = Math.abs(bal) < 0.01;

                    return (
                      <tr
                        key={p.person_custom_id || i}
                        style={{
                          borderBottom: "1px solid #f0f0f0",
                          background: isZero
                            ? "white"
                            : isPositive
                              ? "#F1F8E9"
                              : "#FFF8F8"
                        }}
                      >
                        <td style={tdStyle}>
                          <span style={{ fontWeight: 600, color: "#1B5E20" }}>
                            #{p.person_custom_id}
                          </span>
                        </td>
                        <td style={{ ...tdStyle, fontWeight: 500 }}>
                          {p.person_name || "—"}
                        </td>
                        <td
                          style={{
                            ...tdStyle,
                            textAlign: "right",
                            color: "#2E7D32",
                            fontWeight: 500
                          }}
                        >
                          {p.milk_total > 0
                            ? `₹${Number(p.milk_total).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right", color: "#C62828" }}>
                          {p.khad_total > 0
                            ? `₹${Number(p.khad_total).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right", color: "#C62828" }}>
                          {p.udhaar_total > 0
                            ? `₹${Number(p.udhaar_total).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right", color: "#1976D2" }}>
                          {p.settlement_total > 0
                            ? `₹${Number(p.settlement_total).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right" }}>
                          {isZero ? (
                            <span
                              style={{
                                background: "#E8F5E9",
                                color: "#2E7D32",
                                padding: "3px 10px",
                                borderRadius: 20,
                                fontSize: 12,
                                fontWeight: 600
                              }}
                            >
                              ✓ क्लिअर
                            </span>
                          ) : isPositive ? (
                            <span
                              style={{
                                background: "#E8F5E9",
                                color: "#1B5E20",
                                padding: "3px 10px",
                                borderRadius: 20,
                                fontSize: 12,
                                fontWeight: 600
                              }}
                            >
                              ₹{Number(bal).toLocaleString("en-IN")} मिळणारे
                            </span>
                          ) : (
                            <span
                              style={{
                                background: "#FFEBEE",
                                color: "#B71C1C",
                                padding: "3px 10px",
                                borderRadius: 20,
                                fontSize: 12,
                                fontWeight: 600
                              }}
                            >
                              ₹{Math.abs(bal).toLocaleString("en-IN")} बाकी
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {deleteSuccess && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            background: "#1B5E20",
            color: "white",
            padding: "12px 20px",
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 500,
            zIndex: 9999,
            boxShadow: "0 4px 16px rgba(0,0,0,0.2)"
          }}
        >
          {deleteSuccess}
        </div>
      )}

      {deleteModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 2000
          }}
        >
          <div
            style={{
              background: "white",
              borderRadius: 16,
              padding: 28,
              maxWidth: 360,
              width: "90%",
              borderTop: "5px solid #C62828",
              boxShadow: "0 8px 40px rgba(0,0,0,0.25)"
            }}
          >
            <div style={{ textAlign: "center", marginBottom: 16 }}>
              <div style={{ fontSize: 36 }}>🗑️</div>
              <h3
                style={{
                  color: "#C62828",
                  margin: "8px 0 4px",
                  fontSize: 17
                }}
              >
                व्यवहार हटवायचा?
              </h3>
              <p style={{ fontSize: 13, color: "#666", lineHeight: 1.5 }}>
                <strong>{deleteModal.personName}</strong>
                <br />
                <span style={{ fontSize: 12, color: "#888" }}>
                  {deleteModal.txDesc}
                </span>
              </p>
            </div>

            <div
              style={{
                background: "#FFF3E0",
                borderRadius: 8,
                padding: "8px 12px",
                marginBottom: 16,
                fontSize: 12,
                color: "#E65100",
                textAlign: "center"
              }}
            >
              ⚠️ हटवलेला व्यवहार परत येणार नाही
            </div>

            <div
              style={{
                fontSize: 13,
                color: "#555",
                textAlign: "center",
                marginBottom: 10
              }}
            >
              हटवण्यासाठी PIN टाका
            </div>

            <div
              style={{
                display: "flex",
                gap: 10,
                justifyContent: "center",
                marginBottom: 12
              }}
            >
              {[0, 1, 2, 3].map((i) => (
                <input
                  key={i}
                  ref={pinRefs[i]}
                  type="password"
                  maxLength={1}
                  value={pinInput && pinInput[i] ? pinInput[i] : ""}
                  onChange={(e) => handlePinDigit(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleDeleteWithPin();
                    }
                    if (e.key === "Backspace") {
                      if (!pinInput?.[i] && i > 0) {
                        pinRefs[i - 1].current?.focus();
                      }
                      const current = (pinInput || "").padEnd(4, " ").split("");
                      current[i] = " ";
                      setPinInput(current.join("").trimEnd());
                    }
                  }}
                  style={{
                    width: 52,
                    height: 60,
                    textAlign: "center",
                    fontSize: 24,
                    fontWeight: "bold",
                    border: `2px solid ${pinError ? "#F44336" : "#FFCDD2"}`,
                    borderRadius: 10,
                    outline: "none",
                    background: pinInput?.[i] ? "#FFF0F0" : "#FFF8F8",
                    transition: "all 0.1s"
                  }}
                />
              ))}
            </div>

            {pinError && (
              <div
                style={{
                  color: "#C62828",
                  fontSize: 12,
                  textAlign: "center",
                  marginBottom: 10,
                  fontWeight: 500
                }}
              >
                {pinError}
              </div>
            )}

            <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                onClick={() => handleDeleteWithPin()}
                disabled={
                  pinLoading ||
                  !pinInput ||
                  pinInput.replace(/\s/g, "").length < 4
                }
                style={{
                  flex: 1,
                  padding: "12px",
                  background:
                    !pinInput || pinInput.replace(/\s/g, "").length < 4
                      ? "#ccc"
                      : "#C62828",
                  color: "white",
                  border: "none",
                  borderRadius: 10,
                  cursor:
                    !pinInput || pinInput.replace(/\s/g, "").length < 4
                      ? "not-allowed"
                      : "pointer",
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                {pinLoading ? "⏳..." : "🗑️ हटवा"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteModal(null);
                  setPinInput("");
                  setPinError("");
                }}
                style={{
                  flex: 1,
                  padding: "12px",
                  background: "#f5f5f5",
                  border: "1px solid #ddd",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontSize: 14
                }}
              >
                रद्द करा
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Card({ title, value }) {
  return (
    <div className="card">
      <p className="text-sm text-textSecondary">{title}</p>
      <p className="text-2xl mt-1 font-semibold font-numbers">{value}</p>
    </div>
  );
}
