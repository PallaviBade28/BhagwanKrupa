const fs = require("fs");
const path = require("path");

const BACKUP_FILE_RE = /^dairy_backup_\d{4}-\d{2}-\d{2}(_\d{2}-\d{2}-\d{2})?\.db$/;

function getDefaultBackupDir() {
  if (process.env.VERCEL) return path.join("/tmp", "backups");
  return path.join(process.cwd(), "data", "backups");
}

function cleanupOldBackups(dir, keep = 30) {
  if (!fs.existsSync(dir)) return;
  const files = fs
    .readdirSync(dir)
    .filter((f) => BACKUP_FILE_RE.test(f))
    .sort();
  if (files.length <= keep) return;
  files.slice(0, files.length - keep).forEach((f) => {
    try {
      fs.unlinkSync(path.join(dir, f));
    } catch {
      /* ignore */
    }
  });
}

/**
 * Copy SQLite DB to backup folder (safe after WAL checkpoint).
 * @param {{ dbPath: string, backupDir?: string, checkpoint?: () => void, manual?: boolean }} opts
 */
function createBackup({ dbPath, backupDir, checkpoint, manual = false }) {
  const dir = String(backupDir || "").trim() || getDefaultBackupDir();

  if (!dbPath || !fs.existsSync(dbPath)) {
    return { ok: false, message: "डेटाबेस फाइल सापडली नाही" };
  }

  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (e) {
    return { ok: false, message: `बॅकअप फोल्डर तयार करता आला नाही: ${e.message}` };
  }

  try {
    if (typeof checkpoint === "function") checkpoint();
  } catch (e) {
    console.warn("[backup] WAL checkpoint:", e.message);
  }

  const now = new Date();
  const stamp = now.toISOString().slice(0, 10);
  const timePart = manual
    ? `_${now.toISOString().slice(11, 19).replace(/:/g, "-")}`
    : "";
  const target = path.join(dir, `dairy_backup_${stamp}${timePart}.db`);

  try {
    fs.copyFileSync(dbPath, target);
    const stat = fs.statSync(target);
    if (stat.size < 1024) {
      return { ok: false, message: "बॅकअप फाइल खूप लहान आहे — पुन्हा प्रयत्न करा" };
    }
  } catch (e) {
    return { ok: false, message: `बॅकअप कॉपी अयशस्वी: ${e.message}` };
  }

  cleanupOldBackups(dir);

  return {
    ok: true,
    target,
    at: now.toISOString(),
    message: `बॅकअप जतन: ${target}`
  };
}

function listBackups(backupDir) {
  const dir = String(backupDir || "").trim() || getDefaultBackupDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => BACKUP_FILE_RE.test(f))
    .sort()
    .reverse()
    .slice(0, 10)
    .map((f) => {
      const full = path.join(dir, f);
      const stat = fs.statSync(full);
      return { name: f, path: full, size: stat.size, mtime: stat.mtime.toISOString() };
    });
}

module.exports = {
  createBackup,
  cleanupOldBackups,
  getDefaultBackupDir,
  listBackups
};
