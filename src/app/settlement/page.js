"use client";
import { useRef, useState } from "react";
import { fmtDate, fmtDateRange, todayDate } from "@/lib/format";
import { DateInput, Toast, useToast } from "@/components/ui";
import api from "@/lib/api";

function PasswordGate({ children }) {
  const [entered, setEntered] = useState(false);
  const [pin, setPin] = useState(["", "", "", ""]);
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [locked, setLocked] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);
  const refs = [useRef(), useRef(), useRef(), useRef()];

  const handleDigit = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const newPin = [...pin];
    newPin[index] = value;
    setPin(newPin);
    if (value && index < 3) refs[index + 1].current?.focus();
  };

  const handleVerify = async () => {
    if (locked) return;
    const enteredPin = pin.join("");
    if (enteredPin.length < 4) {
      setError("4 अंक टाका");
      return;
    }
    const result = await api.call("settings:getPassword");
    const correct = result?.value || "2805";
    if (enteredPin === correct) {
      setEntered(true);
      setError("");
    } else {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      setPin(["", "", "", ""]);
      refs[0].current?.focus();
      if (newAttempts >= 3) {
        setLocked(true);
        setLockSeconds(30);
        setError("");
        const interval = setInterval(() => {
          setLockSeconds((s) => {
            if (s <= 1) {
              clearInterval(interval);
              setLocked(false);
              setAttempts(0);
              return 0;
            }
            return s - 1;
          });
        }, 1000);
      } else {
        setError(`चुकीचा पासवर्ड — ${3 - newAttempts} प्रयत्न शिल्लक`);
      }
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Enter") handleVerify();
    if (e.key === "Backspace" && !pin[index] && index > 0) {
      refs[index - 1].current?.focus();
    }
  };

  if (entered) return children;

  return (
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "center",
      minHeight: "60vh"
    }}>
      <div style={{
        background: "white", borderRadius: 16, padding: 32,
        boxShadow: "0 4px 24px rgba(0,0,0,0.12)",
        textAlign: "center", minWidth: 280
      }}>
        <div style={{ fontSize: 40, marginBottom: 8 }}>🔒</div>
        <h3 style={{ color: "#1B5E20", marginBottom: 4, fontSize: 16 }}>
          मालक प्रवेश आवश्यक
        </h3>
        <p style={{ color: "#888", fontSize: 12, marginBottom: 20 }}>
          4 अंकी पासवर्ड टाका
        </p>

        <div style={{ display: "flex", gap: 10, justifyContent: "center", marginBottom: 16 }}>
          {pin.map((digit, i) => (
            <input
              key={i}
              ref={refs[i]}
              type="password"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigit(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              disabled={locked}
              style={{
                width: 48, height: 56, textAlign: "center",
                fontSize: 22, fontWeight: "bold",
                border: `2px solid ${error ? "#F44336" : "#C8E6C9"}`,
                borderRadius: 10, outline: "none",
                background: locked ? "#f5f5f5" : "white"
              }}
            />
          ))}
        </div>

        {locked ? (
          <p style={{ color: "#E65100", fontSize: 13, marginBottom: 12 }}>
            ⏳ {lockSeconds} सेकंद थांबा...
          </p>
        ) : error ? (
          <p style={{ color: "#F44336", fontSize: 13, marginBottom: 12 }}>
            {error}
          </p>
        ) : (
          <div style={{ height: 28 }} />
        )}

        <button
          onClick={handleVerify}
          disabled={locked}
          style={{
            width: "100%", padding: "12px",
            background: locked ? "#ccc" : "#1B5E20",
            color: "white", border: "none", borderRadius: 10,
            fontSize: 15, cursor: locked ? "not-allowed" : "pointer",
            fontWeight: 500
          }}
        >
          प्रवेश करा
        </button>
      </div>
    </div>
  );
}

export default function SettlementPage() {
  const { message, show: showToast } = useToast();
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState([]);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [fromDate, setFromDate] = useState(`${todayDate().slice(0, 8)}01`);
  const [toDate, setToDate] = useState(todayDate());
  const [paidAmount, setPaidAmount] = useState("");
  const [remainingBalance, setRemainingBalance] = useState(0);
  const [calcData, setCalcData] = useState(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [kayamBaki, setKayamBakiAmount] = useState(0);
  const [kayamBakiReason, setKayamBakiReason] = useState("");
  const [showKayamForm, setShowKayamForm] = useState(false);
  const [newKayamAmount, setNewKayamAmount] = useState("");
  const [newKayamReason, setNewKayamReason] = useState("");

  const loadKayamBaki = async (personId) => {
    try {
      const data = await api.call("kayambaki:get", personId);
      setKayamBakiAmount(data?.amount || 0);
      setKayamBakiReason(data?.reason || "");
    } catch (e) {
      setKayamBakiAmount(0);
      setKayamBakiReason("");
    }
  };

  const lookup = async (v) => {
    setQ(v);
    setMatches((await api.call("persons:search", v)) || []);
  };

  const handleCalculate = async () => {
    if (!selectedPerson || !fromDate || !toDate) {
      showToast("⚠ व्यक्ती आणि तारीख निवडा");
      return;
    }

    setCalcLoading(true);
    const result = await api.call("settlement:calculate", {
      person_custom_id: selectedPerson.custom_id,
      from_date: fromDate,
      to_date: toDate
    });
    setCalcLoading(false);

    if (result) {
      setCalcData(result);
      const suggested = Math.max(0, result.total_payable);
      setPaidAmount(String(suggested));
      setRemainingBalance(result.total_payable - suggested);
    }
  };

  const handlePrintReceipt = async () => {
    if (!calcData || !selectedPerson) return;

    const paid = Number(paidAmount) || 0;
    const remaining = calcData.total_payable - paid;

    const html = await api.call("receipt:html", {
      name: selectedPerson.name,
      id: selectedPerson.custom_id,
      from_date: fromDate,
      to_date: toDate,
      milk_total: calcData.milk_total,
      khad_total: calcData.khad_total,
      udhaar_total: calcData.udhaar_total,
      previous_balance: calcData.previous_balance,
      kayam_baki: calcData.kayam_baki || 0,
      kayam_baki_reason: calcData.kayam_baki_reason || "",
      total_payable: calcData.total_payable,
      paid_amount: paid,
      remaining_balance: Math.max(0, remaining),
      status: remaining <= 0 ? "clear" : "pending",
      receiptDate: todayDate(),
      udhaar_list: calcData.udhaar_list || [],
      milk_list: calcData.milk_list || []
    });

    let receiptHtml = html;
    if ((calcData?.kayam_baki || 0) > 0 && receiptHtml) {
      const kayamBlock = `
  <div style="
    background:#FCE4EC;
    border-left:3px solid #E91E63;
    padding:6px 8px;
    margin:4px 0;
  ">
    <div style="
      display:flex;
      justify-content:space-between;
      font-size:13px;
    ">
      <span style="color:#880E4F;font-weight:600;">
        🔴 कायमबाकी
        ${calcData?.kayam_baki_reason
          ? `<span style="font-size:11px;color:#888;">
            (${calcData.kayam_baki_reason})
          </span>` : ""}
      </span>
      <span style="color:#880E4F;font-weight:700;">
        -₹${Number(calcData?.kayam_baki || 0).toLocaleString("en-IN")}
      </span>
    </div>
  </div>`;
      const marker = '<div class="divider"></div>';
      const idx = receiptHtml.indexOf(marker);
      if (idx !== -1) {
        receiptHtml = receiptHtml.slice(0, idx) + kayamBlock + receiptHtml.slice(idx);
      } else {
        receiptHtml = receiptHtml.replace("</body>", `${kayamBlock}</body>`);
      }
    }

    const w = window.open("", "_blank", "width=420,height=700");
    w.document.write(receiptHtml);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 600);
  };

  const handleSaveSettlement = async () => {
    if (!calcData || !paidAmount || !selectedPerson) return;

    const paid = Number(paidAmount);
    const remaining = calcData.total_payable - paid;

    const result = await api.call("settlement:save", {
      person_custom_id: selectedPerson.custom_id,
      from_date: fromDate,
      to_date: toDate,
      milk_total: calcData.milk_total,
      khad_total: calcData.khad_total,
      udhaar_total: calcData.udhaar_total,
      previous_balance: calcData.previous_balance,
      total_payable: calcData.total_payable,
      paid_amount: paid,
      remaining_balance: Math.max(0, remaining)
    });

    if (result?.ok) {
      showToast(
        result.status === "clear"
          ? "✅ हिशोब क्लिअर झाला!"
          : `⚠ हिशोब जतन झाला — ₹${Math.abs(remaining).toLocaleString("en-IN")} बाकी`
      );
      await handlePrintReceipt();
    }
  };

  return (
    <PasswordGate>
      <div className="space-y-4">
        <Toast message={message} />
        <div className="card">
          <h2 className="text-xl font-semibold">हिशोब तयार करा</h2>
          <input
            className="input mt-2"
            placeholder="व्यक्ती शोधा"
            value={q}
            onChange={(e) => lookup(e.target.value)}
          />
          {!!matches.length && (
            <div className="mt-2 border rounded-lg">
              {matches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="w-full text-left p-2"
                  onClick={async () => {
                    setSelectedPerson(m);
                    setMatches([]);
                    setQ(`${m.custom_id} - ${m.name}`);
                    setCalcData(null);
                    await loadKayamBaki(m.custom_id);
                  }}
                >
                  {m.custom_id} - {m.name}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 mt-3">
            <DateInput value={fromDate} onChange={setFromDate} />
            <DateInput value={toDate} onChange={setToDate} />
          </div>
          <button
            type="button"
            className="btn mt-3"
            onClick={handleCalculate}
            disabled={calcLoading}
          >
            {calcLoading ? "लोड होत आहे..." : "हिशोब पाहा"}
          </button>
        </div>

        {calcData && (
          <div
            style={{
              background: "white",
              borderRadius: 12,
              padding: 16,
              border: "1px solid #e5e7eb"
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 12,
                color: "#1B5E20"
              }}
            >
              हिशोब तपशील
            </div>

            {calcData.milk_list?.length > 0 && (
              <div
                style={{
                  background: "#E8F5E9",
                  borderRadius: 8,
                  padding: "10px 12px",
                  marginBottom: 10
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "#2E7D32",
                    marginBottom: 6
                  }}
                >
                  🥛 दूध पगार नोंदी:
                </div>
                {calcData.milk_list.map((m, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 12,
                      color: "#444",
                      padding: "2px 0"
                    }}
                  >
                    <span>
                      {fmtDateRange(m.from_date, m.to_date)}
                      {Number(m.is_paid) ? " ✓" : " ⏳"}
                    </span>
                    <span style={{ fontWeight: 500, color: "#2E7D32" }}>
                      ₹{Number(m.paid_amount).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {[
              {
                label: "🥛 दूध पगार (मिळणारे)",
                value: calcData.milk_total,
                color: "#2E7D32",
                sign: "+"
              },
              {
                label: "🌾 पशुखाद्य (द्यायचे)",
                value: calcData.khad_total,
                color: "#C62828",
                sign: "-"
              },
              {
                label: "💸 उधार (द्यायचे)",
                value: calcData.udhaar_total,
                color: "#C62828",
                sign: "-"
              },
              {
                label: "📄 मागील बाकी",
                value: calcData.previous_balance,
                color: "#C62828",
                sign: "-"
              }
            ].map((row, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "8px 0",
                  borderBottom: "1px solid #f0f0f0",
                  fontSize: 13
                }}
              >
                <span style={{ color: "#555" }}>{row.label}</span>
                <span
                  style={{
                    fontWeight: 500,
                    color: row.value > 0 ? row.color : "#aaa"
                  }}
                >
                  {row.value > 0
                    ? `${row.sign}₹${Number(row.value).toLocaleString("en-IN")}`
                    : "—"}
                </span>
              </div>
            ))}

            {(() => {
              const kayamAmt = calcData?.kayam_baki ?? kayamBaki;
              const kayamRsn = calcData?.kayam_baki_reason ?? kayamBakiReason;
              return (
                <>
                  <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 12px",
                    background: kayamAmt > 0 ? "#FCE4EC" : "#f9f9f9",
                    borderLeft: `4px solid ${kayamAmt > 0 ? "#E91E63" : "#ddd"}`,
                    borderRadius: "0 4px 4px 0",
                    marginBottom: 4
                  }}>
                    <div>
                      <span style={{
                        fontSize: 13,
                        color: kayamAmt > 0 ? "#880E4F" : "#999",
                        fontWeight: kayamAmt > 0 ? 600 : 400
                      }}>
                        🔴 कायमबाकी
                      </span>
                      {kayamRsn && (
                        <span style={{ fontSize: 11, color: "#888", marginLeft: 6 }}>
                          ({kayamRsn})
                        </span>
                      )}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{
                        color: kayamAmt > 0 ? "#880E4F" : "#aaa",
                        fontWeight: 600,
                        fontSize: 13
                      }}>
                        {kayamAmt > 0
                          ? `-₹${Number(kayamAmt).toLocaleString("en-IN")}`
                          : "—"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowKayamForm(!showKayamForm)}
                        style={{
                          padding: "2px 8px",
                          background: "#FCE4EC",
                          border: "1px solid #F48FB1",
                          borderRadius: 4,
                          cursor: "pointer",
                          fontSize: 11,
                          color: "#880E4F"
                        }}
                      >
                        {kayamAmt > 0 ? "बदला" : "+ जोडा"}
                      </button>
                    </div>
                  </div>

                  {showKayamForm && (
                    <div style={{
                      background: "#FCE4EC",
                      border: "1px solid #F48FB1",
                      borderRadius: 8,
                      padding: "12px 14px",
                      marginBottom: 12
                    }}>
                      <div style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: "#880E4F",
                        marginBottom: 6
                      }}>
                        🔴 कायमबाकी सेट करा
                      </div>
                      <div style={{ fontSize: 12, color: "#666", marginBottom: 8 }}>
                        प्रत्येक हिशोबात आपोआप वजा होणारी रक्कम
                        (उदा: जुनी थकबाकी, कर्ज हप्ता)
                      </div>
                      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 11, color: "#555", marginBottom: 3 }}>
                            रक्कम (₹)
                          </div>
                          <input
                            type="number"
                            value={newKayamAmount}
                            onChange={(e) => setNewKayamAmount(e.target.value)}
                            placeholder="0"
                            style={{
                              width: "100%",
                              padding: "8px",
                              border: "1px solid #F48FB1",
                              borderRadius: 6,
                              fontSize: 14,
                              fontWeight: 600
                            }}
                          />
                        </div>
                        <div style={{ flex: 2 }}>
                          <div style={{ fontSize: 11, color: "#555", marginBottom: 3 }}>
                            कारण
                          </div>
                          <input
                            type="text"
                            value={newKayamReason}
                            onChange={(e) => setNewKayamReason(e.target.value)}
                            placeholder="उदा: जुनी थकबाकी, कर्ज हप्ता"
                            style={{
                              width: "100%",
                              padding: "8px",
                              border: "1px solid #F48FB1",
                              borderRadius: 6,
                              fontSize: 13
                            }}
                          />
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          onClick={async () => {
                            const amt = Number(newKayamAmount) || 0;
                            await api.call("kayambaki:set", {
                              person_custom_id: selectedPerson.custom_id,
                              amount: amt,
                              reason: newKayamReason
                            });
                            setKayamBakiAmount(amt);
                            setKayamBakiReason(newKayamReason);
                            setShowKayamForm(false);
                            setNewKayamAmount("");
                            setNewKayamReason("");
                            if (calcData) {
                              await handleCalculate();
                            }
                          }}
                          style={{
                            padding: "8px 16px",
                            background: "#880E4F",
                            color: "white",
                            border: "none",
                            borderRadius: 6,
                            cursor: "pointer",
                            fontSize: 13,
                            fontWeight: 500
                          }}
                        >
                          जतन करा
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.call("kayambaki:set", {
                              person_custom_id: selectedPerson.custom_id,
                              amount: 0,
                              reason: ""
                            });
                            setKayamBakiAmount(0);
                            setKayamBakiReason("");
                            setShowKayamForm(false);
                            if (calcData) {
                              await handleCalculate();
                            }
                          }}
                          style={{
                            padding: "8px 16px",
                            background: "white",
                            border: "1px solid #ddd",
                            borderRadius: 6,
                            cursor: "pointer",
                            fontSize: 13
                          }}
                        >
                          काढा
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowKayamForm(false)}
                          style={{
                            padding: "8px 16px",
                            background: "#f5f5f5",
                            border: "1px solid #ddd",
                            borderRadius: 6,
                            cursor: "pointer",
                            fontSize: 13
                          }}
                        >
                          रद्द करा
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "12px 0 8px",
                fontSize: 15,
                fontWeight: 700,
                color: calcData.total_payable >= 0 ? "#1B5E20" : "#C62828"
              }}
            >
              <span>एकूण</span>
              <span>
                ₹{Math.abs(calcData.total_payable).toLocaleString("en-IN")}{" "}
                {calcData.total_payable >= 0
                  ? "मालकाने द्यायचे"
                  : "शेतकऱ्याने द्यायचे"}
              </span>
            </div>

            <div style={{ marginTop: 12 }}>
              <label style={{ fontSize: 12, color: "#555" }}>आज दिलेले (₹)</label>
              <input
                type="number"
                value={paidAmount}
                onChange={(e) => {
                  setPaidAmount(e.target.value);
                  const paid = Number(e.target.value);
                  setRemainingBalance(calcData.total_payable - paid);
                }}
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #C8E6C9",
                  borderRadius: 8,
                  fontSize: 15,
                  fontWeight: 600,
                  marginTop: 4
                }}
              />
            </div>

            {paidAmount && (
              <div
                style={{
                  marginTop: 10,
                  padding: "10px 14px",
                  borderRadius: 8,
                  background: remainingBalance <= 0 ? "#E8F5E9" : "#FFEBEE",
                  textAlign: "center",
                  fontSize: 13,
                  fontWeight: 600,
                  color: remainingBalance <= 0 ? "#1B5E20" : "#C62828"
                }}
              >
                {remainingBalance <= 0
                  ? "✅ हिशोब क्लिअर होईल"
                  : `⚠ ₹${Math.abs(remainingBalance).toLocaleString("en-IN")} बाकी राहील`}
              </div>
            )}

            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button
                type="button"
                onClick={handleSaveSettlement}
                style={{
                  flex: 1,
                  padding: "12px",
                  background: "#1B5E20",
                  color: "white",
                  border: "none",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: 14,
                  fontWeight: 500
                }}
              >
                💾 हिशोब जतन करा
              </button>
              <button
                type="button"
                onClick={handlePrintReceipt}
                style={{
                  flex: 1,
                  padding: "12px",
                  background: "#E3F2FD",
                  color: "#1565C0",
                  border: "1px solid #90CAF9",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: 14
                }}
              >
                🖨️ पावती प्रिंट करा
              </button>
            </div>
          </div>
        )}
      </div>
    </PasswordGate>
  );
}
