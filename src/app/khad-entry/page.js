"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Toast, useToast } from "@/components/ui";
import { fmtMoney, todayDate } from "@/lib/format";
import api from "@/lib/api";
import { useRouter } from "next/navigation";

const rowStyle = (type) => {
  if (type === "milk") return { background: "#E8F5E9" };
  if (type === "khad") return { background: "#FFEBEE" };
  if (type === "udhaar") return { background: "#FFEBEE" };
  if (type === "hamali") return { background: "#FFF3E0" };
  return {};
};

export default function KhadEntryPage() {
  const idRef = useRef(null);
  const router = useRouter();
  const [cats, setCats] = useState([]);
  const [rows, setRows] = useState([]);
  const [personName, setPersonName] = useState("");
  const [hamaliOn, setHamaliOn] = useState(false);
  const [form, setForm] = useState({ person_custom_id: "", entry_date: todayDate(), category_id: "", bories: "", rate: "" });
  const [lowStockAlert, setLowStockAlert] = useState(null);
  const [stockWarning, setStockWarning] = useState(null);
  const [rateInfo, setRateInfo] = useState("");
  const { message, show } = useToast();
  const subcats = useMemo(() => cats.filter((c) => String(c.id) === String(form.category_id)), [cats, form.category_id]);
  const load = () => api.call("today:tables").then((r) => setRows(r?.khad || []));
  useEffect(() => {
    api.call("khad:category:list").then((res) => setCats(res || []));
    load();
    idRef.current?.focus();
  }, []);
  const onIdEnter = async (e) => {
    if (e.key !== "Enter") return;
    const list = await api.call("persons:search", form.person_custom_id);
    setPersonName(list[0]?.name || "व्यक्ती सापडली नाही");
  };
  const handleCategoryChange = async (categoryId) => {
    setForm((prev) => ({ ...prev, category_id: categoryId }));
    if (!categoryId) return;
    const rateResult = await api.call("khad:rate", Number(categoryId));
    if (rateResult?.rate_per_bori) {
      setForm((prev) => ({
        ...prev,
        category_id: categoryId,
        rate: rateResult.rate_per_bori
      }));
      setRateInfo(`दर आपोआप भरला: ₹${rateResult.rate_per_bori}/बोरी`);
    }
  };

  const checkStockAvailability = async (categoryId, requestedBories) => {
    const stockList = await api.call("stock:list");
    if (!stockList || stockList.length === 0) return { available: 999, sufficient: true };
    const categoryStock = stockList.filter((s) => s.category_id === Number(categoryId));
    const totalAvailable = categoryStock.reduce((sum, s) => sum + (s.remaining_bories || 0), 0);
    return {
      available: totalAvailable,
      sufficient: requestedBories <= totalAvailable
    };
  };

  const doActualSave = async () => {
    const b = Number(form.bories || 0);
    const hamaliCharges = hamaliOn ? b * 5 : 0;
    const result = await api.call("khad:add", {
      ...form,
      person_custom_id: Number(form.person_custom_id),
      category_id: Number(form.category_id),
      bories: b,
      rate: Number(form.rate),
      hamali_charges: hamaliCharges
    });
    if (result?.ok || result?.success) {
      show("यशस्वीरित्या जतन केले");
      if (result?.low_stock_alert) {
        setLowStockAlert({
          item: `${result.category_name} — ${result.subcategory_name}`,
          remaining: result.remaining_bories
        });
      } else {
        clearAfterSave();
      }
      load();
    }
  };

  const handleSave = async () => {
    const requested = Number(form.bories || 0);
    const stock = await checkStockAvailability(form.category_id, requested);
    if (!stock.sufficient) {
      const selected = cats.find((c) => String(c.id) === String(form.category_id));
      setStockWarning({
        requested,
        available: stock.available,
        categoryName: selected ? `${selected.category_name} — ${selected.subcategory_name}` : "हे खाद्य"
      });
      return;
    }
    await doActualSave();
  };
  const clearAfterSave = () => {
    setForm({ person_custom_id: "", entry_date: todayDate(), category_id: "", bories: "", rate: "" });
    setHamaliOn(false);
    setPersonName("");
    setRateInfo("");
    idRef.current?.focus();
  };
  const bories = Number(form.bories || 0);
  const rate = Number(form.rate || 0);
  const hamaliCharges = hamaliOn ? bories * 5 : 0;
  const total = bories * rate + hamaliCharges;
  return <div className="grid grid-cols-2 gap-4">
    <Toast message={message} />
    {lowStockAlert && (
      <LowStockModal
        item={lowStockAlert.item}
        remaining={lowStockAlert.remaining}
        onClose={() => { setLowStockAlert(null); clearAfterSave(); }}
        onViewStock={() => { setLowStockAlert(null); router.push("/stock"); }}
      />
    )}
    {stockWarning && (
      <div style={{
        position: "fixed", inset: 0,
        background: "rgba(0,0,0,0.55)",
        display: "flex", alignItems: "center",
        justifyContent: "center", zIndex: 2000
      }}>
        <div style={{
          background: "white", borderRadius: 14,
          padding: 28, maxWidth: 360, width: "90%",
          borderLeft: "5px solid #E65100",
          boxShadow: "0 8px 32px rgba(0,0,0,0.2)"
        }}>
          <div style={{ fontSize: 38, textAlign: "center" }}>⚠️</div>
          <h3 style={{
            color: "#E65100", textAlign: "center",
            margin: "8px 0 4px", fontSize: 17
          }}>
            स्टॉक कमी आहे!
          </h3>

          <div style={{
            background: "#FFF3E0", borderRadius: 8,
            padding: "12px 14px", margin: "12px 0",
            fontSize: 14, lineHeight: 1.7
          }}>
            <div>
              <span style={{ color: "#666" }}>तुम्ही मागितले: </span>
              <strong style={{ color: "#C62828" }}>
                {stockWarning.requested} बोऱ्या
              </strong>
            </div>
            <div>
              <span style={{ color: "#666" }}>शिल्लक आहे: </span>
              <strong style={{ color: "#2E7D32" }}>
                {stockWarning.available} बोऱ्या
              </strong>
            </div>
            <div style={{
              marginTop: 6, color: "#E65100", fontWeight: 500
            }}>
              जास्तीत जास्त {stockWarning.available} बोऱ्याच देता येतील
            </div>
          </div>

          <p style={{
            fontSize: 13, color: "#555", textAlign: "center",
            marginBottom: 16
          }}>
            {stockWarning.available} बोऱ्या देऊन पुढे जायचे का?
          </p>

          <div style={{ display: "flex", gap: 10 }}>
            <button
              onClick={() => {
                setForm((prev) => ({
                  ...prev,
                  bories: String(stockWarning.available)
                }));
                setStockWarning(null);
                setTimeout(() => doActualSave(), 100);
              }}
              style={{
                flex: 1, padding: "11px",
                background: "#E65100", color: "white",
                border: "none", borderRadius: 8,
                cursor: "pointer", fontSize: 13, fontWeight: 500
              }}
            >
              हो, {stockWarning.available} बोऱ्या द्या
            </button>
            <button
              onClick={() => setStockWarning(null)}
              style={{
                flex: 1, padding: "11px",
                background: "#f5f5f5",
                border: "1px solid #ddd", borderRadius: 8,
                cursor: "pointer", fontSize: 13
              }}
            >
              रद्द करा
            </button>
          </div>
        </div>
      </div>
    )}
    <div className="card space-y-3">
      <h2 className="text-xl font-semibold">पशुखाद्य नोंद</h2>
      <input ref={idRef} className="input" placeholder="व्यक्ती क्र." value={form.person_custom_id} onKeyDown={onIdEnter} onChange={(e) => setForm({ ...form, person_custom_id: e.target.value.replace(/\D/g, "") })} />
      <div className="text-sm">{personName || "नाव"}</div>
      <input className="input" type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} />
      <select className="input" value={form.category_id} onChange={(e) => handleCategoryChange(e.target.value)}><option value="">श्रेणी निवडा</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.category_name} - {c.subcategory_name}</option>)}</select>
      <div className="text-xs text-textSecondary">{subcats[0]?.subcategory_name || ""}</div>
      <HamaliToggle value={hamaliOn} onChange={setHamaliOn} />
      <input className="input" placeholder="बोऱ्या" value={form.bories} onChange={(e) => setForm({ ...form, bories: e.target.value.replace(/\D/g, "") })} />
      <input className="input" placeholder="दर ₹/बोरी" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
      {rateInfo && (
        <div style={{
          fontSize: 11, color: "#2E7D32",
          marginTop: 3, fontStyle: "italic"
        }}>
          ℹ {rateInfo}
        </div>
      )}
      <div className="text-2xl font-semibold text-dueRed">{fmtMoney(total)}</div>
      {hamaliOn && <div className="text-sm text-warnAmber">हमाली: {fmtMoney(hamaliCharges)} ({bories} बोऱ्या × ₹5)</div>}
      <button className="btn w-full" onClick={handleSave}>जतन करा</button>
    </div>
    <div className="card">
      <h3 className="font-semibold mb-2">आजची खाद्य नोंद</h3>
      <table className="w-full text-sm"><thead><tr><th>क्र.</th><th>नाव</th><th>बोऱ्या</th><th>दर</th><th>रक्कम</th></tr></thead><tbody>
        {rows.map((r, i) => {
          const rowTotal = Number(r.amount || 0) + Number(r.hamali_charges || 0);
          const hasHamali = Number(r.hamali_charges || 0) > 0;
          return (
            <tr
              key={r.id}
              style={{ ...rowStyle("khad"), borderLeft: "4px solid #F44336" }}
            >
              <td>{r.person_custom_id}</td>
              <td>
                <div>{r.name}</div>
                {hasHamali && <div style={{ color: "#E65100", fontSize: 12 }}>हमाली: ₹{Number(r.hamali_charges || 0).toFixed(2)}</div>}
              </td>
              <td>{r.bories}</td>
              <td>{r.rate}</td>
              <td>{rowTotal.toFixed(2)}</td>
            </tr>
          );
        })}
      </tbody></table>
    </div>
  </div>;
}

const LowStockModal = ({ item, remaining, onClose, onViewStock }) => (
  <div style={{
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: 1000
  }}>
    <div style={{
      background: "white", borderRadius: 12, padding: 24, maxWidth: 360,
      borderLeft: "5px solid #C62828", boxShadow: "0 8px 32px rgba(0,0,0,0.2)"
    }}>
      <div style={{ fontSize: 36, textAlign: "center" }}>⚠️</div>
      <h3 style={{ color: "#C62828", textAlign: "center", margin: "8px 0" }}>
        स्टॉक कमी झाला!
      </h3>
      <p style={{ textAlign: "center", fontSize: 15, color: "#333" }}>
        <strong>{item}</strong>
      </p>
      <p style={{ textAlign: "center", fontSize: 14, color: "#666" }}>
        फक्त <strong style={{ color: "#C62828", fontSize: 18 }}>
          {remaining}</strong> बोऱ्या शिल्लक आहेत
      </p>
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button onClick={onViewStock} style={{
          flex: 1, padding: "10px", background: "#C62828",
          color: "white", border: "none", borderRadius: 8,
          cursor: "pointer", fontSize: 13
        }}>माल साठा पाहा</button>
        <button onClick={onClose} style={{
          flex: 1, padding: "10px", background: "#f5f5f5",
          border: "1px solid #ddd", borderRadius: 8,
          cursor: "pointer", fontSize: 13
        }}>ठीक आहे</button>
      </div>
    </div>
  </div>
);

function HamaliToggle({ value, onChange }) {
  return (
    <div className="flex items-center justify-between border border-borderSoft rounded-lg px-3 h-12 bg-white">
      <div className="text-sm">हमाली आहे का?</div>
      <div className="flex items-center gap-2">
        <button
          className={`h-8 px-3 rounded-full border ${value ? "bg-white" : "bg-warnAmber text-white border-warnAmber"}`}
          onClick={() => onChange(false)}
          type="button"
        >
          NO ●─────
        </button>
        <button
          className={`h-8 px-3 rounded-full border ${value ? "bg-warnAmber text-white border-warnAmber" : "bg-white"}`}
          onClick={() => onChange(true)}
          type="button"
        >
          ─────● YES
        </button>
      </div>
    </div>
  );
}
