"use client";
import { useEffect, useRef, useState } from "react";
import { DateInput, Toast, useToast } from "@/components/ui";
import { fmtDate, todayDate } from "@/lib/format";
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

function EditDeleteButtons({ onEdit, onDelete }) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  return (
    <div style={{ display: "flex", gap: 4 }}>
      <button
        type="button"
        onClick={onEdit}
        title="संपादन करा"
        style={{
          padding: "4px 8px",
          background: "#E3F2FD",
          color: "#1565C0",
          border: "1px solid #90CAF9",
          borderRadius: 6,
          cursor: "pointer",
          fontSize: 12,
          fontWeight: 500
        }}
      >
        ✏️ बदला
      </button>
      {!showDeleteConfirm ? (
        <button
          type="button"
          onClick={() => setShowDeleteConfirm(true)}
          title="हटवा"
          style={{
            padding: "4px 8px",
            background: "#FFEBEE",
            color: "#C62828",
            border: "1px solid #FFCDD2",
            borderRadius: 6,
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 500
          }}
        >
          🗑️ हटवा
        </button>
      ) : (
        <div style={{ display: "flex", gap: 4 }}>
          <button
            type="button"
            onClick={() => {
              onDelete();
              setShowDeleteConfirm(false);
            }}
            style={{
              padding: "4px 8px",
              background: "#C62828",
              color: "white",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 600
            }}
          >
            हो, हटवा
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(false)}
            style={{
              padding: "4px 8px",
              background: "#f5f5f5",
              border: "1px solid #ddd",
              borderRadius: 6,
              cursor: "pointer",
              fontSize: 11
            }}
          >
            नाही
          </button>
        </div>
      )}
    </div>
  );
}

const emptyForm = () => ({
  editId: null,
  person_custom_id: "",
  amount: "",
  entry_date: todayDate(),
  reason: ""
});

export default function UdhaarPage() {
  const { message, show: showToast } = useToast();
  const idRef = useRef(null);
  const [form, setForm] = useState(emptyForm());
  const [entries, setEntries] = useState([]);
  const [isEditing, setIsEditing] = useState(false);

  const loadEntries = async () => {
    const list = await api.call("udhaar:list");
    setEntries(list || []);
  };

  useEffect(() => {
    loadEntries();
  }, []);

  const clearForm = () => {
    setForm(emptyForm());
    setIsEditing(false);
  };

  const save = async () => {
    if (!form.person_custom_id || !form.amount) {
      showToast("⚠ व्यक्ती क्र. आणि रक्कम टाका");
      return;
    }

    const payload = {
      person_custom_id: Number(form.person_custom_id),
      amount: Number(form.amount),
      entry_date: form.entry_date,
      reason: form.reason
    };

    try {
      if (form.editId != null && form.editId !== "") {
        const result = await api.call("udhaar:update", {
          id: Number(form.editId),
          ...payload
        });
        if (result?.ok) {
          showToast("✓ नोंद अपडेट झाली");
          clearForm();
          await loadEntries();
          setTimeout(() => idRef.current?.focus(), 100);
        } else {
          showToast("⚠ अपडेट करता आले नाही");
        }
        return;
      }

      const result = await api.call("udhaar:add", payload);
      if (result?.ok) {
        showToast("✓ उधार नोंद जतन झाली");
        clearForm();
        await loadEntries();
        setTimeout(() => idRef.current?.focus(), 100);
      } else {
        showToast("⚠ जतन करता आले नाही");
      }
    } catch (e) {
      showToast(`⚠ Error: ${e.message}`);
    }
  };

  return (
    <PasswordGate>
      <div className="space-y-4">
        <Toast message={message} />

        {isEditing ? (
          <div
            className="card"
            style={{
              background: "#E3F2FD",
              padding: "8px 12px",
              fontSize: 13,
              color: "#1565C0",
              fontWeight: 500
            }}
          >
            ✏️ नोंद संपादन होत आहे — बदल करा आणि &quot;अपडेट करा&quot; दाबा
          </div>
        ) : null}

        <div className="card grid grid-cols-5 gap-3">
          <input
            ref={idRef}
            className="input"
            placeholder="व्यक्ती क्र."
            value={form.person_custom_id}
            onChange={(e) =>
              setForm({ ...form, person_custom_id: e.target.value.replace(/\D/g, "") })
            }
          />
          <input
            className="input"
            placeholder="रक्कम"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
          <DateInput
            value={form.entry_date}
            onChange={(entry_date) => setForm({ ...form, entry_date })}
          />
          <input
            className="input"
            placeholder="कारण"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
          />
          <button className="btn" onClick={save}>
            {isEditing ? "अपडेट करा" : "जतन करा"}
          </button>
        </div>

        {isEditing && (
          <button
            type="button"
            onClick={clearForm}
            style={{
              width: "100%",
              maxWidth: 200,
              padding: "10px",
              background: "#f5f5f5",
              border: "1px solid #ddd",
              borderRadius: 8,
              cursor: "pointer",
              fontSize: 13
            }}
          >
            रद्द करा
          </button>
        )}

        <div className="card">
          <h3 className="font-semibold mb-2">बाकी उधार यादी</h3>
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>क्र.</th>
                <th>नाव</th>
                <th>रक्कम</th>
                <th>दिनांक</th>
                <th>कारण</th>
                <th>कृती</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      textAlign: "center",
                      padding: 20,
                      color: "#aaa",
                      fontSize: 13
                    }}
                  >
                    सध्या कोणताही उधार नाही
                  </td>
                </tr>
              ) : (
                entries.map((row, i) => (
                  <tr
                    key={row.id || i}
                    style={{
                      background: "#FFEBEE",
                      borderLeft: "3px solid #F44336"
                    }}
                  >
                    <td style={{ padding: "8px 10px" }}>{row.person_custom_id}</td>
                    <td style={{ padding: "8px 10px" }}>{row.person_name || "—"}</td>
                    <td
                      style={{
                        padding: "8px 10px",
                        color: "#C62828",
                        fontWeight: 600
                      }}
                    >
                      ₹{Number(row.amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td style={{ padding: "8px 10px" }}>{fmtDate(row.entry_date)}</td>
                    <td style={{ padding: "8px 10px", color: "#666", fontSize: 12 }}>
                      {row.reason || "—"}
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      <EditDeleteButtons
                        onEdit={() => {
                          setForm({
                            editId: Number(row.id),
                            person_custom_id: String(row.person_custom_id),
                            amount: String(row.amount),
                            entry_date: row.entry_date,
                            reason: row.reason || ""
                          });
                          setIsEditing(true);
                          setTimeout(() => idRef.current?.focus(), 100);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        onDelete={async () => {
                          await api.call("udhaar:delete", row.id);
                          showToast("✓ उधार नोंद हटवली");
                          await loadEntries();
                        }}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PasswordGate>
  );
}
