"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { DateInput, Toast, useToast } from "@/components/ui";
import { fmtDate, todayDate } from "@/lib/format";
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

export default function StockPage() {
  const { message, show: showToast } = useToast();
  const [editingStock, setEditingStock] = useState(null);
  const [data, setData] = useState({ rows: [], alerts: [], threshold: 5 });
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState({ category_id: "", arrival_date: todayDate(), total_bories: "", rate_per_bori: "", notes: "" });
  const loadStock = useCallback(async () => {
    const list = (await api.call("stock:list")) || null;
    const fallback = (await api.call("stock:get")) || { rows: [], alerts: [], threshold: 5 };
    const th = Number((await api.call("settings:get", "low_stock_alert_threshold")) || fallback.threshold || 5) || 5;
    const rows = Array.isArray(list) ? list : (fallback.rows || []);
    const alerts = (await api.call("stock:alerts")) || rows.filter((r) => Number(r.remaining_bories) <= th);
    setData({ rows, alerts, threshold: th });
  }, []);
  useEffect(() => {
    loadStock();
    api.call("khad:categories").then((res) => setCats(res || []));
  }, [loadStock]);
  const save = async () => {
    const payload = { ...form, category_id: Number(form.category_id), total_bories: Number(form.total_bories), rate_per_bori: Number(form.rate_per_bori) };
    const selected = cats.find((c) => String(c.id) === String(form.category_id));
    const selectedCategory = selected ? `${selected.category_name} ${selected.subcategory_name}` : "ही श्रेणी";
    const result = await api.call("stock:add", payload);
    if (result?.ok) {
      if (result.action === "updated") {
        const parts = [
          `${selectedCategory}: +${result.bories_added} बोऱ्या (एकूण ${result.new_total})`,
          result.price_changed
            ? `दर ₹${result.old_price} → ₹${result.new_price}`
            : null
        ].filter(Boolean);
        showToast(parts.join(" · "));
      } else {
        showToast(
          result.price_changed
            ? `माल जोडला! ${selectedCategory} चे नवीन दर ₹${payload.rate_per_bori} आपोआप अपडेट झाले`
            : "माल यशस्वीरित्या जोडला"
        );
      }
      setForm({ category_id: "", arrival_date: todayDate(), total_bories: "", rate_per_bori: "", notes: "" });
      await loadStock();
    }
  };
  return <div className="space-y-4">
    <Toast message={message} />
    {!!data.alerts?.length && (
      <div className="card border-dueRed">
        <div className="font-semibold text-dueRed">🔴 {data.alerts.length} वस्तूंचा स्टॉक कमी आहे</div>
        <div className="flex flex-wrap gap-2 mt-2">
          {data.alerts.map((a) => (
            <span key={a.id} className="px-3 py-1 rounded-full bg-[#FFEBEE] border border-[#ffcdd2] text-sm">
              {a.category_name} {a.subcategory_name} — {a.remaining_bories} बोऱ्या
            </span>
          ))}
        </div>
      </div>
    )}
    <div className="card grid grid-cols-6 gap-3">
      <select className="input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}><option value="">श्रेणी</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.category_name} - {c.subcategory_name}</option>)}</select>
      <DateInput value={form.arrival_date} onChange={(arrival_date) => setForm({ ...form, arrival_date })} />
      <input className="input" placeholder="एकूण बोऱ्या" value={form.total_bories} onChange={(e) => setForm({ ...form, total_bories: e.target.value.replace(/\D/g, "") })} />
      <input className="input" placeholder="दर" value={form.rate_per_bori} onChange={(e) => setForm({ ...form, rate_per_bori: e.target.value })} />
      <input className="input" placeholder="नोट्स" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      <button className="btn" onClick={save}>जतन करा</button>
    </div>
    <div className="card">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th>श्रेणी</th>
            <th>उपश्रेणी</th>
            <th>आगमन दिनांक</th>
            <th>एकूण</th>
            <th>शिल्लक</th>
            <th>सध्याचा दर</th>
            <th>[progress bar]</th>
            <th>स्थिती</th>
            <th>कृती</th>
          </tr>
        </thead>
        <tbody>
          {(() => {
            const lastRateByCat = new Map();
            return data.rows.map((r) => {
            const rem = Number(r.remaining_bories || 0);
            const tot = Number(r.total_bories || 0) || 1;
            const pct = Math.max(0, Math.min(100, (rem / tot) * 100));
            const isRed = rem <= 5;
            const isAmber = rem <= 15 && rem > 5;
            const rowBg = isRed ? "bg-[#FFEBEE]" : isAmber ? "bg-[#FFF3E0]" : "";
            const barColor = isRed ? "#C62828" : isAmber ? "#E65100" : "#2E7D32";
            const statusBadge = isRed
              ? <span className="text-dueRed font-semibold">⚠ कमी स्टॉक</span>
              : isAmber
                ? <span className="text-warnAmber font-semibold">सावध</span>
                : <span className="text-farmGreen font-semibold">✓ उपलब्ध</span>;
            const remClass = isRed
              ? "text-dueRed font-semibold"
              : isAmber
                ? "text-warnAmber font-semibold"
                : "text-farmGreen font-semibold";

            const rateNow = Number(r.rate_per_bori || 0);
            const prevRate = lastRateByCat.get(r.category_id);
            lastRateByCat.set(r.category_id, rateNow);
            let rateEl = <span style={{ color: "#666" }}>₹{rateNow}/बोरी</span>;
            if (prevRate !== undefined && Number(prevRate) !== rateNow) {
              const diff = rateNow - Number(prevRate);
              if (diff > 0) rateEl = <span style={{ color: "#C62828", fontWeight: 600 }}>↑ ₹{rateNow}/बोरी</span>;
              else rateEl = <span style={{ color: "#2E7D32", fontWeight: 600 }}>↓ ₹{rateNow}/बोरी</span>;
            }
            return (
              <Fragment key={r.id ?? r.category_id}>
              <tr className={rowBg}>
                <td>{r.category_name}</td>
                <td>{r.subcategory_name}</td>
                <td>{fmtDate(r.arrival_date)}</td>
                <td>{r.total_bories}</td>
                <td className={remClass}>{rem}</td>
                <td>{rateEl}</td>
                <td>
                  <div className="w-full bg-[#eee] rounded-full h-3 overflow-hidden">
                    <div className="h-3" style={{ width: `${pct}%`, background: barColor }} />
                  </div>
                </td>
                <td>{statusBadge}</td>
                <td style={{ padding: "8px 10px" }}>
                  <EditDeleteButtons
                    onEdit={() =>
                      setEditingStock({
                        id: r.id,
                        category_id: r.category_id,
                        total_bories: r.total_bories,
                        remaining_bories: r.remaining_bories,
                        rate_per_bori: r.rate_per_bori,
                        arrival_date: r.arrival_date,
                        notes: r.notes || ""
                      })
                    }
                    onDelete={async () => {
                      await api.call("stock:delete", r.id);
                      showToast("✓ साठा नोंद हटवली");
                      if (editingStock?.id === r.id) setEditingStock(null);
                      loadStock();
                    }}
                  />
                </td>
              </tr>
              {Number(editingStock?.id) === Number(r.id) && (
                <tr key={`edit-${r.id}`}>
                  <td colSpan={9} style={{ padding: "12px", background: "#E3F2FD" }}>
                    <div style={{
                      display: "flex", gap: 8,
                      alignItems: "center", flexWrap: "wrap"
                    }}>
                      <div>
                        <div style={{ fontSize: 11, color: "#555" }}>एकूण बोऱ्या</div>
                        <input
                          type="number"
                          value={editingStock.total_bories}
                          onChange={(e) => setEditingStock((prev) => ({
                            ...prev,
                            total_bories: Number(e.target.value)
                          }))}
                          style={{
                            width: 80, padding: "6px 8px",
                            border: "1px solid #90CAF9",
                            borderRadius: 6, fontSize: 13
                          }}
                        />
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "#555" }}>शिल्लक बोऱ्या</div>
                        <input
                          type="number"
                          value={editingStock.remaining_bories}
                          onChange={(e) => setEditingStock((prev) => ({
                            ...prev,
                            remaining_bories: Number(e.target.value)
                          }))}
                          style={{
                            width: 80, padding: "6px 8px",
                            border: "1px solid #90CAF9",
                            borderRadius: 6, fontSize: 13
                          }}
                        />
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "#555" }}>दर ₹/बोरी</div>
                        <input
                          type="number"
                          value={editingStock.rate_per_bori}
                          onChange={(e) => setEditingStock((prev) => ({
                            ...prev,
                            rate_per_bori: Number(e.target.value)
                          }))}
                          style={{
                            width: 80, padding: "6px 8px",
                            border: "1px solid #90CAF9",
                            borderRadius: 6, fontSize: 13
                          }}
                        />
                      </div>
                      <div style={{
                        display: "flex", gap: 6,
                        alignSelf: "flex-end", paddingBottom: 2
                      }}>
                        <button
                          type="button"
                          onClick={async () => {
                            const payload = {
                              id: editingStock.id,
                              category_id: editingStock.category_id,
                              total_bories: Number(editingStock.total_bories),
                              remaining_bories: Number(editingStock.remaining_bories),
                              rate_per_bori: Number(editingStock.rate_per_bori),
                              arrival_date: editingStock.arrival_date,
                              notes: editingStock.notes || ""
                            };
                            try {
                              const result = await api.call("stock:update", payload);
                              if (!result?.ok) {
                                showToast(result?.error || "⚠ अपडेट करता आले नाही");
                                return;
                              }
                              setEditingStock(null);
                              if (result.row) {
                                setData((prev) => {
                                  const rows = prev.rows.map((item) =>
                                    Number(item.id) === Number(result.row.id)
                                      ? { ...item, ...result.row }
                                      : item
                                  );
                                  const th = prev.threshold;
                                  return {
                                    ...prev,
                                    rows,
                                    alerts: rows.filter(
                                      (r) => Number(r.remaining_bories) <= th
                                    )
                                  };
                                });
                              } else {
                                await loadStock();
                              }
                              showToast("✓ साठा अपडेट झाला");
                            } catch (e) {
                              showToast(`⚠ अपडेट अयशस्वी: ${e.message || "त्रुटी"}`);
                            }
                          }}
                          style={{
                            padding: "7px 14px",
                            background: "#1565C0", color: "white",
                            border: "none", borderRadius: 6,
                            cursor: "pointer", fontSize: 12,
                            fontWeight: 500
                          }}
                        >
                          अपडेट करा
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingStock(null)}
                          style={{
                            padding: "7px 14px",
                            background: "#f5f5f5",
                            border: "1px solid #ddd",
                            borderRadius: 6, cursor: "pointer",
                            fontSize: 12
                          }}
                        >
                          रद्द करा
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            );
            });
          })()}
        </tbody>
      </table>
    </div>
  </div>;
}
