const hasElectron =
  typeof window !== "undefined" &&
  window.electronAPI &&
  typeof window.electronAPI.call === "function";

async function callWeb(channel, ...args) {
  const res = await fetch("/api/ipc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ channel, args })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `API error ${res.status}`);
  }
  return data.result;
}

async function call(channel, ...args) {
  if (hasElectron) {
    return window.electronAPI.call(channel, ...args);
  }
  if (typeof window !== "undefined") {
    return callWeb(channel, ...args);
  }
  return null;
}

const api = { call };
export default api;
