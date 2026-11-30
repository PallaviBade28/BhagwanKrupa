"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { DateInput, Toast, useToast } from "@/components/ui";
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

export default function KhadEntryPage() {
  const idRef = useRef(null);
  const router = useRouter();
  const [cats, setCats] = useState([]);
  const [todayEntries, setTodayEntries] = useState([]);
  const [personName, setPersonName] = useState("");
  const [hamaliOn, setHamaliOn] = useState(false);
  const [form, setForm] = useState({
    editId: null,
    person_custom_id: "",
    entry_date: todayDate(),
    category_id: "",
    bories: "",
    rate: ""
  });
  const [isEditing, setIsEditing] = useState(false);
  const [lowStockAlert, setLowStockAlert] = useState(null);
  const [stockWarning, setStockWarning] = useState(null);
  const [rateInfo, setRateInfo] = useState("");
  const { message, show: showToast } = useToast();
  const subcats = useMemo(() => cats.filter((c) => String(c.id) === String(form.category_id)), [cats, form.category_id]);

  const loadTodayEntries = async (date) => {
    const today = date || todayDate();
    const entries = await api.call("khad:today", today);
    setTodayEntries(entries || []);
  };

  useEffect(() => {
    api.call("khad:category:list").then((res) => setCats(res || []));
    loadTodayEntries(todayDate());
    idRef.current?.focus();
  }, []);

  useEffect(() => {
    loadTodayEntries(form.entry_date);
  }, [form.entry_date]);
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
    const payload = {
      person_custom_id: Number(form.person_custom_id),
      category_id: Number(form.category_id),
      bories: b,
      rate: Number(form.rate),
      hamali_charges: hamaliCharges,
      entry_date: form.entry_date
    };

    if (isEditing && form.editId) {
      await api.call("khad:update", { id: form.editId, ...payload });
      showToast("✓ नोंद अपडेट झाली");
      clearAfterSave();
      await loadTodayEntries(form.entry_date);
      setTimeout(() => idRef.current?.focus(), 100);
      return;
    }

    const result = await api.call("khad:add", payload);
    if (result?.ok || result?.success) {
      showToast("✓ खाद्य नोंद जतन झाली");
      clearAfterSave();
      await loadTodayEntries(form.entry_date);
      setTimeout(() => idRef.current?.focus(), 100);
      if (result.low_stock_alert) {
        setLowStockAlert({
          item: `${result.category_name}`,
          remaining: result.remaining_bories
        });
      }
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
    setForm({
      editId: null,
      person_custom_id: "",
      entry_date: todayDate(),
      category_id: "",
      bories: "",
      rate: ""
    });
    setIsEditing(false);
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
      <input ref={idRef} className="input" placeholder="व्यक्ती क्र." value={form.person_custom_id} onKeyDown={onIdEnter} onChange={(e) => setForm({ ...form, person_custom_id: e.target.value.replace(/\D/g, "") })} />
      <div className="text-sm">{personName || "नाव"}</div>
      <DateInput value={form.entry_date} onChange={(entry_date) => setForm({ ...form, entry_date })} />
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
      <button className="btn w-full" onClick={handleSave}>
        {isEditing ? "अपडेट करा" : "जतन करा"}
      </button>
      {isEditing && (
        <button
          type="button"
          onClick={clearAfterSave}
          style={{
            width: "100%",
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
    </div>
    <div className="card">
      <h3 className="font-semibold mb-2">आजची खाद्य नोंद</h3>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th>क्र.</th>
            <th>नाव</th>
            <th>श्रेणी</th>
            <th>बोऱ्या</th>
            <th>दर</th>
            <th>रक्कम</th>
            <th>कृती</th>
          </tr>
        </thead>
        <tbody>
          {todayEntries.length === 0 ? (
            <tr>
              <td
                colSpan={7}
                style={{
                  textAlign: "center",
                  padding: 20,
                  color: "#aaa",
                  fontSize: 13
                }}
              >
                आजच्या खाद्य नोंदी नाहीत
              </td>
            </tr>
          ) : (
            todayEntries.map((row, i) => (
              <tr
                key={row.id || i}
                style={{
                  background: "#FFEBEE",
                  borderLeft: "3px solid #F44336"
                }}
              >
                <td style={{ padding: "8px 10px" }}>{row.person_custom_id}</td>
                <td style={{ padding: "8px 10px" }}>{row.person_name || "—"}</td>
                <td style={{ padding: "8px 10px" }}>
                  {row.category_name} — {row.subcategory_name}
                </td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>{row.bories}</td>
                <td style={{ padding: "8px 10px", textAlign: "right" }}>
                  ₹{Number(row.rate || 0).toLocaleString("en-IN")}
                </td>
                <td
                  style={{
                    padding: "8px 10px",
                    color: "#C62828",
                    fontWeight: 600,
                    textAlign: "right"
                  }}
                >
                  ₹{Number((row.amount || 0) + (row.hamali_charges || 0)).toLocaleString("en-IN")}
                  {row.hamali_charges > 0 && (
                    <div style={{ fontSize: 10, color: "#E65100", fontWeight: 400 }}>
                      हमाली: ₹{row.hamali_charges}
                    </div>
                  )}
                </td>
                <td style={{ padding: "8px 10px" }}>
                  <EditDeleteButtons
                    onEdit={() => {
                      setForm({
                        editId: row.id,
                        person_custom_id: String(row.person_custom_id),
                        category_id: String(row.category_id),
                        bories: String(row.bories),
                        rate: String(row.rate),
                        entry_date: row.entry_date
                      });
                      setHamaliOn(Number(row.hamali_charges || 0) > 0);
                      setPersonName(row.person_name || row.name || "");
                      setIsEditing(true);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    onDelete={async () => {
                      await api.call("khad:delete", row.id);
                      showToast("✓ नोंद हटवली");
                      await loadTodayEntries(form.entry_date);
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
          background: "#FFF5F5",
          borderTop: "2px solid #FFCDD2",
          fontWeight: 600,
          fontSize: 13
        }}
      >
        <span>आजच्या एकूण नोंदी: {todayEntries.length}</span>
        <span style={{ color: "#C62828" }}>
          एकूण रक्कम: ₹
          {todayEntries
            .reduce((s, r) => s + (r.amount || 0) + (r.hamali_charges || 0), 0)
            .toLocaleString("en-IN")}
        </span>
      </div>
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
