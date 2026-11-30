/** Storage / API: YYYY-MM-DD */
export function todayDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function firstOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/** Display: DD-MM-YYYY */
export function isoToDisplay(iso) {
  if (!iso) return "";
  const s = String(iso).slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Parse DD-MM-YYYY or DD/MM/YYYY → YYYY-MM-DD */
export function displayToIso(str) {
  const t = String(str || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (!m) return "";
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function fmtDate(iso) {
  const d = isoToDisplay(iso);
  return d || "—";
}

export function fmtDateRange(from, to) {
  const a = isoToDisplay(from);
  const b = isoToDisplay(to);
  if (!a && !b) return "—";
  if (a === b) return a;
  return `${a || "—"} ते ${b || "—"}`;
}

export function fmtMoney(v) {
  return `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
