"use client";

import { useCallback, useEffect, useState } from "react";
import { fmtMoney } from "@/lib/format";
import api from "@/lib/api";

const rowStyle = (type) => {
  if (type === "milk") return { background: "#E8F5E9" };
  if (type === "khad") return { background: "#FFEBEE" };
  if (type === "udhaar") return { background: "#FFEBEE" };
  if (type === "hamali") return { background: "#FFF3E0" };
  return {};
};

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
  if (t < 0.25) return "#BF360C";
  if (t < 0.5) return "#D84315";
  if (t < 0.75) return "#E64A19";
  return "#FF7043";
}

const HeatmapChart = ({ data, title, colorScale }) => {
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
    valueMap[d.date] = d.value;
  });

  const weeks = [];
  let current = new Date(oneYearAgo);
  current.setDate(current.getDate() - current.getDay());

  while (current <= today) {
    const week = [];
    for (let d = 0; d < 7; d += 1) {
      const dateStr = current.toISOString().split("T")[0];
      const value = valueMap[dateStr] || 0;
      week.push({
        date: dateStr,
        value,
        day: current.getDay(),
        month: current.getMonth(),
        dayOfMonth: current.getDate(),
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
    const intensity = value / maxVal;
    return fillScaleIntensity(intensity, colorScale);
  };

  const monthLabels = [];
  weeks.forEach((week, wIdx) => {
    const firstDay = week.find((d) => d.dayOfMonth <= 7 && d.isInRange && !d.isFuture);
    if (firstDay) {
      const existing = monthLabels.find((m) => m.month === firstDay.month);
      if (!existing) {
        monthLabels.push({
          month: firstDay.month,
          weekIdx: wIdx
        });
      }
    }
  });

  const [tooltip, setTooltip] = useState(null);
  const cellSize = 13;
  const gap = 2;
  const step = cellSize + gap;

  return (
    <div style={{
      background: "#111827",
      borderRadius: 12,
      padding: "16px 20px",
      marginBottom: 16
    }}
    >
      <div style={{
        color: "#e5e7eb",
        fontSize: 14,
        fontWeight: 600,
        marginBottom: 12
      }}
      >
        {title}
      </div>

      <div style={{ overflowX: "auto", paddingBottom: 8 }}>
        <div style={{ position: "relative", display: "inline-block" }}>

          <div style={{
            display: "flex",
            marginBottom: 4,
            paddingLeft: 28
          }}
          >
            {weeks.map((week, wIdx) => {
              const label = monthLabels.find((m) => m.weekIdx === wIdx);
              return (
                <div key={wIdx} style={{
                  width: step,
                  fontSize: 10,
                  color: "#9ca3af",
                  flexShrink: 0
                }}
                >
                  {label ? months[label.month] : ""}
                </div>
              );
            })}
          </div>

          <div style={{ display: "flex", gap }}>
            <div style={{
              display: "flex",
              flexDirection: "column",
              gap,
              marginRight: 2
            }}
            >
              {weekdays.map((wd, i) => (
                <div key={i} style={{
                  height: cellSize,
                  width: 24,
                  fontSize: 9,
                  color: "#6b7280",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  paddingRight: 4
                }}
                >
                  {wd}
                </div>
              ))}
            </div>

            {weeks.map((week, wIdx) => (
              <div key={wIdx} style={{
                display: "flex",
                flexDirection: "column",
                gap
              }}
              >
                {week.map((cell, dIdx) => (
                  <div
                    key={dIdx}
                    role="presentation"
                    onMouseEnter={(e) => {
                      if (!cell.isInRange || cell.isFuture) return;
                      setTooltip({
                        date: cell.date,
                        value: cell.value,
                        x: e.clientX,
                        y: e.clientY
                      });
                    }}
                    onMouseLeave={() => setTooltip(null)}
                    style={{
                      width: cellSize,
                      height: cellSize,
                      borderRadius: 3,
                      background: getColor(
                        cell.value,
                        cell.isFuture,
                        cell.isInRange
                      ),
                      cursor: cell.isInRange && !cell.isFuture
                        ? "pointer"
                        : "default",
                      transition: "transform 0.1s",
                      border: "1px solid rgba(255,255,255,0.05)"
                    }}
                  />
                ))}
              </div>
            ))}
          </div>

          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            marginTop: 8,
            justifyContent: "flex-end"
          }}
          >
            <span style={{ fontSize: 10, color: "#6b7280" }}>
              कमी
            </span>
            {[0, 0.25, 0.5, 0.75, 1].map((v, i) => (
              <div key={i} style={{
                width: cellSize,
                height: cellSize,
                borderRadius: 3,
                background: v === 0 ? "#1e3a2f" : fillScaleIntensity(v, colorScale)
              }}
              />
            ))}
            <span style={{ fontSize: 10, color: "#6b7280" }}>
              जास्त
            </span>
          </div>
        </div>
      </div>

      {tooltip && (
        <div style={{
          position: "fixed",
          left: tooltip.x + 12,
          top: tooltip.y - 40,
          background: "#1f2937",
          color: "#f9fafb",
          padding: "6px 10px",
          borderRadius: 6,
          fontSize: 12,
          pointerEvents: "none",
          zIndex: 9999,
          border: "1px solid #374151",
          whiteSpace: "nowrap"
        }}
        >
          <strong>{tooltip.date}</strong>
          <br />
          {tooltip.value > 0
            ? `मूल्य: ${tooltip.value.toLocaleString("en-IN")}`
            : "नोंद नाही"}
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
      <div style={{
        fontSize: 12,
        fontWeight: 600,
        color: "#374151",
        marginBottom: 8
      }}
      >
        {label}
      </div>
      <div style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 4,
        height: 120,
        borderBottom: "1px solid #e5e7eb",
        paddingBottom: 4
      }}
      >
        {(data || []).map((d, i) => {
          const heightPct = max > 0
            ? (d.value / max) * 100
            : 0;
          return (
            <div key={i} style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              flex: 1,
              height: "100%",
              justifyContent: "flex-end"
            }}
            >
              <div style={{
                fontSize: 9,
                color: "#6b7280",
                marginBottom: 2,
                textAlign: "center"
              }}
              >
                {d.value > 0
                  ? d.value >= 1000
                    ? `${(d.value / 1000).toFixed(1)}k`
                    : d.value
                  : ""}
              </div>
              <div
                title={`${d.label}: ${d.value} ${unit}`}
                style={{
                  width: "80%",
                  height: `${heightPct}%`,
                  minHeight: d.value > 0 ? 4 : 0,
                  background: color,
                  borderRadius: "3px 3px 0 0",
                  transition: "height 0.3s ease",
                  cursor: "pointer"
                }}
              />
            </div>
          );
        })}
      </div>
      <div style={{
        display: "flex",
        gap: 4,
        marginTop: 4
      }}
      >
        {(data || []).map((d, i) => (
          <div key={i} style={{
            flex: 1,
            textAlign: "center",
            fontSize: 9,
            color: "#9ca3af",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
          }}
          >
            {d.label}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{
      background: "white",
      borderRadius: 12,
      padding: 16,
      border: "1px solid #e5e7eb",
      marginBottom: 16
    }}
    >
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1fr",
        gap: 16
      }}
      >
        <BarGroup
          data={milkData}
          max={maxMilk}
          color="#2E7D32"
          label="🥛 दूध (लिटर)"
          unit="लिटर"
        />
        <BarGroup
          data={khadData}
          max={maxKhad}
          color="#E65100"
          label="🌾 खाद्य विक्री (बोऱ्या)"
          unit="बोऱ्या"
        />
        <BarGroup
          data={moneyData}
          max={maxMoney}
          color="#1565C0"
          label="💰 एकूण पैसे (₹)"
          unit="₹"
        />
      </div>
    </div>
  );
};

function normalizeDateKey(d) {
  if (!d || typeof d !== "string") return "";
  return d.length >= 10 ? d.slice(0, 10) : d;
}

function milkSeriesToHeatmap(series) {
  const map = {};
  (series || []).forEach((row) => {
    const key = normalizeDateKey(row.date);
    if (!key) return;
    const liters = Number(row.liters || 0);
    map[key] = (map[key] || 0) + liters;
  });
  return Object.entries(map).map(([date, value]) => ({ date, value }));
}

function buildBarData(period, milk, khad, money, setMilkBars, setKhadBars, setMoneyBars) {
  const months = [
    "जाने", "फेब्रु", "मार्च", "एप्रिल", "मे", "जून",
    "जुलै", "ऑग", "सप्टें", "ऑक्टो", "नोव्हें", "डिसें"
  ];

  if (period === "year") {
    const milkByMonth = Array(12).fill(0);
    const khadByMonth = Array(12).fill(0);
    const moneyByMonth = Array(12).fill(0);

    (milk || []).forEach((d) => {
      const m = new Date(d.date).getMonth();
      milkByMonth[m] += d.value;
    });
    (khad || []).forEach((d) => {
      const m = new Date(d.date).getMonth();
      khadByMonth[m] += d.value;
    });
    (money || []).forEach((d) => {
      const m = new Date(d.date).getMonth();
      moneyByMonth[m] += d.value;
    });

    setMilkBars(milkByMonth.map((v, i) => ({
      label: months[i],
      value: Math.round(v)
    })));
    setKhadBars(khadByMonth.map((v, i) => ({
      label: months[i],
      value: Math.round(v)
    })));
    setMoneyBars(moneyByMonth.map((v, i) => ({
      label: months[i],
      value: Math.round(v)
    })));
  } else if (period === "month") {
    const weeks = ["आठवडा 1", "आठवडा 2", "आठवडा 3", "आठवडा 4"];
    const milkW = [0, 0, 0, 0];
    const khadW = [0, 0, 0, 0];
    const moneyW = [0, 0, 0, 0];

    const now = new Date();
    const getWeekIdx = (dateStr) => {
      const d = new Date(dateStr);
      const diffDays = Math.floor(
        (now - d) / (1000 * 60 * 60 * 24)
      );
      if (diffDays > 30) return -1;
      return Math.min(3, Math.floor((30 - diffDays) / 7));
    };

    (milk || []).forEach((d) => {
      const w = getWeekIdx(d.date);
      if (w >= 0) milkW[w] += d.value;
    });
    (khad || []).forEach((d) => {
      const w = getWeekIdx(d.date);
      if (w >= 0) khadW[w] += d.value;
    });
    (money || []).forEach((d) => {
      const w = getWeekIdx(d.date);
      if (w >= 0) moneyW[w] += d.value;
    });

    setMilkBars(weeks.map((l, i) => ({
      label: l,
      value: Math.round(milkW[i])
    })));
    setKhadBars(weeks.map((l, i) => ({
      label: l,
      value: Math.round(khadW[i])
    })));
    setMoneyBars(weeks.map((l, i) => ({
      label: l,
      value: Math.round(moneyW[i])
    })));
  } else if (period === "week") {
    const days = ["रवि", "सोम", "मंगळ", "बुध", "गुरु", "शुक्र", "शनि"];
    const now = new Date();
    const last7 = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      last7.push({
        dateStr: d.toISOString().split("T")[0],
        label: days[d.getDay()]
      });
    }

    setMilkBars(last7.map((d) => ({
      label: d.label,
      value: Math.round(
        (milk || []).find((m) => m.date === d.dateStr)?.value || 0
      )
    })));
    setKhadBars(last7.map((d) => ({
      label: d.label,
      value: Math.round(
        (khad || []).find((k) => k.date === d.dateStr)?.value || 0
      )
    })));
    setMoneyBars(last7.map((d) => ({
      label: d.label,
      value: Math.round(
        (money || []).find((m) => m.date === d.dateStr)?.value || 0
      )
    })));
  }
}

export default function DashboardPage() {
  const [data, setData] = useState({ cards: {}, recent: [], milkSeries: [], prediction: { predicted: [], stats: {} }, lowStock: [] });

  const [milkHeatmap, setMilkHeatmap] = useState([]);
  const [khadHeatmap, setKhadHeatmap] = useState([]);
  const [moneyHeatmap, setMoneyHeatmap] = useState([]);

  const [barPeriod, setBarPeriod] = useState("month");
  const [milkBars, setMilkBars] = useState([]);
  const [khadBars, setKhadBars] = useState([]);
  const [moneyBars, setMoneyBars] = useState([]);

  const loadChartData = useCallback(async (period, milkSeriesFallback) => {
    let milkTrend = [];
    let khadTrend = [];
    let moneyTrend = [];
    try {
      const [m, k, mo] = await Promise.all([
        api.call("chart:milkHeatmap"),
        api.call("chart:khadHeatmap"),
        api.call("chart:moneyHeatmap")
      ]);
      if (Array.isArray(m) && m.length) milkTrend = m;
      if (Array.isArray(k) && k.length) khadTrend = k;
      if (Array.isArray(mo) && mo.length) moneyTrend = mo;
    } catch {
      /* IPC optional */
    }

    if (!milkTrend.length && milkSeriesFallback?.length) {
      milkTrend = milkSeriesToHeatmap(milkSeriesFallback);
    }

    setMilkHeatmap(milkTrend);
    setKhadHeatmap(khadTrend);
    setMoneyHeatmap(moneyTrend);

    buildBarData(
      period,
      milkTrend,
      khadTrend,
      moneyTrend,
      setMilkBars,
      setKhadBars,
      setMoneyBars
    );
  }, []);

  useEffect(() => {
    api.call("dashboard:get").then((res) => setData(res || { cards: {}, recent: [], milkSeries: [], prediction: { predicted: [], stats: {} }, lowStock: [] }));
  }, []);

  useEffect(() => {
    loadChartData(barPeriod, data.milkSeries);
  }, [barPeriod, data.milkSeries, loadChartData]);

  const fmtBalanceLabel = (v) => {
    const n = Number(v || 0);
    if (n > 0) return { text: `₹${Math.abs(n).toLocaleString("en-IN")} मिळणारे`, color: "#1B5E20" };
    if (n < 0) return { text: `₹${Math.abs(n).toLocaleString("en-IN")} द्यायचे`, color: "#B71C1C" };
    return { text: "क्लिअर ✓", color: "#555" };
  };

  const txType = (r) => {
    if (Number(r.milk_amount || 0) > 0) return "milk";
    if (Number(r.khad_amount || 0) > 0) return "khad";
    if (Number(r.udhaar || 0) > 0) return "udhaar";
    return "";
  };

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">डॅशबोर्ड</h2>
      <div className="grid grid-cols-4 gap-4">
        <Card title="आजचे एकूण दूध" value={`${Number(data.cards.todayMilkLiters || 0).toFixed(2)} लिटर`} />
        <Card title="आजचे शेतकरी" value={data.cards.todayFarmers || 0} />
        <Card title="खाद्य विक्री आज" value={fmtMoney(data.cards.todayKhad)} />
        <Card title="बाकी असलेले" value={data.cards.pendingCount || 0} />
      </div>

      <div style={{ marginTop: 20 }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12
        }}
        >
          <h3 style={{
            fontSize: 15,
            fontWeight: 600,
            color: "#111827"
          }}
          >
            📅 वार्षिक क्रियाकलाप
          </h3>
        </div>

        <HeatmapChart
          data={milkHeatmap}
          title="🥛 दूध नोंद — गेल्या वर्षाची activity"
          colorScale="green"
        />
        <HeatmapChart
          data={khadHeatmap}
          title="🌾 खाद्य विक्री — गेल्या वर्षाची activity"
          colorScale="orange"
        />
        <HeatmapChart
          data={moneyHeatmap}
          title="💰 पैशांची नोंद — गेल्या वर्षाची activity"
          colorScale="blue"
        />
      </div>

      <div style={{ marginTop: 20 }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12
        }}
        >
          <h3 style={{
            fontSize: 15,
            fontWeight: 600,
            color: "#111827"
          }}
          >
            📊 तुलनात्मक आकडेवारी
          </h3>
          <div style={{ display: "flex", gap: 6 }}>
            {[
              { key: "week", label: "7 दिवस" },
              { key: "month", label: "महिना" },
              { key: "year", label: "वर्ष" }
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setBarPeriod(p.key)}
                style={{
                  padding: "6px 14px",
                  borderRadius: 20,
                  border: "none",
                  cursor: "pointer",
                  fontSize: 12,
                  fontWeight: barPeriod === p.key ? 600 : 400,
                  background: barPeriod === p.key
                    ? "#1B5E20"
                    : "#f3f4f6",
                  color: barPeriod === p.key ? "white" : "#6b7280"
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <BarSummaryChart
          milkData={milkBars}
          khadData={khadBars}
          moneyData={moneyBars}
        />
      </div>

      <div className="card">
        <h3 className="font-semibold mb-3">अलीकडील व्यवहार</h3>
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th>क्र.</th><th>नाव</th><th>दूध (₹)</th><th>खाद्य (₹)</th><th>उधार</th><th>शिल्लक</th><th>स्थिती</th></tr></thead>
          <tbody>
            {(data.recent || []).map((r, i) => (
              <tr key={i} style={{ ...rowStyle(txType(r)), borderLeft: txType(r) === "milk" ? "4px solid #4CAF50" : "4px solid #F44336" }}>
                <td>{r.custom_id}</td><td>{r.name}</td><td className="text-farmGreen">{Number(r.milk_amount || 0).toFixed(2)}</td>
                <td className="text-dueRed">{Number(r.khad_amount || 0).toFixed(2)}</td><td className="text-dueRed">{Number(r.udhaar || 0).toFixed(2)}</td>
                {(() => {
                  const approx = Number(r.milk_amount || 0) - Number(r.khad_amount || 0) - Number(r.udhaar || 0);
                  const bal = fmtBalanceLabel(approx);
                  return <td style={{ color: bal.color, fontWeight: 600 }}>{bal.text}</td>;
                })()}
                <td>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!!data.lowStock?.length && (
        <div className="card border-dueRed">
          <h3 className="font-semibold text-dueRed mb-2">कमी स्टॉक सूचना</h3>
          {data.lowStock.map((s) => <div key={s.id}>{s.category_name} - {s.subcategory_name}: {s.remaining_bories} बोऱ्या</div>)}
        </div>
      )}
    </div>
  );
}

function Card({ title, value }) {
  return <div className="card"><p className="text-sm text-textSecondary">{title}</p><p className="text-2xl mt-1 font-semibold font-numbers">{value}</p></div>;
}
