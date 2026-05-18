export function fmtMoney(v) {
  return `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function todayDate() {
  return new Date().toISOString().slice(0, 10);
}
