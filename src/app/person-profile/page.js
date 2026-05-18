"use client";
import { useEffect, useRef, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtMoney, todayDate } from "@/lib/format";
import api from "@/lib/api";

const rowStyle = (type) => {
  if (type === "milk") return { background: "#E8F5E9" };
  if (type === "khad") return { background: "#FFEBEE" };
  if (type === "udhaar") return { background: "#FFEBEE" };
  if (type === "hamali") return { background: "#FFF3E0" };
  return {};
};

const getLedgerRowStyle = (entryType) => {
  switch (entryType) {
    case "milk_payment":
      return { background: "#E8F5E9", borderLeft: "4px solid #4CAF50", padding: "8px 12px" };
    case "khad_purchase":
    case "udhaar":
      return { background: "#FFEBEE", borderLeft: "4px solid #F44336", padding: "8px 12px" };
    case "settlement":
      return { background: "#E3F2FD", borderLeft: "4px solid #1976D2", padding: "8px 12px" };
    default:
      return {};
  }
};

export default function PersonProfilePage() {
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState([]);
  const [person, setPerson] = useState(null);
  const [profileLedger, setProfileLedger] = useState({ milk: [], khad: [], udhaar: [], lastSettlement: "-" });
  const [fromDate, setFromDate] = useState(`${todayDate().slice(0, 8)}01`);
  const [toDate, setToDate] = useState(todayDate());

  const [activeTab, setActiveTab] = useState("summary");
  const [ledger, setLedger] = useState([]);
  const [balance, setBalance] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [receiptHtml, setReceiptHtml] = useState("");
  const [showReceipt, setShowReceipt] = useState(false);

  const loadLedger = async (personId) => {
    setLedgerLoading(true);
    try {
      const [ledgerData, balanceData] = await Promise.all([
        api.call("ledger:getByPerson", personId),
        api.call("ledger:getBalance", personId)
      ]);
      setLedger(ledgerData || []);
      setBalance(balanceData || { total_debit: 0, total_credit: 0, net_balance: 0 });
    } catch (e) {
      setLedger([]);
    } finally {
      setLedgerLoading(false);
    }
  };

  const search = async (v) => {
    setQ(v);
    if (v.length >= 1) {
      const results = await api.call("person:search", v);
      setMatches(results || []);
    } else {
      setMatches([]);
    }
  };
  const pick = async (p) => {
    setPerson(p);
    const data = await api.call("person:ledger", { personId: p.custom_id, fromDate, toDate });
    setProfileLedger(data);
    loadLedger(p.custom_id);
  };
  useEffect(() => {
    if (!person) return;
    pick(person);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromDate, toDate]);

  const milkTotal = profileLedger.milk.reduce((a, r) => a + Number(r.amount), 0);
  const khadTotal = profileLedger.khad.reduce((a, r) => a + Number(r.amount), 0);
  const udhaarTotal = profileLedger.udhaar.reduce((a, r) => a + Number(r.amount), 0);
  const netBalance = milkTotal - khadTotal - udhaarTotal;
  const chart = profileLedger.milk.map((m) => ({ date: m.entry_date.slice(5), liters: m.liters }));

  const generateReceipt = async () => {
    if (!person) return;

    const receiptData = {
      name: person.name,
      custom_id: person.custom_id,
      from_date: fromDate,
      to_date: toDate,
      milk_total: balance?.total_debit || 0,
      khad_total: 0,
      udhaar_total: 0,
      previous_balance: 0,
      paid_amount: balance?.total_debit || 0,
      remaining: 0,
      status: "clear"
    };

    if (ledger && ledger.length > 0) {
      receiptData.khad_total = ledger
        .filter((r) => r.entry_type === "khad_purchase")
        .reduce((s, r) => s + (r.credit || 0), 0);
      receiptData.udhaar_total = ledger
        .filter((r) => r.entry_type === "udhaar")
        .reduce((s, r) => s + (r.debit || 0), 0);
    }

    const net = receiptData.milk_total -
      receiptData.khad_total - receiptData.udhaar_total;
    receiptData.net_balance = net;
    receiptData.status = net >= 0 ? "clear" : "pending";

    try {
      const html = await api.call("receipt:html", receiptData);
      if (html) {
        setReceiptHtml(html);
        setShowReceipt(true);
        return;
      }
    } catch (e) { }

    const today = new Date();
    const weekdays = [
      "रविवार", "सोमवार", "मंगळवार",
      "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"
    ];
    const months = [
      "जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल",
      "मे", "जून", "जुलै", "ऑगस्ट",
      "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"
    ];

    const dateStr = `${today.getDate()}-${months[today.getMonth()]}-${today.getFullYear()} (${weekdays[today.getDay()]})`;

    const udhaarRows = ledger
      .filter((r) => r.entry_type === "udhaar")
      .map((r) => `
      <div class="row udhaar-row">
        <span>• ₹${Number(r.debit).toLocaleString("en-IN")}
        — ${r.entry_date}</span>
      </div>
    `).join("");

    const fallbackHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8"/>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600&display=swap');
        * { margin:0; padding:0; box-sizing:border-box; }
        body {
          font-family: 'Noto Sans Devanagari', sans-serif;
          width: 80mm; margin: 0 auto; padding: 8px;
          font-size: 13px; line-height: 1.8; color: #111;
        }
        .center { text-align: center; }
        .title { font-size: 14px; font-weight: 600; }
        .divider { border-top: 1px dashed #999;
          margin: 8px 0; }
        .row { display: flex;
          justify-content: space-between; padding: 3px 0; }
        .milk-row { background: #E8F5E9;
          border-left: 3px solid #4CAF50; padding: 4px 6px; }
        .khad-row { background: #FFEBEE;
          border-left: 3px solid #F44336; padding: 4px 6px; }
        .udhaar-row { background: #FFEBEE;
          border-left: 3px solid #F44336; padding: 4px 6px; }
        .total-row { font-weight: 600; font-size: 14px; }
        .status-clear { background: #E8F5E9; color: #1B5E20;
          text-align:center; padding: 6px;
          border-radius: 4px; font-weight: 600; }
        .status-pending { background: #FFEBEE; color: #B71C1C;
          text-align:center; padding: 6px;
          border-radius: 4px; font-weight: 600; }
        @media print {
          body { width: 80mm; }
          .milk-row { background: white;
            border-left: 3px solid black; }
          .khad-row, .udhaar-row { background: #f0f0f0;
            border-left: 3px solid black; }
        }
      </style>
    </head>
    <body>
      <div class="center">
        <div class="title">
          🌾 भगवानकृपा दूध संकलन व पशुखाद्य केंद्र 🌾
        </div>
        <div style="font-size:11px;color:#555;margin-top:2px;">
          पावती दिनांक: ${dateStr}
        </div>
      </div>
      <div class="divider"></div>
      <div class="row">
        <span>नाव: <strong>${receiptData.name}</strong></span>
        <span>क्र.: <strong>${receiptData.custom_id}</strong></span>
      </div>
      <div style="font-size:11px;color:#555;">
        कालावधी: ${receiptData.from_date || "—"} ते ${receiptData.to_date || "—"}
      </div>
      <div class="divider"></div>
      <div class="row milk-row">
        <span>🥛 दूध पैसे (मिळणारे)</span>
        <span>₹${Number(receiptData.milk_total).toLocaleString("en-IN")}</span>
      </div>
      <div class="row khad-row">
        <span>🐂 खाद्य पैसे (द्यायचे)</span>
        <span>₹${Number(receiptData.khad_total).toLocaleString("en-IN")}</span>
      </div>
      ${receiptData.udhaar_total > 0 ? `
      <div class="udhaar-row">
        <div class="row">
          <span>💰 उधार</span>
          <span>₹${Number(receiptData.udhaar_total).toLocaleString("en-IN")}</span>
        </div>
        ${udhaarRows}
      </div>` : ""}
      <div class="divider"></div>
      <div class="row">
        <span>एकूण मिळकत</span>
        <span>₹${Number(receiptData.milk_total).toLocaleString("en-IN")}</span>
      </div>
      <div class="row">
        <span>एकूण देयके</span>
        <span>₹${Number(receiptData.khad_total + receiptData.udhaar_total).toLocaleString("en-IN")}</span>
      </div>
      <div class="row total-row">
        <span>एकूण</span>
        <span>₹${Math.abs(net).toLocaleString("en-IN")} ${net >= 0 ? "मिळणारे" : "द्यायचे"}</span>
      </div>
      <div class="divider"></div>
      <div class="${net >= 0 ? "status-clear" : "status-pending"}">
        ${net >= 0 ? "✅ हिशोब क्लिअर" : "⚠ ₹" + Math.abs(net).toLocaleString("en-IN") + " बाकी आहे"}
      </div>
      <div class="divider"></div>
      <div class="center" style="font-size:11px;color:#666;">
        मंजूर: भगवानकृपा मालक
      </div>
    </body>
    </html>
  `;

    setReceiptHtml(fallbackHtml);
    setShowReceipt(true);
  };

  const handlePrint = () => {
    const printWindow = window.open("", "_blank", "width=400,height=600");
    printWindow.document.write(receiptHtml);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  return <div className="grid grid-cols-[1fr_420px] gap-4">
    <div className="space-y-4">
      <div className="card">
        <input
          className="input"
          placeholder="क्र. किंवा नाव टाका..."
          value={q}
          onChange={async (e) => {
            const qq = e.target.value;
            setQ(qq);
            if (qq.length >= 1) {
              const results = await api.call("person:search", qq);
              setMatches(results || []);
            } else {
              setMatches([]);
            }
          }}
        />
        {!!matches.length && (
          <div className="mt-2 border rounded-lg bg-white">
            {matches.map((p) => (
              <div
                key={p.custom_id}
                onClick={() => {
                  setPerson(p);
                  setQ(`${p.custom_id} — ${p.name}`);
                  setMatches([]);
                  loadLedger(p.custom_id);
                  pick(p);
                }}
                style={{
                  padding: "10px 14px",
                  cursor: "pointer",
                  borderBottom: "1px solid #f0f0f0",
                  fontSize: 14,
                  transition: "background 0.1s"
                }}
                onMouseEnter={(e) =>
                  e.currentTarget.style.background = "#F1F8E9"
                }
                onMouseLeave={(e) =>
                  e.currentTarget.style.background = "white"
                }
              >
                <span style={{
                  fontWeight: 600, color: "#1B5E20", marginRight: 8
                }}>
                  #{p.custom_id}
                </span>
                <span style={{ color: "#333" }}>{p.name}</span>
                {p.mobile && (
                  <span style={{
                    color: "#888", fontSize: 12, marginLeft: 8
                  }}>
                    {p.mobile}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {person && (
        <div style={{
          background: netBalance >= 0 ? "#E8F5E9" : "#FFEBEE",
          border: `2px solid ${netBalance >= 0 ? "#4CAF50" : "#F44336"}`,
          borderRadius: 12,
          padding: "16px 20px",
          marginBottom: 16
        }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ fontSize: 14, color: "#555" }}>एकूण शिल्लक</span>
            <span style={{
              fontSize: 22, fontWeight: 600,
              color: netBalance >= 0 ? "#1B5E20" : "#B71C1C"
            }}>
              {netBalance >= 0 ? "+" : ""}₹{Math.abs(netBalance).toLocaleString("en-IN")}
            </span>
          </div>
          <div style={{
            marginTop: 8, fontSize: 12, color: "#555",
            display: "flex", gap: 16, flexWrap: "wrap"
          }}>
            <span style={{ color: "#2E7D32" }}>🟢 दूध: +₹{milkTotal.toLocaleString("en-IN")}</span>
            <span style={{ color: "#C62828" }}>🔴 खाद्य: -₹{khadTotal.toLocaleString("en-IN")}</span>
            <span style={{ color: "#C62828" }}>🔴 उधार: -₹{udhaarTotal.toLocaleString("en-IN")}</span>
          </div>
          <div style={{
            marginTop: 6, fontSize: 12, fontWeight: 500,
            color: netBalance >= 0 ? "#1B5E20" : "#B71C1C"
          }}>
            {netBalance >= 0 ? "✅ मालकाने द्यायचे आहे" : "⚠ शेतकऱ्याने द्यायचे आहे"}
          </div>
        </div>
      )}

      {person && (
        <div style={{
          display: "flex", gap: 0, marginBottom: 16,
          borderBottom: "2px solid #E0E0D8"
        }}>
          {[
            { key: "summary", label: "📊 सारांश" },
            { key: "ledger", label: "📒 खाते पुस्तक" }
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              style={{
                padding: "10px 20px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                fontSize: 14,
                fontWeight: activeTab === tab.key ? 600 : 400,
                color: activeTab === tab.key ? "#1B5E20" : "#666",
                borderBottom: activeTab === tab.key
                  ? "2px solid #1B5E20"
                  : "2px solid transparent",
                marginBottom: -2,
                transition: "all 0.15s"
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {activeTab === "summary" && (
        <div>
      {person && <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
          <h2 className="font-semibold text-xl">{person.name}</h2>
          {person && (
            <button
              onClick={generateReceipt}
              style={{
                padding: "10px 18px",
                background: "#1B5E20",
                color: "white", border: "none",
                borderRadius: 8, cursor: "pointer",
                fontSize: 13, fontWeight: 500
              }}
            >
              🖨️ पावती पाहा
            </button>
          )}
        </div>
        <p>क्र.: {person.custom_id} | मोबाइल: {person.mobile || "-"}</p>
        <p>जोडणी दिनांक: {person.joined_date || "-"}</p>
        <p>शेवटचा हिशोब: {profileLedger.lastSettlement}</p>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <input className="input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <input className="input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
        <button className="btn mt-3" onClick={() => pick(person)}>पाहा</button>
      </div>}
      <div className="card">
        <div style={getLedgerRowStyle("milk_payment")} className="mb-2">दूध रक्कम: +{fmtMoney(milkTotal)}</div>
        <div style={getLedgerRowStyle("khad_purchase")} className="mb-2">खाद्य रक्कम: -{fmtMoney(khadTotal)}</div>
        <div style={getLedgerRowStyle("udhaar")} className="mb-2">उधार रक्कम: -{fmtMoney(udhaarTotal)}</div>
        <div className="font-semibold mt-2">एकूण: {fmtMoney(milkTotal - khadTotal - udhaarTotal)}</div>
      </div>
      <div className="card h-64">
        <h3 className="font-semibold">दूध प्रमाण बार चार्ट</h3>
        <ResponsiveContainer width="100%" height="85%">
          <BarChart data={chart}><XAxis dataKey="date" /><YAxis /><Tooltip /><Bar dataKey="liters" fill="#1B5E20" /></BarChart>
        </ResponsiveContainer>
      </div>
        </div>
      )}

      {activeTab === "ledger" && (
        <div>
          {ledgerLoading ? (
            <div style={{ textAlign: "center", padding: 40, color: "#888" }}>
              लोड होत आहे...
            </div>
          ) : ledger.length === 0 ? (
            <div style={{
              textAlign: "center", padding: 40, color: "#aaa", fontSize: 14
            }}>
              📭 अजून कोणतीही नोंद नाही
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{
                width: "100%", borderCollapse: "collapse", fontSize: 13
              }}>
                <thead>
                  <tr style={{ background: "#F5F5F0" }}>
                    {["तारीख", "प्रकार", "तपशील", "जमा (₹)", "नावे (₹)", "शिल्लक"].map((h) => (
                      <th key={h} style={{
                        padding: "10px 12px", textAlign: "left",
                        fontWeight: 500, color: "#555", fontSize: 12,
                        borderBottom: "1px solid #E0E0D8", whiteSpace: "nowrap"
                      }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((row, i) => {
                    const bg =
                      row.entry_type === "milk_payment" ? "#E8F5E9" :
                        row.entry_type === "khad_purchase" ? "#FFEBEE" :
                          row.entry_type === "udhaar" ? "#FFEBEE" :
                            row.entry_type === "settlement" ? "#E3F2FD" :
                              "white";
                    const border =
                      row.entry_type === "milk_payment" ? "#4CAF50" :
                        row.entry_type === "settlement" ? "#1976D2" :
                          "#F44336";
                    const typeLabel =
                      row.entry_type === "milk_payment" ? "🟢 दूध पगार" :
                        row.entry_type === "khad_purchase" ? "🔴 पशुखाद्य" :
                          row.entry_type === "udhaar" ? "🔴 उधार" :
                            row.entry_type === "settlement" ? "🔵 हिशोब" :
                              row.entry_type;
                    const bal = Number(row.running_balance || 0);

                    return (
                      <tr key={row.id || i} style={{
                        background: bg,
                        borderLeft: `3px solid ${border}`
                      }}>
                        <td style={{
                          padding: "9px 12px",
                          borderBottom: "1px solid rgba(0,0,0,0.05)",
                          whiteSpace: "nowrap", color: "#555", fontSize: 12
                        }}>
                          {row.entry_date}
                        </td>
                        <td style={{
                          padding: "9px 12px",
                          borderBottom: "1px solid rgba(0,0,0,0.05)",
                          whiteSpace: "nowrap", fontWeight: 500
                        }}>
                          {typeLabel}
                        </td>
                        <td style={{
                          padding: "9px 12px",
                          borderBottom: "1px solid rgba(0,0,0,0.05)",
                          color: "#444", fontSize: 12
                        }}>
                          {row.description || "—"}
                        </td>
                        <td style={{
                          padding: "9px 12px",
                          borderBottom: "1px solid rgba(0,0,0,0.05)",
                          color: Number(row.debit) > 0 ? "#2E7D32" : "#bbb",
                          fontWeight: Number(row.debit) > 0 ? 600 : 400,
                          textAlign: "right", whiteSpace: "nowrap"
                        }}>
                          {Number(row.debit) > 0
                            ? `₹${Number(row.debit).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td style={{
                          padding: "9px 12px",
                          borderBottom: "1px solid rgba(0,0,0,0.05)",
                          color: Number(row.credit) > 0 ? "#C62828" : "#bbb",
                          fontWeight: Number(row.credit) > 0 ? 600 : 400,
                          textAlign: "right", whiteSpace: "nowrap"
                        }}>
                          {Number(row.credit) > 0
                            ? `₹${Number(row.credit).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td style={{
                          padding: "9px 12px",
                          borderBottom: "1px solid rgba(0,0,0,0.05)",
                          fontWeight: 600, textAlign: "right",
                          whiteSpace: "nowrap",
                          color: bal > 0 ? "#1B5E20" : bal < 0 ? "#B71C1C" : "#888"
                        }}>
                          {bal > 0
                            ? `₹${Number(bal).toLocaleString("en-IN")} मिळणारे`
                            : bal < 0
                              ? `₹${Math.abs(bal).toLocaleString("en-IN")} द्यायचे`
                              : "क्लिअर ✓"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {balance && (
                <div style={{
                  display: "flex", gap: 12, marginTop: 12,
                  flexWrap: "wrap"
                }}>
                  <div style={{
                    flex: 1, minWidth: 140,
                    background: "#E8F5E9", borderRadius: 8,
                    padding: "10px 14px",
                    border: "1px solid #A5D6A7"
                  }}>
                    <div style={{ fontSize: 11, color: "#555" }}>
                      एकूण जमा (दूध पगार)
                    </div>
                    <div style={{
                      fontSize: 16, fontWeight: 600, color: "#1B5E20",
                      marginTop: 2
                    }}>
                      ₹{Number(balance.total_debit).toLocaleString("en-IN")}
                    </div>
                  </div>
                  <div style={{
                    flex: 1, minWidth: 140,
                    background: "#FFEBEE", borderRadius: 8,
                    padding: "10px 14px",
                    border: "1px solid #FFCDD2"
                  }}>
                    <div style={{ fontSize: 11, color: "#555" }}>
                      एकूण नावे (खाद्य + उधार)
                    </div>
                    <div style={{
                      fontSize: 16, fontWeight: 600, color: "#B71C1C",
                      marginTop: 2
                    }}>
                      ₹{Number(balance.total_credit).toLocaleString("en-IN")}
                    </div>
                  </div>
                  <div style={{
                    flex: 1, minWidth: 140,
                    background: Number(balance.net_balance) >= 0 ? "#E8F5E9" : "#FFEBEE",
                    borderRadius: 8, padding: "10px 14px",
                    border: `1px solid ${Number(balance.net_balance) >= 0 ? "#A5D6A7" : "#FFCDD2"}`
                  }}>
                    <div style={{ fontSize: 11, color: "#555" }}>
                      एकूण शिल्लक
                    </div>
                    <div style={{
                      fontSize: 18, fontWeight: 700, marginTop: 2,
                      color: Number(balance.net_balance) >= 0 ? "#1B5E20" : "#B71C1C"
                    }}>
                      {Number(balance.net_balance) >= 0 ? "" : "-"}
                      ₹{Math.abs(Number(balance.net_balance || 0)).toLocaleString("en-IN")}
                    </div>
                    <div style={{
                      fontSize: 11, marginTop: 2,
                      color: Number(balance.net_balance) >= 0 ? "#2E7D32" : "#C62828"
                    }}>
                      {Number(balance.net_balance) >= 0
                        ? "✅ मालकाने द्यायचे"
                        : "⚠ शेतकऱ्याने द्यायचे"}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
    <div className="card">
      <h3 className="font-semibold mb-2">पावती प्रिव्ह्यू</h3>
      <pre className="text-xs whitespace-pre-wrap bg-[#f8f8f5] p-3 rounded-lg">{person ? `नाव: ${person.name}\nक्र.: ${person.custom_id}\nकालावधी: ${fromDate} - ${toDate}\nदूध: ${fmtMoney(milkTotal)}\nखाद्य: ${fmtMoney(khadTotal)}\nउधार: ${fmtMoney(udhaarTotal)}` : "व्यक्ती निवडा"}</pre>
      <button className="btn w-full mt-3" onClick={() => window.print()}>प्रिंट करा</button>
    </div>

    {showReceipt && (
      <div style={{
        position: "fixed", inset: 0,
        background: "rgba(0,0,0,0.6)",
        display: "flex", alignItems: "center",
        justifyContent: "center", zIndex: 3000,
        padding: 16
      }}>
        <div style={{
          background: "white", borderRadius: 12,
          maxWidth: 480, width: "100%",
          maxHeight: "90vh", display: "flex",
          flexDirection: "column",
          boxShadow: "0 8px 40px rgba(0,0,0,0.3)"
        }}>
          <div style={{
            display: "flex", justifyContent: "space-between",
            alignItems: "center", padding: "14px 18px",
            borderBottom: "1px solid #eee"
          }}>
            <span style={{ fontWeight: 600, fontSize: 15 }}>
              🖨️ पावती पूर्वावलोकन
            </span>
            <button
              onClick={() => setShowReceipt(false)}
              style={{
                background: "none", border: "none",
                fontSize: 20, cursor: "pointer", color: "#666"
              }}
            >✕</button>
          </div>

          <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
            <iframe
              srcDoc={receiptHtml}
              style={{
                width: "100%", height: 500,
                border: "1px solid #eee", borderRadius: 8
              }}
              title="पावती"
            />
          </div>

          <div style={{
            padding: "12px 18px",
            borderTop: "1px solid #eee",
            display: "flex", gap: 10
          }}>
            <button
              onClick={handlePrint}
              style={{
                flex: 1, padding: "12px",
                background: "#1B5E20", color: "white",
                border: "none", borderRadius: 8,
                cursor: "pointer", fontSize: 14,
                fontWeight: 500
              }}
            >
              🖨️ प्रिंट करा
            </button>
            <button
              onClick={() => setShowReceipt(false)}
              style={{
                padding: "12px 20px",
                background: "#f5f5f5",
                border: "1px solid #ddd", borderRadius: 8,
                cursor: "pointer", fontSize: 14
              }}
            >
              बंद करा
            </button>
          </div>
        </div>
      </div>
    )}
  </div>;
}
