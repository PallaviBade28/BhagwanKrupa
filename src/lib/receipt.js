const WEEKDAYS_MR = ["रविवार", "सोमवार", "मंगळवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];

function fmt(n) {
  return Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(iso) {
  if (!iso) return "";
  const s = String(iso).slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function generateReceiptHtml(data) {
  const d = new Date(data.receiptDate || new Date());
  const weekday = WEEKDAYS_MR[d.getDay()];
  const udhaarLines = (data.udhaar_list || data.udhaarList || [])
    .map(
      (u) => `
      <div class="row udhaar-row" style="background:#FFEBEE;border-left:3px solid #F44336;padding:4px 6px;margin:2px 0;font-size:12px;">
        <span>• ₹${fmt(u.amount)} — ${fmtDate(u.entry_date)}${u.reason ? ` (${u.reason})` : ""}</span>
      </div>`
    )
    .join("");
  const milkLines = (data.milk_list || [])
    .map(
      (m) => `
      <div class="row milk-row" style="background:#E8F5E9;border-left:3px solid #4CAF50;padding:4px 6px;margin:2px 0;font-size:12px;display:flex;justify-content:space-between;">
        <span>${fmtDate(m.from_date)} ते ${fmtDate(m.to_date)}${Number(m.is_paid) ? " ✓" : " ⏳"}</span>
        <span>₹${fmt(m.paid_amount)}</span>
      </div>`
    )
    .join("");
  const paid = Number(data.paid_amount || 0);
  const remaining = Number(
    data.remaining_balance !== undefined
      ? data.remaining_balance
      : Number(data.total_payable || 0) - paid
  );
  const statusLine =
    data.status === "clear" || remaining <= 0
      ? "✅ हिशोब क्लिअर"
      : `⚠ ₹${fmt(Math.abs(remaining))} बाकी आहे`;
  const totalPayable = Number(data.total_payable || 0);
  const balanceRowStyle =
    totalPayable >= 0
      ? "background:#E8F5E9; font-weight:bold; font-size:15px; padding:8px 10px;"
      : "background:#FFEBEE; font-weight:bold; font-size:15px; padding:8px 10px;";

  return `
  <html>
    <head>
      <meta charset="UTF-8" />
      <style>
        body { font-family: 'Noto Sans Devanagari', sans-serif; padding: 10px; width: 80mm; font-size:13px; line-height:1.7; }
        .line { border-top: 1px dashed #999; margin: 8px 0; }
        .row { display: flex; justify-content: space-between; margin: 3px 0; }
        @media print {
          body { margin: 0; }
          .milk-row { border-left: 3px solid #000 !important; background: white !important; }
          .khad-row, .udhaar-row { border-left: 3px solid #000 !important; background: #f5f5f5 !important; }
        }
      </style>
    </head>
    <body>
      <div style="text-align:center;font-weight:600;">🌾 भगवानकृपा दूध संकलन व पशुखाद्य केंद्र 🌾</div>
      <div class="line"></div>
      <div style="font-size:11px;color:#666;text-align:center;">पावती दिनांक: ${fmtDate(data.receiptDate)} (${weekday})</div>
      <div class="row"><span>नाव: <b>${data.name}</b></span><span>क्र.: <b>${data.id}</b></span></div>
      <div style="font-size:11px;color:#666;">कालावधी: ${fmtDate(data.from_date)} ते ${fmtDate(data.to_date)}</div>
      <div class="line"></div>

      ${milkLines ? `
        <div style="font-size:11px;color:#2E7D32;font-weight:600;margin-bottom:2px;">🥛 दूध पगार नोंदी:</div>
        ${milkLines}
        <div class="row" style="font-weight:600;color:#2E7D32;padding:4px 0;">
          <span>एकूण दूध पगार</span>
          <span>₹${fmt(data.milk_total)}</span>
        </div>
      ` : `
        <div class="row milk-row" style="background:#E8F5E9; border-left:4px solid #4CAF50; padding:6px 10px; margin:2px 0;">
          <span>🥛 दूध पगार (मिळणारे)</span><span>₹${fmt(data.milk_total)}</span>
        </div>
      `}

      <div class="line"></div>

      <div class="row khad-row" style="background:#FFEBEE; border-left:4px solid #F44336; padding:6px 10px; margin:2px 0;">
        <span>🐂 खाद्य पैसे (द्यायचे)</span><span>₹${fmt(data.khad_total)}</span>
      </div>
      ${Number(data.previous_balance) > 0 ? `
        <div class="row" style="color:#C62828;">
          <span>📄 मागील बाकी</span><span>₹${fmt(data.previous_balance)}</span>
        </div>
      ` : ""}
      ${Number(data.udhaar_total) > 0 ? `
        <div style="font-size:11px;color:#C62828;font-weight:600;margin-top:4px;">💸 उधार:</div>
        ${udhaarLines || ""}
        <div class="row" style="color:#C62828;font-weight:600;">
          <span>एकूण उधार</span><span>₹${fmt(data.udhaar_total)}</span>
        </div>
      ` : ""}

      <div class="line"></div>
      <div class="row"><span>एकूण मिळकत</span><span style="color:#2E7D32;font-weight:600;">₹${fmt(data.milk_total)}</span></div>
      <div class="row"><span>एकूण देयके</span><span style="color:#C62828;font-weight:600;">₹${fmt(Number(data.khad_total) + Number(data.udhaar_total) + Number(data.previous_balance))}</span></div>
      <div class="row" style="${balanceRowStyle}">
        <span>फरक</span>
        <span style="color:${totalPayable >= 0 ? "#1B5E20" : "#C62828"}">
          ₹${fmt(Math.abs(totalPayable))} ${totalPayable >= 0 ? "मिळणारे" : "द्यायचे"}
        </span>
      </div>
      <div class="row"><span>आज दिलेले</span><span style="font-weight:600;">₹${fmt(paid)}</span></div>
      <div class="line"></div>
      <div style="text-align:center;font-weight:600;padding:8px;border-radius:4px;background:${remaining <= 0 ? "#E8F5E9" : "#FFEBEE"};color:${remaining <= 0 ? "#1B5E20" : "#B71C1C"};">
        ${statusLine}
      </div>
      <div class="line"></div>
      <div style="text-align:center;font-size:11px;color:#666;">मंजूर: भगवानकृपा मालक</div>
    </body>
  </html>
  `;
}

module.exports = { generateReceiptHtml };
