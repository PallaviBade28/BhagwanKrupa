"use client";
import { useEffect, useRef, useState } from "react";
import { Toast, useToast } from "@/components/ui";
import { todayDate } from "@/lib/format";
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

const rowStyle = (type) => {
  if (type === "milk") return { background: "#E8F5E9" };
  if (type === "khad") return { background: "#FFEBEE" };
  if (type === "udhaar") return { background: "#FFEBEE" };
  if (type === "hamali") return { background: "#FFF3E0" };
  return {};
};

export default function UdhaarPage() {
  const { message, show } = useToast();
  const [form, setForm] = useState({ person_custom_id: "", amount: "", entry_date: todayDate(), reason: "" });
  const [rows, setRows] = useState([]);
  const load = async () => {
    const all = await api.call("persons:all");
    const unsettled = [];
    for (const p of all) {
      const ledger = await api.call("person:ledger", { personId: p.custom_id, fromDate: "2000-01-01", toDate: todayDate() });
      ledger.udhaar.filter((u) => !u.is_settled).forEach((u) => unsettled.push({ ...u, name: p.name, custom_id: p.custom_id }));
    }
    setRows(unsettled);
  };
  useEffect(() => { load(); }, []);
  const save = async () => {
    await api.call("udhaar:add", { ...form, person_custom_id: Number(form.person_custom_id), amount: Number(form.amount) });
    show("यशस्वीरित्या जतन केले");
    setForm({ person_custom_id: "", amount: "", entry_date: todayDate(), reason: "" });
    load();
  };
  return (
    <PasswordGate>
      <div className="space-y-4">
        <Toast message={message} />
        <div className="card grid grid-cols-5 gap-3">
          <input className="input" placeholder="व्यक्ती क्र." value={form.person_custom_id} onChange={(e) => setForm({ ...form, person_custom_id: e.target.value.replace(/\D/g, "") })} />
          <input className="input" placeholder="रक्कम" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <input className="input" type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} />
          <input className="input" placeholder="कारण" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <button className="btn" onClick={save}>जतन करा</button>
        </div>
        <div className="card">
          <h3 className="font-semibold mb-2">बाकी उधार यादी</h3>
          <table className="w-full text-sm"><thead><tr><th>क्र.</th><th>नाव</th><th>रक्कम</th><th>दिनांक</th><th>कारण</th></tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={r.id + "-" + i} style={{ ...rowStyle("udhaar"), borderLeft: "4px solid #F44336" }}>
                <td>{r.custom_id}</td><td>{r.name}</td><td>{r.amount}</td><td>{r.entry_date}</td><td>{r.reason}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </PasswordGate>
  );
}
