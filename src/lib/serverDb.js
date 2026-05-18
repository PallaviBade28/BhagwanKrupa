const path = require("path");
const fs = require("fs");
const { blobPut, blobHead } = require("./vercelBlob");

const BLOB_PATHNAME = "bhagwankrupa-dairy.db";
const isVercel = !!process.env.VERCEL;

const dbPath =
  process.env.DAIRY_DB_PATH ||
  (isVercel
    ? path.join("/tmp", "dairy.db")
    : path.join(process.cwd(), "data", "dairy.db"));

let ready = false;
let queue = Promise.resolve();

function ensureDir() {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

async function downloadFromBlob() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return false;
  try {
    const meta = await blobHead(BLOB_PATHNAME);
    if (!meta?.url) return false;
    const res = await fetch(meta.url);
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    ensureDir();
    fs.writeFileSync(dbPath, buf);
    return true;
  } catch {
    return false;
  }
}

async function uploadToBlob() {
  if (!process.env.BLOB_READ_WRITE_TOKEN || !fs.existsSync(dbPath)) return;
  try {
    const data = fs.readFileSync(dbPath);
    await blobPut(BLOB_PATHNAME, data, { allowOverwrite: true, addRandomSuffix: false });
  } catch (e) {
    console.error("[serverDb] blob upload failed:", e.message);
  }
}

async function connectOnce() {
  if (ready) return require("./db");
  ensureDir();
  if (!fs.existsSync(dbPath) || fs.statSync(dbPath).size === 0) {
    await downloadFromBlob();
  }
  const dbApi = require("./db");
  dbApi.connectDb(dbPath);
  ready = true;
  return dbApi;
}

function runWithDb(fn, { persist = true } = {}) {
  const job = async () => {
    const dbApi = await connectOnce();
    const result = await fn(dbApi);
    if (persist && isVercel) await uploadToBlob();
    return result;
  };
  const next = queue.then(job, job);
  queue = next.catch(() => {});
  return next;
}

module.exports = {
  runWithDb,
  getDbPath: () => dbPath,
  uploadToBlob
};
