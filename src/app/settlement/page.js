"use client";
import { useRef, useState } from "react";
import { fmtMoney, todayDate } from "@/lib/format";
import { Toast, useToast } from "@/components/ui";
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
    const correct = result?.value || "0000";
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

        <div style={{ display: "flex", gap: 10, justifyContent: "center",
          marginBottom: 16 }}>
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
  const { message, show } = useToast();
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState([]);
  const [person, setPerson] = useState(null);
  const [fromDate, setFromDate] = useState(`${todayDate().slice(0, 8)}01`);
  const [toDate, setToDate] = useState(todayDate());
  const [paid, setPaid] = useState("");
  const [preview, setPreview] = useState(null);

  const lookup = async (v) => {
    setQ(v);
    setMatches((await api.call("persons:search", v)) || []);
  };
  const calculate = async () => {
    if (!person) return;
    setPreview(await api.call("settlement:preview", { personId: person.custom_id, fromDate, toDate }));
  };
  const save = async () => {
    const total = Number(preview.total_payable || 0);
    const paidAmount = Number(paid || 0);
    const remaining = Math.max(0, total - paidAmount);
    await api.call("settlement:save", {
      person_custom_id: person.custom_id, from_date: fromDate, to_date: toDate, ...preview, paid_amount: paidAmount, remaining_balance: remaining, settlement_date: todayDate()
    });
    show("यशस्वीरित्या जतन केले");
  };

  return (
    <PasswordGate>
      <div className="space-y-4">
        <Toast message={message} />
        <div className="card">
          <h2 className="text-xl font-semibold">हिशोब तयार करा</h2>
          <input className="input mt-2" placeholder="व्यक्ती शोधा" value={q} onChange={(e) => lookup(e.target.value)} />
          {!!matches.length && <div className="mt-2 border rounded-lg">{matches.map((m) => <button key={m.id} className="w-full text-left p-2" onClick={() => { setPerson(m); setMatches([]); setQ(`${m.custom_id} - ${m.name}`); }}>{m.custom_id} - {m.name}</button>)}</div>}
          <div className="grid grid-cols-2 gap-3 mt-3">
            <input className="input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <input className="input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <button className="btn mt-3" onClick={calculate}>हिशोब पाहा</button>
        </div>
        {preview && <div className="card space-y-2">
          <div>दूध एकूण: {fmtMoney(preview.milk_total)}</div>
          <div>खाद्य एकूण: {fmtMoney(preview.khad_total)}</div>
          <div>उधार एकूण: {fmtMoney(preview.udhaar_total)}</div>
          <div>मागील बाकी: {fmtMoney(preview.previous_balance)}</div>
          <div className="font-semibold">अंतिम फरक: {fmtMoney(preview.total_payable)}</div>
          <input className="input" placeholder="आज दिलेले ₹" value={paid} onChange={(e) => setPaid(e.target.value)} />
          <button className="btn" onClick={save}>हिशोब जतन करा</button>
          <button className="btn" onClick={async () => {
            const html = await api.call("receipt:html", {
              name: person?.name, id: person?.custom_id, from_date: fromDate, to_date: toDate, ...preview, paid_amount: Number(paid || 0), remaining_balance: Math.max(0, Number(preview.total_payable || 0) - Number(paid || 0)), status: Number(paid || 0) >= Number(preview.total_payable || 0) ? "clear" : "pending", receiptDate: todayDate(), udhaarList: []
            });
            const w = window.open("", "_blank");
            w.document.write(html);
            w.document.close();
            w.print();
          }}>पावती प्रिंट करा</button>
        </div>}
      </div>
    </PasswordGate>
  );
}
