const schedule = require("node-schedule");
const { createBackup, cleanupOldBackups } = require("../src/lib/backupUtil");

function scheduleBackup({ dbPath, getBackupDir, onSuccess, checkpoint }) {
  return schedule.scheduleJob("0 23 * * *", () => {
    const backupDir = getBackupDir();
    const res = createBackup({
      dbPath,
      backupDir,
      checkpoint,
      manual: false
    });
    if (res.ok && onSuccess) onSuccess(res.at);
  });
}

module.exports = { createBackup, scheduleBackup, cleanupOldBackups };
