"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtMoney, todayDate } from "@/lib/format";
import { Toast, useToast } from "@/components/ui";
import api from "@/lib/api";

const rowStyle = (type) => {
  if (type === "milk") return { background: "#E8F5E9" };
  if (type === "khad") return { background: "#FFEBEE" };
  if (type === "udhaar") return { background: "#FFEBEE" };
  if (type === "hamali") return { background: "#FFF3E0" };
  return {};
};

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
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
      <div>कालावधी: ${from_date} ते ${to_date}</div>
      <div class="line"></div>
      <div class="row"><span>दिलेली रक्कम:</span><span>₹${Number(paid_amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
      <div class="line"></div>
      <div class="ok">स्थिती: ${status}</div>
    </body>
  </html>
  `;
}

export default function MilkEntryPage() {
  const { message, show } = useToast();
  const idRef = useRef(null);
  const [personName, setPersonName] = useState("");
  const [rows, setRows] = useState([]);
  const [receiptData, setReceiptData] = useState(null);

  const [form, setForm] = useState({
    person_custom_id: "",
    from_date: firstOfMonth(),
    to_date: todayDate(),
    paid_amount: "",
    is_paid: true
  });

  const load = () => api.call("today:tables").then((r) => setRows(r?.milk || []));
  useEffect(() => { load(); idRef.current?.focus(); }, []);

  const onIdEnter = async (e) => {
    if (e.key !== "Enter") return;
    const list = await api.call("persons:search", form.person_custom_id);
    setPersonName(list?.[0]?.name || "व्यक्ती सापडली नाही");
  };

  const save = async () => {
    const payload = {
      person_custom_id: Number(form.person_custom_id),
      entry_date: todayDate(),
      from_date: form.from_date,
      to_date: form.to_date,
      paid_amount: Number(form.paid_amount || 0),
      is_paid: form.is_paid ? 1 : 0
    };
    await api.call("milk:add", payload);
    show("यशस्वीरित्या जतन केले");
    setReceiptData({ ...payload, name: personName || "-", id: payload.person_custom_id });
    setForm({ person_custom_id: "", from_date: firstOfMonth(), to_date: todayDate(), paid_amount: "", is_paid: true });
    setPersonName("");
    idRef.current?.focus();
    load();
  };

  const todaysPayments = useMemo(() => rows.filter((r) => r.paid_amount !== undefined || r.from_date || r.to_date), [rows]);
  const totalPaid = todaysPayments.reduce((a, r) => a + Number(r.paid_amount || 0), 0);

  return (
    <div className="grid grid-cols-2 gap-4">
      <Toast message={message} />
      <div className="card space-y-3">
        <h2 className="text-xl font-semibold">दूध पगार नोंद</h2>
        <input
          ref={idRef}
          className="input"
          placeholder="व्यक्ती क्र."
          value={form.person_custom_id}
          onKeyDown={onIdEnter}
          onChange={(e) => setForm({ ...form, person_custom_id: e.target.value.replace(/\D/g, "") })}
        />
        <div className="text-sm">{personName || "नाव"}</div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-textSecondary">पासून तारीख</label>
            <input className="input" type="date" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} />
          </div>
          <div>
            <label className="text-sm text-textSecondary">पर्यंत तारीख</label>
            <input className="input" type="date" value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} />
          </div>
        </div>

        <div>
          <label className="text-sm text-textSecondary">दिलेली रक्कम ₹</label>
          <input className="input" value={form.paid_amount} onChange={(e) => setForm({ ...form, paid_amount: e.target.value })} />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!form.is_paid} onChange={(e) => setForm({ ...form, is_paid: e.target.checked })} />
          पगार झाला
        </label>

        <button className="btn w-full" onClick={save}>जतन करा</button>

        {receiptData && (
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
            </tr>
          </thead>
          <tbody>
            {todaysPayments.map((r, i) => (
              <tr key={r.id || i} style={{ ...rowStyle("milk"), borderLeft: "4px solid #4CAF50" }}>
                <td>{r.person_custom_id}</td>
                <td>{r.name}</td>
                <td>{r.from_date || "-"} ते {r.to_date || "-"}</td>
                <td>{fmtMoney(r.paid_amount || 0)}</td>
                <td>{Number(r.is_paid) ? "✅ पगार झाला" : "⏳ प्रलंबित"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 font-semibold">आज एकूण दिलेले: {fmtMoney(totalPaid)}</div>
      </div>
    </div>
  );
}
