const WEEKDAYS_MR = ["रविवार", "सोमवार", "मंगळवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];

function fmt(n) {
  return Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function generateReceiptHtml(data) {
  const d = new Date(data.receiptDate || new Date());
  const weekday = WEEKDAYS_MR[d.getDay()];
  const udhaarLines = (data.udhaarList || [])
    .map((u) => `<div class="udhaar-row" style="background:#FFEBEE; border-left:4px solid #F44336; padding:6px 10px; margin:2px 0;">• ₹${fmt(u.amount)} - ${u.entry_date}</div>`)
    .join("");
  const statusLine =
    data.status === "clear"
      ? "स्थिती: ✅ हिशोब क्लिअर"
      : `स्थिती: ⚠ ₹${fmt(data.remaining_balance)} बाकी आहे`;
  const totalPayable = Number(data.total_payable || 0);
  const balanceRowStyle =
    totalPayable >= 0
      ? 'background:#E8F5E9; font-weight:bold; font-size:15px; padding:8px 10px;'
      : 'background:#FFEBEE; font-weight:bold; font-size:15px; padding:8px 10px;';
  return `
  <html>
    <head>
      <meta charset="UTF-8" />
      <style>
        body { font-family: 'Noto Sans Devanagari', sans-serif; padding: 10px; width: 80mm; }
        .line { border-top: 1px solid #222; margin: 8px 0; }
        .row { display: flex; justify-content: space-between; margin: 3px 0; }
        @media print {
          body { margin: 0; }
          .milk-row { border-left: 4px solid #000; background: white !important; }
          .khad-row { border-left: 4px solid #000; background: #f0f0f0 !important; }
          .udhaar-row { border-left: 4px solid #000; background: #f0f0f0 !important; }
        }
      </style>
    </head>
    <body>
      <div style="text-align:center;font-weight:600;">🌾 भगवानकृपा दूध संकलन व पशुखाद्य केंद्र 🌾</div>
      <div class="line"></div>
      <div>पावती दिनांक: ${data.receiptDate} (${weekday})</div>
      <div class="row"><span>नाव: ${data.name}</span><span>क्र.: ${data.id}</span></div>
      <div>कालावधी: ${data.from_date} - ${data.to_date}</div>
      <div class="line"></div>
      <div class="row milk-row" style="background:#E8F5E9; border-left:4px solid #4CAF50; padding:6px 10px; margin:2px 0;"><span>🥛 दूध पैसे (मिळणारे)</span><span>₹${fmt(data.milk_total)}</span></div>
      <div class="row khad-row" style="background:#FFEBEE; border-left:4px solid #F44336; padding:6px 10px; margin:2px 0;"><span>🐂 खाद्य पैसे (द्यायचे)</span><span>₹${fmt(data.khad_total)}</span></div>
      <div class="row khad-row" style="background:#FFEBEE; border-left:4px solid #F44336; padding:6px 10px; margin:2px 0;"><span>📄 मागील बाकी (द्यायचे)</span><span>₹${fmt(data.previous_balance)}</span></div>
      <div>💰 उधार:</div>
      ${udhaarLines || "<div>• नाही</div>"}
      <div>(एकूण उधार ₹${fmt(data.udhaar_total)})</div>
      <div class="line"></div>
      <div class="row"><span>एकूण मिळकत:</span><span>₹${fmt(data.milk_total)}</span></div>
      <div class="row"><span>एकूण देयके:</span><span>₹${fmt(Number(data.khad_total) + Number(data.previous_balance) + Number(data.udhaar_total))}</span></div>
      <div class="row" style="${balanceRowStyle}"><span>फरक:</span><span>₹${fmt(data.total_payable)}</span></div>
      <div class="row"><span>आज दिलेले:</span><span>₹${fmt(data.paid_amount)}</span></div>
      <div class="line"></div>
      <div>${statusLine}</div>
      <div class="line"></div>
      <div>मंजूर: भगवानकृपा मालक</div>
    </body>
  </html>
  `;
}

module.exports = { generateReceiptHtml };
