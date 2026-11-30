"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { fmtDate } from "@/lib/format";

function fillScaleIntensity(intensity, colorScale) {
  const t = Math.max(0, Math.min(1, intensity));
  if (colorScale === "green") {
    if (t < 0.25) return "#1B5E20";
    if (t < 0.5) return "#2E7D32";
    if (t < 0.75) return "#43A047";
    return "#66BB6A";
  }
  if (colorScale === "blue") {
    if (t < 0.25) return "#0D47A1";
    if (t < 0.5) return "#1565C0";
    if (t < 0.75) return "#1976D2";
    return "#42A5F5";
  }
  if (colorScale === "red") {
    if (t < 0.25) return "#B71C1C";
    if (t < 0.5) return "#C62828";
    if (t < 0.75) return "#E53935";
    return "#EF5350";
  }
  if (t < 0.25) return "#BF360C";
  if (t < 0.5) return "#D84315";
  if (t < 0.75) return "#E64A19";
  return "#FF7043";
}

const HeatmapChart = ({ data, title, colorScale, unit = "" }) => {
  const months = [
    "जाने", "फेब्रु", "मार्च", "एप्रिल", "मे", "जून",
    "जुलै", "ऑग", "सप्टें", "ऑक्टो", "नोव्हें", "डिसें"
  ];
  const weekdays = ["रवि", "", "मंगळ", "", "गुरु", "", "शनि"];
  const today = new Date();
  const oneYearAgo = new Date(today);
  oneYearAgo.setFullYear(today.getFullYear() - 1);
  const valueMap = {};
  (data || []).forEach((d) => {
    valueMap[d.date] = Number(d.value || 0);
  });
  const weeks = [];
  let current = new Date(oneYearAgo);
  current.setDate(current.getDate() - current.getDay());
  while (current <= today) {
    const week = [];
    for (let d = 0; d < 7; d += 1) {
      const dateStr = current.toISOString().split("T")[0];
      week.push({
        date: dateStr,
        value: valueMap[dateStr] || 0,
        dayOfMonth: current.getDate(),
        month: current.getMonth(),
        isFuture: current > today,
        isInRange: current >= oneYearAgo
      });
      current.setDate(current.getDate() + 1);
    }
    weeks.push(week);
  }
  const maxVal = Math.max(...(data || []).map((x) => x.value), 1);
  const getColor = (value, isFuture, isInRange) => {
    if (isFuture || !isInRange) return "#1a1a2e";
    if (value === 0) return "#1e3a2f";
    return fillScaleIntensity(value / maxVal, colorScale);
  };
  const monthLabels = [];
  weeks.forEach((week, wIdx) => {
    const firstDay = week.find((d) => d.dayOfMonth <= 7 && d.isInRange && !d.isFuture);
    if (firstDay && !monthLabels.find((m) => m.month === firstDay.month)) {
      monthLabels.push({ month: firstDay.month, weekIdx: wIdx });
    }
  });
  const [tooltip, setTooltip] = useState(null);
  const cellSize = 13;
  const gap = 2;
  const step = cellSize + gap;

  return (
    <div style={{
      background: "#111827", borderRadius: 12, padding: "16px 20px", marginBottom: 16
    }}>
      <div style={{ color: "#e5e7eb", fontSize: 14, fontWeight: 600, marginBottom: 12 }}>{title}</div>
      <div style={{ overflowX: "auto", paddingBottom: 8 }}>
        <div style={{ position: "relative", display: "inline-block" }}>
          <div style={{ display: "flex", marginBottom: 4, paddingLeft: 28 }}>
            {weeks.map((week, wIdx) => {
              const label = monthLabels.find((m) => m.weekIdx === wIdx);
              return (
                <div key={wIdx} style={{ width: step, fontSize: 10, color: "#9ca3af", flexShrink: 0 }}>
                  {label ? months[label.month] : ""}
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", gap }}>
            <div style={{ display: "flex", flexDirection: "column", gap, marginRight: 2 }}>
              {weekdays.map((wd, i) => (
                <div key={i} style={{
                  height: cellSize, width: 24, fontSize: 9, color: "#6b7280",
                  display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 4
                }}>{wd}</div>
              ))}
            </div>
            {weeks.map((week, wIdx) => (
              <div key={wIdx} style={{ display: "flex", flexDirection: "column", gap }}>
                {week.map((cell, dIdx) => (
                  <div
                    key={dIdx}
                    role="presentation"
                    onMouseEnter={(e) => {
                      if (!cell.isInRange || cell.isFuture) return;
                      setTooltip({ date: cell.date, value: cell.value, x: e.clientX, y: e.clientY });
                    }}
                    onMouseLeave={() => setTooltip(null)}
                    style={{
                      width: cellSize, height: cellSize, borderRadius: 3,
                      background: getColor(cell.value, cell.isFuture, cell.isInRange),
                      cursor: cell.isInRange && !cell.isFuture ? "pointer" : "default",
                      border: "1px solid rgba(255,255,255,0.05)"
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      {tooltip && (
        <div style={{
          position: "fixed", left: tooltip.x + 12, top: tooltip.y - 40,
          background: "#1f2937", color: "#f9fafb", padding: "6px 10px", borderRadius: 6,
          fontSize: 12, pointerEvents: "none", zIndex: 9999, border: "1px solid #374151", whiteSpace: "nowrap"
        }}>
          <strong>{fmtDate(tooltip.date)}</strong><br />
          {tooltip.value > 0 ? `${tooltip.value.toLocaleString("en-IN")}${unit}` : "नोंद नाही"}
        </div>
      )}
    </div>
  );
};

const BarSummaryChart = ({ milkData, khadData, moneyData }) => {
  const maxMilk = Math.max(...(milkData || []).map((d) => d.value), 1);
  const maxKhad = Math.max(...(khadData || []).map((d) => d.value), 1);
  const maxMoney = Math.max(...(moneyData || []).map((d) => d.value), 1);
  const BarGroup = ({ data, max, color, label, unit }) => (
    <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 8 }}>{label}</div>
      <div style={{
        display: "flex", alignItems: "flex-end", gap: 4, height: 120,
        borderBottom: "1px solid #e5e7eb", paddingBottom: 4
      }}>
        {(data || []).map((d, i) => {
          const heightPct = max > 0 ? (d.value / max) * 100 : 0;
          return (
            <div key={i} style={{
              display: "flex", flexDirection: "column", alignItems: "center", flex: 1,
              height: "100%", justifyContent: "flex-end"
            }}>
              <div style={{ fontSize: 9, color: "#6b7280", marginBottom: 2, textAlign: "center" }}>
                {d.value > 0 ? (d.value >= 1000 ? `${(d.value / 1000).toFixed(1)}k` : Math.round(d.value)) : ""}
              </div>
              <div title={`${d.label}: ${d.value} ${unit}`} style={{
                width: "80%", height: `${heightPct}%`, minHeight: d.value > 0 ? 4 : 0,
                background: color, borderRadius: "3px 3px 0 0"
              }} />
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        {(data || []).map((d, i) => (
          <div key={i} style={{
            flex: 1, textAlign: "center", fontSize: 9, color: "#9ca3af",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"
          }}>{d.label}</div>
        ))}
      </div>
    </div>
  );
  return (
    <div style={{
      background: "white", borderRadius: 12, padding: 16,
      border: "1px solid #e5e7eb", marginBottom: 16
    }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
        <BarGroup data={milkData} max={maxMilk} color="#2E7D32" label="🥛 दूध (लिटर)" unit="लिटर" />
        <BarGroup data={khadData} max={maxKhad} color="#E65100" label="🌾 खाद्य (बोऱ्या)" unit="बोऱ्या" />
        <BarGroup data={moneyData} max={maxMoney} color="#1565C0" label="💰 विक्री (₹)" unit="₹" />
      </div>
    </div>
  );
};

function buildBarData(period, milk, khad, money, setMilkBars, setKhadBars, setMoneyBars) {
  const months = [
    "जाने", "फेब्रु", "मार्च", "एप्रिल", "मे", "जून",
    "जुलै", "ऑग", "सप्टें", "ऑक्टो", "नोव्हें", "डिसें"
  ];
  const aggregateByMonth = (rows) => {
    const arr = Array(12).fill(0);
    (rows || []).forEach((d) => {
      const m = new Date(d.date).getMonth();
      if (!Number.isNaN(m)) arr[m] += Number(d.value || 0);
    });
    return arr.map((v, i) => ({ label: months[i], value: Math.round(v * 100) / 100 }));
  };
  if (period === "year") {
    setMilkBars(aggregateByMonth(milk));
    setKhadBars(aggregateByMonth(khad));
    setMoneyBars(aggregateByMonth(money));
    return;
  }
  if (period === "month") {
    const weeks = ["आठवडा 1", "आठवडा 2", "आठवडा 3", "आठवडा 4"];
    const milkW = [0, 0, 0, 0];
    const khadW = [0, 0, 0, 0];
    const moneyW = [0, 0, 0, 0];
    const now = new Date();
    const bucket = (rows, target) => {
      (rows || []).forEach((d) => {
        const diffDays = Math.floor((now - new Date(d.date)) / (1000 * 60 * 60 * 24));
        if (diffDays > 30 || diffDays < 0) return;
        const w = Math.min(3, Math.floor((30 - diffDays) / 7));
        target[w] += Number(d.value || 0);
      });
    };
    bucket(milk, milkW);
    bucket(khad, khadW);
    bucket(money, moneyW);
    setMilkBars(weeks.map((l, i) => ({ label: l, value: Math.round(milkW[i]) })));
    setKhadBars(weeks.map((l, i) => ({ label: l, value: Math.round(khadW[i]) })));
    setMoneyBars(weeks.map((l, i) => ({ label: l, value: Math.round(moneyW[i]) })));
    return;
  }
  const days = ["रवि", "सोम", "मंगळ", "बुध", "गुरु", "शुक्र", "शनि"];
  const now = new Date();
  const last7 = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    last7.push({ dateStr: d.toISOString().split("T")[0], label: days[d.getDay()] });
  }
  const pick = (rows, dateStr) =>
    Math.round((rows || []).find((r) => r.date === dateStr)?.value || 0);
  setMilkBars(last7.map((d) => ({ label: d.label, value: pick(milk, d.dateStr) })));
  setKhadBars(last7.map((d) => ({ label: d.label, value: pick(khad, d.dateStr) })));
  setMoneyBars(last7.map((d) => ({ label: d.label, value: pick(money, d.dateStr) })));
}

export default function BusinessAnalytics() {
  const [loading, setLoading] = useState(true);
  const [milkHeatmap, setMilkHeatmap] = useState([]);
  const [khadHeatmap, setKhadHeatmap] = useState([]);
  const [udhaarHeatmap, setUdhaarHeatmap] = useState([]);
  const [barPeriod, setBarPeriod] = useState("month");
  const [milkBars, setMilkBars] = useState([]);
  const [khadBars, setKhadBars] = useState([]);
  const [moneyBars, setMoneyBars] = useState([]);

  const [chartPack, setChartPack] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const pack = await api.call("analytics:get");
      setChartPack(pack);
      setMilkHeatmap(pack?.milk || []);
      setKhadHeatmap(pack?.khadBories || []);
      setUdhaarHeatmap(pack?.udhaar || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!chartPack) return;
    buildBarData(
      barPeriod,
      chartPack.milk || [],
      chartPack.khadBories || [],
      chartPack.revenue || [],
      setMilkBars,
      setKhadBars,
      setMoneyBars
    );
  }, [barPeriod, chartPack]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <p className="text-sm text-gray-600">
          सर्व आकडे दूध, खाद्य आणि उधार नोंदी वरून स्वयंचलित अपडेट होतात.
        </p>
        <button type="button" className="btn text-sm" onClick={load} disabled={loading}>
          {loading ? "लोड होत आहे..." : "🔄 डेटा रिफ्रेश"}
        </button>
      </div>

      {loading ? (
        <div className="card text-center py-8">विश्लेषण लोड होत आहे...</div>
      ) : (
        <>
          <h3 className="text-lg font-semibold">📅 वार्षिक क्रियाकलाप (GitHub-style)</h3>
          <HeatmapChart data={milkHeatmap} title="🥛 दूध — दैनिक लिटर" colorScale="green" unit=" लिटर" />
          <HeatmapChart data={khadHeatmap} title="🌾 खाद्य — दैनिक बोऱ्या विक्री" colorScale="orange" unit=" बोऱ्या" />
          <HeatmapChart data={udhaarHeatmap} title="📒 उधार — दैनिक रक्कम (₹)" colorScale="red" unit=" ₹" />

          <div className="flex justify-between items-center flex-wrap gap-2 mt-4">
            <h3 className="text-lg font-semibold">📊 तुलनात्मक आकडेवारी</h3>
            <div className="flex gap-2">
              {[
                { key: "week", label: "7 दिवस" },
                { key: "month", label: "महिना" },
                { key: "year", label: "वर्ष" }
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setBarPeriod(p.key)}
                  className={`px-3 py-1 rounded-full text-sm ${barPeriod === p.key ? "bg-farmGreen text-white" : "bg-gray-100"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <BarSummaryChart milkData={milkBars} khadData={khadBars} moneyData={moneyBars} />
        </>
      )}
    </div>
  );
}
