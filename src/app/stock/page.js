"use client";
import { useEffect, useState } from "react";
import { Toast, useToast } from "@/components/ui";
import { todayDate } from "@/lib/format";
import api from "@/lib/api";

export default function StockPage() {
  const { message, show } = useToast();
  const [data, setData] = useState({ rows: [], alerts: [], threshold: 5 });
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState({ category_id: "", arrival_date: todayDate(), total_bories: "", rate_per_bori: "", notes: "" });
  const load = async () => {
    const list = (await api.call("stock:list")) || null;
    const fallback = (await api.call("stock:get")) || { rows: [], alerts: [], threshold: 5 };
    const th = Number((await api.call("settings:get", "low_stock_alert_threshold")) || fallback.threshold || 5) || 5;
    const rows = Array.isArray(list) ? list : (fallback.rows || []);
    const alerts = (await api.call("stock:alerts")) || rows.filter((r) => Number(r.remaining_bories) <= th);
    setData({ rows, alerts, threshold: th });
  };
  useEffect(() => {
    load();
    api.call("khad:categories").then((res) => setCats(res || []));
  }, []);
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
        show(parts.join(" · "));
      } else {
        show(
          result.price_changed
            ? `माल जोडला! ${selectedCategory} चे नवीन दर ₹${payload.rate_per_bori} आपोआप अपडेट झाले`
            : "माल यशस्वीरित्या जोडला"
        );
      }
      setForm({ category_id: "", arrival_date: todayDate(), total_bories: "", rate_per_bori: "", notes: "" });
      await load();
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
      <input className="input" type="date" value={form.arrival_date} onChange={(e) => setForm({ ...form, arrival_date: e.target.value })} />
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
              <tr key={r.category_id ?? r.id} className={rowBg}>
                <td>{r.category_name}</td>
                <td>{r.subcategory_name}</td>
                <td>{r.arrival_date}</td>
                <td>{r.total_bories}</td>
                <td className={remClass}>{rem}</td>
                <td>{rateEl}</td>
                <td>
                  <div className="w-full bg-[#eee] rounded-full h-3 overflow-hidden">
                    <div className="h-3" style={{ width: `${pct}%`, background: barColor }} />
                  </div>
                </td>
                <td>{statusBadge}</td>
              </tr>
            );
            });
          })()}
        </tbody>
      </table>
    </div>
  </div>;
}
