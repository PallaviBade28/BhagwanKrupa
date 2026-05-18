/**
 * Lightweight Vercel Blob HTTP client (no npm package — fixes Next.js "Can't resolve" errors).
 * Set BLOB_READ_WRITE_TOKEN in Vercel project environment.
 */

const API_VERSION = "9";
const BASE = process.env.VERCEL_BLOB_API_URL || "https://blob.vercel-storage.com";

function token() {
  return process.env.BLOB_READ_WRITE_TOKEN || "";
}

function apiHeaders(extra = {}) {
  const t = token();
  if (!t) return null;
  return {
    authorization: `Bearer ${t}`,
    "x-api-version": API_VERSION,
    ...extra
  };
}

async function blobPut(pathname, data, { addRandomSuffix = false } = {}) {
  const headers = apiHeaders({
    "x-content-type": "application/octet-stream",
    "x-add-random-suffix": addRandomSuffix ? "1" : "0",
    "x-content-length": String(
      Buffer.isBuffer(data) ? data.length : data?.byteLength || 0
    )
  });
  if (!headers) return null;

  const params = new URLSearchParams({ pathname });
  const res = await fetch(`${BASE}/?${params}`, {
    method: "PUT",
    headers,
    body: data
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Blob upload failed (${res.status})`);
  }
  return res.json();
}

async function blobHead(pathname) {
  const headers = apiHeaders();
  if (!headers) return null;

  const params = new URLSearchParams({ prefix: pathname, limit: "1" });
  const res = await fetch(`${BASE}?${params}`, { headers });
  if (!res.ok) return null;

  const data = await res.json().catch(() => ({}));
  const blob = data?.blobs?.find((b) => b.pathname === pathname) || data?.blobs?.[0];
  return blob || null;
}

module.exports = { blobPut, blobHead };
