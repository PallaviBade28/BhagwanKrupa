"use client";
import { useEffect, useRef, useState } from "react";
import { fmtDate, fmtDateRange, firstOfMonth, todayDate } from "@/lib/format";
import { DateInput, Toast, useToast } from "@/components/ui";
import api from "@/lib/api";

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

function buildSalaryReceiptHtml({ name, id, from_date, to_date, paid_amount, is_paid }) {
  const status = is_paid ? "✅ पगार झाला" : "⏳ प्रलंबित";
  return `
  <html>
    <head>
      <meta charset="UTF-8" />
      <style>
        body { font-family: 'Noto Sans Devanagari', sans-serif; padding: 10px; width: 80mm; }
        .line { border-top: 1px solid #222; margin: 8px 0; }
        .row { display: flex; justify-content: space-between; margin: 3px 0; }
        .ok { background: #E8F5E9; padding: 6px; border-radius: 8px; }
        @media print { body { margin: 0; } }
      </style>
    </head>
    <body>
      <div style="text-align:center;font-weight:600;">पगार पावती</div>
      <div class="line"></div>
      <div class="row"><span>नाव: ${name}</span><span>क्र.: ${id}</span></div>
      <div>कालावधी: ${fmtDate(from_date)} ते ${fmtDate(to_date)}</div>
      <div class="line"></div>
      <div class="row"><span>दिलेली रक्कम:</span><span>₹${Number(paid_amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
      <div class="line"></div>
      <div class="ok">स्थिती: ${status}</div>
    </body>
  </html>
  `;
}

const emptyForm = () => ({
  editId: null,
  person_custom_id: "",
  from_date: firstOfMonth(),
  to_date: todayDate(),
  paid_amount: "",
  is_paid: true
});

export default function MilkEntryPage() {
  const { message, show: showToast } = useToast();
  const idRef = useRef(null);
  const [personName, setPersonName] = useState("");
  const [todayEntries, setTodayEntries] = useState([]);
  const [receiptData, setReceiptData] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(emptyForm());

  const loadTodayEntries = async () => {
    const today = todayDate();
    const entries = await api.call("milk:today", today);
    setTodayEntries(entries || []);
  };

  useEffect(() => {
    loadTodayEntries();
    idRef.current?.focus();
  }, []);

  const handleEdit = (row) => {
    setForm({
      editId: row.id,
      person_custom_id: String(row.person_custom_id),
      from_date: row.from_date || row.entry_date,
      to_date: row.to_date || row.entry_date,
      paid_amount: String(row.paid_amount ?? ""),
      is_paid: Number(row.is_paid) === 1
    });
    setPersonName(row.person_name || row.name || "");
    setIsEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onIdEnter = async (e) => {
    if (e.key !== "Enter") return;
    const list = await api.call("persons:search", form.person_custom_id);
    setPersonName(list?.[0]?.name || "व्यक्ती सापडली नाही");
  };

  const handleSave = async () => {
    if (isEditing && form.editId) {
      await api.call("milk:update", {
        id: form.editId,
        person_custom_id: Number(form.person_custom_id),
        from_date: form.from_date,
        to_date: form.to_date,
        paid_amount: Number(form.paid_amount || 0),
        is_paid: form.is_paid ? 1 : 0
      });
      showToast("✓ नोंद अपडेट झाली");
      setForm(emptyForm());
      setPersonName("");
      setIsEditing(false);
      await loadTodayEntries();
      setTimeout(() => idRef.current?.focus(), 100);
      return;
    }

    const personId = form.person_custom_id;
    const paidAmount = form.paid_amount;
    const fromDate = form.from_date;
    const toDate = form.to_date;
    const isPaid = form.is_paid;

    if (!personId || !personName || personName === "व्यक्ती सापडली नाही") {
      showToast("⚠ व्यक्ती क्र. टाका");
      return;
    }
    if (!paidAmount || Number(paidAmount) <= 0) {
      showToast("⚠ रक्कम टाका");
      return;
    }
    if (!fromDate || !toDate) {
      showToast("⚠ तारीख टाका");
      return;
    }

    const data = {
      person_custom_id: Number(personId),
      from_date: fromDate,
      to_date: toDate,
      paid_amount: Number(paidAmount),
      is_paid: isPaid ? 1 : 0
    };

    try {
      const result = await api.call("milk:add", data);

      if (result?.ok) {
        showToast(
          `✓ ${personName} — ₹${Number(paidAmount).toLocaleString("en-IN")} पगार नोंदवला`
        );
        setReceiptData({
          ...data,
          name: personName,
          id: data.person_custom_id
        });
        setForm(emptyForm());
        setPersonName("");
        await loadTodayEntries();
        setTimeout(() => idRef.current?.focus(), 100);
      } else {
        showToast("⚠ जतन करता आले नाही");
      }
    } catch (e) {
      showToast(`⚠ Error: ${e.message}`);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-4">
      <Toast message={message} />
      <div className="card space-y-3">
        <h2 className="text-xl font-semibold">दूध पगार नोंद</h2>

        {isEditing ? (
          <div
            style={{
              background: "#E3F2FD",
              padding: "8px 12px",
              borderRadius: 8,
              fontSize: 13,
              color: "#1565C0",
              fontWeight: 500
            }}
          >
            ✏️ नोंद संपादन होत आहे — बदल करा आणि &quot;अपडेट करा&quot; दाबा
          </div>
        ) : null}

        <input
          ref={idRef}
          className="input"
          placeholder="व्यक्ती क्र."
          value={form.person_custom_id}
          onKeyDown={onIdEnter}
          onChange={(e) =>
            setForm({ ...form, person_custom_id: e.target.value.replace(/\D/g, "") })
          }
        />
        <div className="text-sm">{personName || "नाव"}</div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-textSecondary">पासून तारीख</label>
            <DateInput
              value={form.from_date}
              onChange={(from_date) => setForm({ ...form, from_date })}
            />
          </div>
          <div>
            <label className="text-sm text-textSecondary">पर्यंत तारीख</label>
            <DateInput
              value={form.to_date}
              onChange={(to_date) => setForm({ ...form, to_date })}
            />
          </div>
        </div>

        <div>
          <label className="text-sm text-textSecondary">दिलेली रक्कम ₹</label>
          <input
            className="input"
            value={form.paid_amount}
            onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
          />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.is_paid}
            onChange={(e) => setForm({ ...form, is_paid: e.target.checked })}
          />
          पगार झाला
        </label>

        <button className="btn w-full" onClick={handleSave}>
          {isEditing ? "अपडेट करा" : "जतन करा"}
        </button>

        {isEditing && (
          <button
            type="button"
            onClick={() => {
              setForm(emptyForm());
              setPersonName("");
              setIsEditing(false);
            }}
            style={{
              width: "100%",
              padding: "10px",
              background: "#f5f5f5",
              border: "1px solid #ddd",
              borderRadius: 8,
              cursor: "pointer",
              fontSize: 13,
              marginTop: 6
            }}
          >
            रद्द करा
          </button>
        )}

        {receiptData && !isEditing && (
          <button
            className="h-11 px-4 rounded-lg border border-borderSoft bg-white w-full"
            onClick={() => {
              const html = buildSalaryReceiptHtml({
                name: receiptData.name,
                id: receiptData.id,
                from_date: receiptData.from_date,
                to_date: receiptData.to_date,
                paid_amount: receiptData.paid_amount,
                is_paid: receiptData.is_paid
              });
              const w = window.open("", "_blank");
              w.document.write(html);
              w.document.close();
              w.print();
            }}
          >
            पगार पावती
          </button>
        )}
      </div>

      <div className="card">
        <h3 className="font-semibold mb-2">आजची दूध पगार नोंद</h3>
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th>क्र.</th>
              <th>नाव</th>
              <th>कालावधी</th>
              <th>रक्कम</th>
              <th>स्थिती</th>
              <th>कृती</th>
            </tr>
          </thead>
          <tbody>
            {todayEntries.length === 0 ? (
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
                  आजच्या नोंदी नाहीत
                </td>
              </tr>
            ) : (
              todayEntries.map((row, i) => (
                <tr
                  key={row.id || i}
                  style={{
                    background: "#E8F5E9",
                    borderLeft: "3px solid #4CAF50"
                  }}
                >
                  <td style={{ padding: "8px 10px" }}>{row.person_custom_id}</td>
                  <td style={{ padding: "8px 10px" }}>{row.person_name || "—"}</td>
                  <td style={{ padding: "8px 10px" }}>
                    {fmtDateRange(row.from_date || row.entry_date, row.to_date || row.entry_date)}
                  </td>
                  <td
                    style={{
                      padding: "8px 10px",
                      color: "#2E7D32",
                      fontWeight: 600
                    }}
                  >
                    ₹{Number(row.paid_amount || 0).toLocaleString("en-IN")}
                  </td>
                  <td style={{ padding: "8px 10px" }}>
                    {Number(row.is_paid) ? "✅ पगार झाला" : "⏳ प्रलंबित"}
                  </td>
                  <td style={{ padding: "8px 10px" }}>
                    <EditDeleteButtons
                      onEdit={() => handleEdit(row)}
                      onDelete={async () => {
                        await api.call("milk:delete", row.id);
                        showToast("✓ नोंद हटवली");
                        await loadTodayEntries();
                      }}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "10px 12px",
            background: "#F1F8E9",
            borderTop: "2px solid #C8E6C9",
            fontWeight: 600,
            fontSize: 13
          }}
        >
          <span>आजच्या एकूण नोंदी: {todayEntries.length}</span>
          <span style={{ color: "#1B5E20" }}>
            एकूण रक्कम: ₹
            {todayEntries
              .reduce((s, r) => s + Number(r.paid_amount || 0), 0)
              .toLocaleString("en-IN")}
          </span>
        </div>
      </div>
    </div>
  );
}
