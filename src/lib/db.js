const Database = require("better-sqlite3");
const { predictMilk } = require("./mlPredict");

let db;

function ensureColumn(tableName, columnName, columnDefSql) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  const exists = cols.some((c) => c.name === columnName);
  if (exists) return;
  db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnDefSql};`);
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmtDateDb(iso) {
  if (!iso) return "";
  const s = String(iso).slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function connectDb(dbPath) {
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  initSchema();
  seedData();
  return db;
}

function checkpointDb() {
  if (!db) return;
  db.pragma("wal_checkpoint(TRUNCATE)");
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS persons (
      id INTEGER PRIMARY KEY,
      custom_id INTEGER UNIQUE NOT NULL,
      name TEXT NOT NULL,
      mobile TEXT,
      address TEXT,
      is_active INTEGER DEFAULT 1,
      joined_date TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS milk_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_custom_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      cans INTEGER DEFAULT 0,
      liters REAL NOT NULL,
      rate REAL NOT NULL,
      amount REAL NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS khad_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_name TEXT NOT NULL,
      subcategory_name TEXT NOT NULL,
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS khad_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_custom_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      category_id INTEGER NOT NULL,
      bories INTEGER NOT NULL,
      rate REAL NOT NULL,
      amount REAL NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS udhaar_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_custom_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      amount REAL NOT NULL,
      reason TEXT,
      is_settled INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS settlements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_custom_id INTEGER NOT NULL,
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      milk_total REAL DEFAULT 0,
      khad_total REAL DEFAULT 0,
      udhaar_total REAL DEFAULT 0,
      previous_balance REAL DEFAULT 0,
      total_payable REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      remaining_balance REAL DEFAULT 0,
      settlement_date TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS khad_stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      arrival_date TEXT NOT NULL,
      total_bories INTEGER NOT NULL,
      remaining_bories INTEGER NOT NULL,
      rate_per_bori REAL NOT NULL,
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS owner_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS person_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_custom_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      description TEXT,
      debit REAL DEFAULT 0,
      credit REAL DEFAULT 0,
      reference_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS owner_auth (
      id INTEGER PRIMARY KEY,
      mobile TEXT,
      email TEXT,
      fast2sms_api_key TEXT,
      gmail_address TEXT,
      gmail_app_password TEXT,
      is_setup_complete INTEGER DEFAULT 0,
      last_otp TEXT,
      last_otp_expiry TEXT,
      last_otp_target TEXT
    );

    CREATE TABLE IF NOT EXISTS kayam_baki (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_custom_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      reason TEXT,
      set_date TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS db_meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS archived_persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      original_custom_id INTEGER,
      name TEXT,
      mobile TEXT,
      address TEXT,
      joined_date TEXT,
      deactivated_date TEXT,
      archive_reason TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const archiveCols = [
    ["milk_entries", "archive_id", "INTEGER DEFAULT NULL"],
    ["khad_entries", "archive_id", "INTEGER DEFAULT NULL"],
    ["udhaar_entries", "archive_id", "INTEGER DEFAULT NULL"],
    ["settlements", "archive_id", "INTEGER DEFAULT NULL"],
    ["person_ledger", "archive_id", "INTEGER DEFAULT NULL"]
  ];
  archiveCols.forEach(([table, col, type]) => {
    try {
      db.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run();
    } catch (e) {
      /* column may already exist */
    }
  });

  const indexes = [
    `CREATE INDEX IF NOT EXISTS idx_milk_person ON milk_entries(person_custom_id)`,
    `CREATE INDEX IF NOT EXISTS idx_khad_person ON khad_entries(person_custom_id)`,
    `CREATE INDEX IF NOT EXISTS idx_udhaar_person ON udhaar_entries(person_custom_id)`,
    `CREATE INDEX IF NOT EXISTS idx_ledger_person ON person_ledger(person_custom_id)`,
    `CREATE INDEX IF NOT EXISTS idx_ledger_type ON person_ledger(entry_type)`,
    `CREATE INDEX IF NOT EXISTS idx_milk_date ON milk_entries(from_date)`,
    `CREATE INDEX IF NOT EXISTS idx_khad_date ON khad_entries(entry_date)`
  ];
  indexes.forEach((sql) => {
    try {
      db.prepare(sql).run();
    } catch (e) {
      /* ignore */
    }
  });

  // Safe migrations (old DBs)
  ensureColumn("milk_entries", "from_date", "from_date TEXT");
  ensureColumn("milk_entries", "to_date", "to_date TEXT");
  ensureColumn("milk_entries", "is_paid", "is_paid INTEGER DEFAULT 0");
  ensureColumn("milk_entries", "paid_amount", "paid_amount REAL DEFAULT 0");
  ensureColumn("khad_categories", "rate_per_bori", "rate_per_bori REAL DEFAULT 0");
  ensureColumn("khad_entries", "hamali_charges", "hamali_charges REAL DEFAULT 0");
  ensureColumn("milk_entries", "is_deleted", "is_deleted INTEGER DEFAULT 0");
  ensureColumn("khad_entries", "is_deleted", "is_deleted INTEGER DEFAULT 0");
  ensureColumn("udhaar_entries", "is_deleted", "is_deleted INTEGER DEFAULT 0");
  ensureColumn("khad_stock", "is_deleted", "is_deleted INTEGER DEFAULT 0");
  ensureColumn("person_ledger", "is_deleted", "is_deleted INTEGER DEFAULT 0");
  ensureColumn("settlements", "is_deleted", "is_deleted INTEGER DEFAULT 0");

  const columnsToAdd = [
    `ALTER TABLE person_ledger ADD COLUMN is_deleted INTEGER DEFAULT 0`,
    `ALTER TABLE milk_entries ADD COLUMN is_deleted INTEGER DEFAULT 0`,
    `ALTER TABLE khad_entries ADD COLUMN is_deleted INTEGER DEFAULT 0`,
    `ALTER TABLE udhaar_entries ADD COLUMN is_deleted INTEGER DEFAULT 0`
  ];
  columnsToAdd.forEach((sql) => {
    try {
      db.prepare(sql).run();
    } catch (e) {
      /* column may already exist */
    }
  });

  const defaults = [
    ["owner_name", "भगवानकृपा दूध संकलन व पशुखाद्य केंद्र"],
    ["owner_mobile", ""],
    ["low_stock_alert_threshold", "5"],
    ["backup_path", ""],
    ["owner_pin", "1234"],
    ["last_backup_at", ""]
  ];
  const ins = db.prepare("INSERT OR IGNORE INTO owner_settings(key, value) VALUES (?, ?)");
  defaults.forEach((d) => ins.run(...d));

  db.prepare("INSERT OR IGNORE INTO owner_settings(key, value) VALUES ('page_password', '0000')").run();
  db.prepare("INSERT OR IGNORE INTO owner_settings(key, value) VALUES ('deletion_pin', '2805')").run();
  db.prepare(
    "INSERT OR IGNORE INTO owner_settings(key, value) VALUES ('owner_panel_password', '@Pallavi2805')"
  ).run();
  db.prepare(
    `UPDATE owner_settings SET value = '@Pallavi2805'
     WHERE key = 'owner_panel_password' AND (value IS NULL OR value = '')`
  ).run();

  db.prepare("INSERT OR IGNORE INTO owner_auth (id) VALUES (1)").run();

  purgeStaleLedgerRows();
}

/** Remove soft-deleted and empty ghost rows left by older delete logic */
function purgeStaleLedgerRows() {
  try {
    const soft = db.prepare(`
      DELETE FROM person_ledger WHERE COALESCE(is_deleted, 0) = 1
    `).run();
    const ghosts = db.prepare(`
      DELETE FROM person_ledger
      WHERE COALESCE(is_deleted, 0) = 0
      AND ABS(COALESCE(debit, 0)) < 0.01
      AND ABS(COALESCE(credit, 0)) < 0.01
    `).run();
    if (soft.changes > 0 || ghosts.changes > 0) {
      console.log(
        "[DB] purged stale ledger rows:",
        soft.changes,
        "soft-deleted,",
        ghosts.changes,
        "ghost"
      );
    }
  } catch (e) {
    console.warn("[DB] purgeStaleLedgerRows:", e.message);
  }
}

function getOwnerSetting(key) {
  return db.prepare("SELECT value FROM owner_settings WHERE key = ?").get(key);
}

function setOwnerSetting(key, value) {
  db.prepare("INSERT OR REPLACE INTO owner_settings (key, value) VALUES (?, ?)").run(key, String(value));
  return { success: true };
}

function getDeletionPin() {
  try {
    const row = db.prepare(`
      SELECT value FROM owner_settings
      WHERE key = 'deletion_pin'
    `).get();
    console.log("[DB] getDeletionPin:", row?.value);
    return row?.value || "2805";
  } catch (e) {
    console.error("[DB] getDeletionPin error:", e);
    return "2805";
  }
}

function setDeletionPin(pin) {
  try {
    db.prepare(`
      INSERT OR REPLACE INTO owner_settings (key, value)
      VALUES ('deletion_pin', ?)
    `).run(String(pin));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function deleteLedgerEntry(id) {
  console.log("[DB] deleteLedgerEntry called with id:", id);

  if (!id) {
    console.error("[DB] deleteLedgerEntry: no id provided");
    return { ok: false, error: "ID नाही" };
  }

  try {
    const entry = db.prepare(`
      SELECT id, person_custom_id, entry_type, debit, credit, reference_id
      FROM person_ledger
      WHERE id = ?
    `).get(Number(id));

    console.log("[DB] Entry found:", entry);

    if (!entry) {
      return { ok: false, error: "Entry सापडली नाही" };
    }

    const remove = db.transaction(() => {
      const refId = entry.reference_id;
      const type = entry.entry_type;

      if (refId) {
        if (type === "milk_payment") {
          db.prepare("DELETE FROM milk_entries WHERE id = ?").run(refId);
          db.prepare(`
            DELETE FROM person_ledger
            WHERE reference_id = ? AND entry_type = 'milk_payment'
          `).run(refId);
        } else if (type === "khad_purchase") {
          const khad = db.prepare("SELECT * FROM khad_entries WHERE id = ?").get(refId);
          if (khad) {
            restoreStockFifo(khad.category_id, khad.bories);
          }
          db.prepare("DELETE FROM khad_entries WHERE id = ?").run(refId);
          db.prepare(`
            DELETE FROM person_ledger
            WHERE reference_id = ? AND entry_type = 'khad_purchase'
          `).run(refId);
        } else if (type === "udhaar") {
          db.prepare("DELETE FROM udhaar_entries WHERE id = ?").run(refId);
          db.prepare(`
            DELETE FROM person_ledger
            WHERE reference_id = ? AND entry_type = 'udhaar'
          `).run(refId);
        } else if (type === "settlement") {
          db.prepare("DELETE FROM settlements WHERE id = ?").run(refId);
          db.prepare(`
            DELETE FROM person_ledger
            WHERE reference_id = ? AND entry_type = 'settlement'
          `).run(refId);
        } else {
          db.prepare("DELETE FROM person_ledger WHERE id = ?").run(Number(id));
        }
      } else {
        db.prepare("DELETE FROM person_ledger WHERE id = ?").run(Number(id));
      }
    });

    remove();

    const stillThere = db.prepare("SELECT id FROM person_ledger WHERE id = ?").get(Number(id));
    if (stillThere) {
      return { ok: false, error: "हटवता आले नाही" };
    }

    console.log("[DB] Permanently deleted ledger entry:", id);
    return { ok: true };
  } catch (e) {
    console.error("[DB] deleteLedgerEntry error:", e);
    return { ok: false, error: e.message };
  }
}

function getOwnerAuth() {
  return db.prepare("SELECT * FROM owner_auth WHERE id = 1").get();
}

function updateOwnerAuth(data) {
  const keys = Object.keys(data || {});
  if (!keys.length) return { ok: true };
  const fields = keys.map((k) => `${k} = ?`).join(", ");
  const values = keys.map((k) => data[k]);
  db.prepare(`UPDATE owner_auth SET ${fields} WHERE id = 1`).run(...values);
  return { ok: true };
}

function saveOTP(otp, target) {
  const expiry = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  db.prepare(`
    UPDATE owner_auth
    SET last_otp = ?, last_otp_expiry = ?, last_otp_target = ?
    WHERE id = 1
  `).run(String(otp), expiry, String(target || ""));
}

function verifyOTP(enteredOtp) {
  const auth = db.prepare(
    "SELECT last_otp, last_otp_expiry FROM owner_auth WHERE id = 1"
  ).get();
  if (!auth?.last_otp) return { valid: false, reason: "OTP नाही" };

  const now = new Date();
  const expiry = new Date(auth.last_otp_expiry);
  if (now > expiry) return { valid: false, reason: "OTP कालबाह्य" };
  if (String(auth.last_otp) !== String(enteredOtp)) {
    return { valid: false, reason: "चुकीचा OTP" };
  }

  db.prepare(`
    UPDATE owner_auth
    SET last_otp = NULL, last_otp_expiry = NULL
    WHERE id = 1
  `).run();
  return { valid: true };
}

function addLedgerEntry(personId, date, type, description, debit, credit, refId) {
  db.prepare(`
    INSERT INTO person_ledger
    (person_custom_id, entry_date, entry_type, description, debit, credit, reference_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(personId, date, type, description, Number(debit || 0), Number(credit || 0), refId || null);
}

// Positive net = recoverable from person (udhaar − milk salary − other credits + other debits)
function netLedgerBalanceSum(alias) {
  const p = alias ? `${alias}.` : "";
  return `COALESCE(SUM(
    CASE
      WHEN ${p}entry_type = 'udhaar' THEN ${p}debit
      WHEN ${p}entry_type = 'milk_payment' THEN -(CASE WHEN ${p}credit > 0 THEN ${p}credit ELSE ${p}debit END)
      WHEN ${p}entry_type = 'khad_purchase' THEN -${p}credit
      WHEN ${p}entry_type = 'settlement' THEN -${p}credit
      ELSE ${p}debit - ${p}credit
    END
  ), 0)`;
}

function milkLedgerAmountSum(alias) {
  const p = alias ? `${alias}.` : "";
  return `COALESCE(SUM(
    CASE WHEN ${p}entry_type = 'milk_payment'
    THEN (CASE WHEN ${p}credit > 0 THEN ${p}credit ELSE ${p}debit END)
    ELSE 0 END
  ), 0)`;
}

function getPersonBalance(personId) {
  return db.prepare(`
    SELECT
      COALESCE(SUM(debit), 0) as total_debit,
      COALESCE(SUM(credit), 0) as total_credit,
      ${netLedgerBalanceSum()} as net_balance
    FROM person_ledger
    WHERE person_custom_id = ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
  `).get(personId);
}

function getLedgerByPerson(personId) {
  return db.prepare(`
    SELECT *,
      (SELECT ${netLedgerBalanceSum("p2")}
       FROM person_ledger p2
       WHERE p2.person_custom_id = p1.person_custom_id
         AND p2.id <= p1.id
         AND COALESCE(p2.is_deleted, 0) = 0
         AND (p2.archive_id IS NULL OR p2.archive_id = 0)) as running_balance
    FROM person_ledger p1
    WHERE person_custom_id = ?
    AND COALESCE(p1.is_deleted, 0) = 0
    AND (p1.archive_id IS NULL OR p1.archive_id = 0)
    ORDER BY entry_date DESC, id DESC
  `).all(personId);
}

function getAllPersonBalances() {
  return db.prepare(`
    SELECT
      p.custom_id,
      p.name,
      COALESCE(SUM(l.debit), 0) as total_debit,
      COALESCE(SUM(l.credit), 0) as total_credit,
      ${netLedgerBalanceSum("l")} as net_balance
    FROM persons p
    LEFT JOIN person_ledger l ON p.custom_id = l.person_custom_id
      AND COALESCE(l.is_deleted, 0) = 0
      AND (l.archive_id IS NULL OR l.archive_id = 0)
    WHERE p.is_active = 1
    GROUP BY p.custom_id, p.name
    ORDER BY p.custom_id
  `).all();
}

function seedData() {
  const count = db.prepare("SELECT COUNT(*) c FROM persons").get().c;
  if (count > 0) return;
  const p = db.prepare("INSERT INTO persons(custom_id,name,mobile,address,joined_date) VALUES (?,?,?,?,?)");
  [
    [1, "राजू शिंदे", "9876543210", "गाव 1", "2025-01-01"],
    [2, "संतोष पाटील", "9876543211", "गाव 2", "2025-01-03"],
    [3, "विठ्ठल मोरे", "9876543212", "गाव 3", "2025-01-05"],
    [4, "शंकर जाधव", "9876543213", "गाव 4", "2025-01-07"],
    [5, "महादेव कदम", "9876543214", "गाव 5", "2025-01-09"]
  ].forEach((row) => p.run(...row));
  const cat = db.prepare("INSERT INTO khad_categories(category_name, subcategory_name, rate_per_bori) VALUES (?,?,?)");
  [
    ["जनावर खाद्य", "स्टार्टर", 1200],
    ["जनावर खाद्य", "ग्रोवर", 1350],
    ["खनिज मिश्रण", "मिनरल मिक्स", 900],
    ["भुसी", "गहू भुसी", 650]
  ].forEach((c) => cat.run(...c));
  const milk = db.prepare("INSERT INTO milk_entries(person_custom_id,entry_date,cans,liters,rate,amount) VALUES (?,?,?,?,?,?)");
  for (let i = 10; i >= 1; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const d = date.toISOString().slice(0, 10);
    for (let person = 1; person <= 5; person += 1) {
      const liters = 8 + person + (10 - i) * 0.2;
      const rate = 38;
      milk.run(person, d, 1, liters, rate, liters * rate);
    }
  }
  const stock = db.prepare("INSERT INTO khad_stock(category_id,arrival_date,total_bories,remaining_bories,rate_per_bori,notes) VALUES (?,?,?,?,?,?)");
  stock.run(1, today(), 50, 14, 1200, "सुरुवातीचा स्टॉक");
  stock.run(2, today(), 45, 4, 1350, "कमी स्टॉक");
  stock.run(3, today(), 30, 18, 900, "");
  const ke = db.prepare("INSERT INTO khad_entries(person_custom_id,entry_date,category_id,bories,rate,amount,hamali_charges) VALUES (?,?,?,?,?,?,?)");
  ke.run(2, today(), 1, 2, 1200, 2400, 0);
  ke.run(4, today(), 2, 1, 1350, 1350, 0);
  db.prepare("UPDATE khad_stock SET remaining_bories = remaining_bories - 2 WHERE category_id=1").run();
  db.prepare("UPDATE khad_stock SET remaining_bories = remaining_bories - 1 WHERE category_id=2").run();
  const u = db.prepare("INSERT INTO udhaar_entries(person_custom_id,entry_date,amount,reason,is_settled) VALUES (?,?,?,?,0)");
  u.run(3, today(), 1500, "औषध");
  u.run(5, today(), 700, "वाहतूक");
}

function getDashboardData() {
  const t = today();

  const todayMilk = db.prepare(`
    SELECT
      COALESCE(SUM(paid_amount), 0) as total,
      COUNT(DISTINCT person_custom_id) as farmers
    FROM milk_entries
    WHERE (from_date = ? OR to_date = ? OR entry_date = ?)
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
  `).get(t, t, t);

  const todayKhad = db.prepare(`
    SELECT COALESCE(
      SUM(amount + COALESCE(hamali_charges, 0)), 0
    ) as total
    FROM khad_entries
    WHERE entry_date = ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
  `).get(t);

  const pendingPersons = db.prepare(`
    SELECT COUNT(*) as count FROM (
      SELECT person_custom_id
      FROM person_ledger
      WHERE COALESCE(is_deleted, 0) = 0
      AND (archive_id IS NULL)
      GROUP BY person_custom_id
      HAVING ABS(COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0)) > 0.01
    )
  `).get();

  const recentTx = db.prepare(`
    SELECT
      l.id,
      l.person_custom_id,
      l.entry_date,
      l.entry_type,
      l.description,
      l.debit,
      l.credit,
      l.created_at,
      p.name as person_name,
      (
        SELECT COALESCE(SUM(l2.debit), 0) - COALESCE(SUM(l2.credit), 0)
        FROM person_ledger l2
        WHERE l2.person_custom_id = l.person_custom_id
        AND COALESCE(l2.is_deleted, 0) = 0
        AND (l2.archive_id IS NULL)
      ) as current_balance
    FROM person_ledger l
    LEFT JOIN persons p
      ON l.person_custom_id = p.custom_id
    WHERE COALESCE(l.is_deleted, 0) = 0
    AND (l.archive_id IS NULL)
    AND (
      ABS(COALESCE(l.debit, 0)) > 0.01
      OR ABS(COALESCE(l.credit, 0)) > 0.01
    )
    AND NOT EXISTS (
      SELECT 1 FROM milk_entries m
      WHERE l.entry_type = 'milk_payment'
      AND l.reference_id = m.id
      AND COALESCE(m.is_deleted, 0) = 1
    )
    AND NOT EXISTS (
      SELECT 1 FROM khad_entries k
      WHERE l.entry_type = 'khad_purchase'
      AND l.reference_id = k.id
      AND COALESCE(k.is_deleted, 0) = 1
    )
    AND NOT EXISTS (
      SELECT 1 FROM udhaar_entries u
      WHERE l.entry_type = 'udhaar'
      AND l.reference_id = u.id
      AND COALESCE(u.is_deleted, 0) = 1
    )
    ORDER BY l.created_at DESC, l.id DESC
    LIMIT 50
  `).all();

  const personBalances = db.prepare(`
    SELECT
      l.person_custom_id,
      p.name as person_name,
      COALESCE(SUM(CASE WHEN l.entry_type = 'milk_payment'
        THEN l.debit ELSE 0 END), 0) as milk_total,
      COALESCE(SUM(CASE WHEN l.entry_type = 'khad_purchase'
        THEN l.credit ELSE 0 END), 0) as khad_total,
      COALESCE(SUM(CASE WHEN l.entry_type = 'udhaar'
        THEN l.debit ELSE 0 END), 0) as udhaar_total,
      COALESCE(SUM(CASE WHEN l.entry_type = 'settlement'
        THEN l.credit ELSE 0 END), 0) as settlement_total,
      COALESCE(SUM(l.debit), 0) - COALESCE(SUM(l.credit), 0) as balance
    FROM person_ledger l
    LEFT JOIN persons p
      ON l.person_custom_id = p.custom_id
    WHERE COALESCE(l.is_deleted, 0) = 0
    AND (l.archive_id IS NULL)
    AND p.is_active = 1
    GROUP BY l.person_custom_id, p.name
    ORDER BY MAX(l.created_at) DESC
    LIMIT 20
  `).all();

  const lowStockThreshold = Number(getSetting("low_stock_alert_threshold") || 5);
  const lowStock = db.prepare(`
    SELECT s.*, c.category_name, c.subcategory_name
    FROM khad_stock s JOIN khad_categories c ON c.id=s.category_id
    WHERE s.remaining_bories <= ?
      AND COALESCE(s.is_deleted, 0) = 0
  `).all(lowStockThreshold);

  return {
    todayLiters: todayMilk.total || 0,
    todayFarmers: todayMilk.farmers || 0,
    todayKhadSale: todayKhad.total || 0,
    pendingCount: pendingPersons.count || 0,
    recentTransactions: recentTx || [],
    personBalances: personBalances || [],
    lowStock
  };
}

function getDashboard() {
  return getDashboardData();
}

function searchPersons(q) {
  if (!q) return [];
  return db.prepare("SELECT * FROM persons WHERE is_active=1 AND (name LIKE ? OR custom_id = ?) LIMIT 10").all(`%${q}%`, Number(q) || -1);
}

function addMilkEntry(data) {
  const t = today();
  const fromDate = data.from_date || t;
  const toDate = data.to_date || t;
  const paidAmount = Number(data.paid_amount) || 0;
  const isPaid = data.is_paid ? 1 : 0;

  const result = db.prepare(`
    INSERT INTO milk_entries
    (person_custom_id, from_date, to_date,
     paid_amount, is_paid, entry_date, is_deleted,
     cans, liters, rate, amount)
    VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0)
  `).run(
    data.person_custom_id,
    fromDate,
    toDate,
    paidAmount,
    isPaid,
    t
  );

  const entryId = result.lastInsertRowid;

  db.prepare(`
    INSERT INTO person_ledger
    (person_custom_id, entry_date, entry_type,
     description, debit, credit, reference_id,
     is_deleted)
    VALUES (?, ?, 'milk_payment', ?, 0, ?, ?, 0)
  `).run(
    data.person_custom_id,
    t,
    `दूध पगार: ${fmtDateDb(fromDate)} ते ${fmtDateDb(toDate)}`,
    paidAmount,
    entryId
  );

  return { ok: true, id: entryId };
}

function getMilkByPerson(personId) {
  return db.prepare(`
    SELECT * FROM milk_entries
    WHERE person_custom_id = ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
    ORDER BY from_date DESC, id DESC
  `).all(personId);
}

function addKhadEntry(payload) {
  const baseAmount = Number(payload.bories) * Number(payload.rate);
  const hamali = Number(payload.hamali_charges || 0);
  const boriesSold = Number(payload.bories || 0);
  const categoryId = Number(payload.category_id);

  let insertedId = null;
  const tx = db.transaction(() => {
    const ins = db.prepare("INSERT INTO khad_entries(person_custom_id,entry_date,category_id,bories,rate,amount,hamali_charges) VALUES (?,?,?,?,?,?,?)")
      .run(payload.person_custom_id, payload.entry_date, categoryId, boriesSold, payload.rate, baseAmount, hamali);
    insertedId = Number(ins.lastInsertRowid);

    // FIFO stock decrement across multiple batches
    let remainingToDeduct = boriesSold;
    const getOldest = db.prepare(`
      SELECT id, remaining_bories
      FROM khad_stock
      WHERE category_id = ?
        AND COALESCE(is_deleted, 0) = 0
        AND remaining_bories > 0
      ORDER BY arrival_date ASC
      LIMIT 1
    `);
    const updateBatch = db.prepare("UPDATE khad_stock SET remaining_bories = ? WHERE id = ?");

    while (remainingToDeduct > 0) {
      const batch = getOldest.get(categoryId);
      if (!batch) break;
      const avail = Number(batch.remaining_bories || 0);
      if (avail >= remainingToDeduct) {
        updateBatch.run(avail - remainingToDeduct, batch.id);
        remainingToDeduct = 0;
      } else {
        updateBatch.run(0, batch.id);
        remainingToDeduct -= avail;
      }
    }

    const cat = db.prepare("SELECT category_name, subcategory_name FROM khad_categories WHERE id=?").get(categoryId);
    const itemName = `${cat?.category_name || ""} ${cat?.subcategory_name || ""}`.trim();
    addLedgerEntry(
      payload.person_custom_id,
      payload.entry_date,
      "khad_purchase",
      `पशुखाद्य: ${itemName} × ${boriesSold} बोऱ्या`,
      0,
      baseAmount + hamali,
      insertedId
    );
  });

  tx();

  const oldestAfter = db.prepare(`
    SELECT s.remaining_bories, c.category_name, c.subcategory_name
    FROM khad_stock s
    JOIN khad_categories c ON s.category_id = c.id
    WHERE s.category_id = ?
    ORDER BY s.arrival_date ASC
    LIMIT 1
  `).get(categoryId);

  const thresholdRow = db.prepare("SELECT value FROM owner_settings WHERE key = 'low_stock_alert_threshold'").get();
  const threshold = Number(thresholdRow?.value || 5);
  const remainingBories = Number(oldestAfter?.remaining_bories ?? 0);

  return {
    success: true,
    amount: baseAmount,
    hamali_charges: hamali,
    total: baseAmount + hamali,
    low_stock_alert: remainingBories <= threshold,
    remaining_bories: remainingBories,
    category_name: oldestAfter?.category_name || "",
    subcategory_name: oldestAfter?.subcategory_name || ""
  };
}

function addUdhaar(payload) {
  const res = db.prepare("INSERT INTO udhaar_entries(person_custom_id,entry_date,amount,reason,is_settled) VALUES (?,?,?,?,0)")
    .run(payload.person_custom_id, payload.entry_date, payload.amount, payload.reason || "");
  addLedgerEntry(
    payload.person_custom_id,
    payload.entry_date,
    "udhaar",
    `उधार${payload.reason ? ": " + payload.reason : ""}`,
    Number(payload.amount || 0),
    0,
    Number(res.lastInsertRowid)
  );
  return { ok: true };
}

function getTodayTables() {
  const t = today();
  return {
    milk: getTodayMilkEntries(t),
    khad: getTodayKhadEntries(t)
  };
}

function deductStockFifo(categoryId, boriesToDeduct) {
  let remaining = Number(boriesToDeduct || 0);
  const getOldest = db.prepare(`
    SELECT id, remaining_bories
    FROM khad_stock
    WHERE category_id = ?
      AND COALESCE(is_deleted, 0) = 0
      AND remaining_bories > 0
    ORDER BY arrival_date ASC
    LIMIT 1
  `);
  const updateBatch = db.prepare("UPDATE khad_stock SET remaining_bories = ? WHERE id = ?");
  while (remaining > 0) {
    const batch = getOldest.get(categoryId);
    if (!batch) break;
    const avail = Number(batch.remaining_bories || 0);
    if (avail >= remaining) {
      updateBatch.run(avail - remaining, batch.id);
      remaining = 0;
    } else {
      updateBatch.run(0, batch.id);
      remaining -= avail;
    }
  }
}

function restoreStockFifo(categoryId, boriesToRestore) {
  let remaining = Number(boriesToRestore || 0);
  const batches = db.prepare(`
    SELECT id, total_bories, remaining_bories
    FROM khad_stock
    WHERE category_id = ?
      AND COALESCE(is_deleted, 0) = 0
    ORDER BY arrival_date DESC
  `).all(categoryId);
  const updateBatch = db.prepare("UPDATE khad_stock SET remaining_bories = ? WHERE id = ?");
  for (const batch of batches) {
    if (remaining <= 0) break;
    const cap = Number(batch.total_bories) - Number(batch.remaining_bories);
    if (cap <= 0) continue;
    const add = Math.min(remaining, cap);
    updateBatch.run(Number(batch.remaining_bories) + add, batch.id);
    remaining -= add;
  }
  if (remaining > 0 && batches[0]) {
    updateBatch.run(Number(batches[0].remaining_bories) + remaining, batches[0].id);
  }
}

function deleteMilkEntry(id) {
  const ledger = db.prepare(`
    SELECT id FROM person_ledger
    WHERE reference_id = ? AND entry_type = 'milk_payment'
    LIMIT 1
  `).get(id);
  db.prepare("DELETE FROM milk_entries WHERE id = ?").run(id);
  db.prepare(`
    DELETE FROM person_ledger
    WHERE reference_id = ? AND entry_type = 'milk_payment'
  `).run(id);
  if (ledger?.id) {
    db.prepare("DELETE FROM person_ledger WHERE id = ?").run(ledger.id);
  }
  return { ok: true };
}

function updateMilkEntry(data) {
  const isPaid = data.is_paid ? 1 : 0;
  const paidAmount = Number(data.paid_amount || 0);
  db.prepare(`
    UPDATE milk_entries
    SET person_custom_id = ?,
        from_date = ?,
        to_date = ?,
        paid_amount = ?,
        is_paid = ?
    WHERE id = ?
  `).run(
    data.person_custom_id,
    data.from_date,
    data.to_date,
    paidAmount,
    isPaid,
    data.id
  );
  db.prepare(`
    UPDATE person_ledger
    SET credit = ?,
        debit = 0,
        entry_date = ?,
        description = ?,
        person_custom_id = ?
    WHERE reference_id = ?
    AND entry_type = 'milk_payment'
  `).run(
    paidAmount,
    data.from_date,
    `दूध पगार: ${fmtDateDb(data.from_date)} ते ${fmtDateDb(data.to_date)}`,
    data.person_custom_id,
    data.id
  );
  return { ok: true };
}

function getTodayMilkEntries(date) {
  const d = date || today();
  return db.prepare(`
    SELECT m.*, p.name as person_name
    FROM milk_entries m
    LEFT JOIN persons p
      ON m.person_custom_id = p.custom_id
    WHERE (m.from_date = ? OR m.to_date = ?
           OR m.entry_date = ?)
    AND COALESCE(m.is_deleted, 0) = 0
    AND (m.archive_id IS NULL)
    ORDER BY m.id DESC
  `).all(d, d, d);
}

function deleteKhadEntry(id) {
  const entry = db.prepare("SELECT * FROM khad_entries WHERE id = ?").get(id);
  if (entry) {
    restoreStockFifo(entry.category_id, entry.bories);
    db.prepare("DELETE FROM khad_entries WHERE id = ?").run(id);
    db.prepare(`
      DELETE FROM person_ledger
      WHERE reference_id = ? AND entry_type = 'khad_purchase'
    `).run(id);
  }
  return { ok: true };
}

function updateKhadEntry(data) {
  const old = db.prepare("SELECT * FROM khad_entries WHERE id = ?").get(data.id);
  const baseAmount = Number(data.bories) * Number(data.rate);
  const hamali = Number(data.hamali_charges || 0);

  if (old) {
    restoreStockFifo(old.category_id, old.bories);
    deductStockFifo(data.category_id, data.bories);
  }

  db.prepare(`
    UPDATE khad_entries
    SET person_custom_id = ?,
        category_id = ?,
        bories = ?,
        rate = ?,
        amount = ?,
        hamali_charges = ?,
        entry_date = ?
    WHERE id = ?
  `).run(
    data.person_custom_id,
    data.category_id,
    data.bories,
    data.rate,
    baseAmount,
    hamali,
    data.entry_date,
    data.id
  );

  db.prepare(`
    UPDATE person_ledger
    SET credit = ?,
        entry_date = ?,
        person_custom_id = ?
    WHERE reference_id = ?
    AND entry_type = 'khad_purchase'
  `).run(
    baseAmount + hamali,
    data.entry_date,
    data.person_custom_id,
    data.id
  );

  return { ok: true };
}

function getTodayKhadEntries(date) {
  return db.prepare(`
    SELECT k.*,
      p.name as person_name,
      c.category_name,
      c.subcategory_name
    FROM khad_entries k
    LEFT JOIN persons p ON k.person_custom_id = p.custom_id
    LEFT JOIN khad_categories c ON k.category_id = c.id
    WHERE k.entry_date = ?
    AND COALESCE(k.is_deleted, 0) = 0
    AND (k.archive_id IS NULL)
    ORDER BY k.id DESC
  `).all(date);
}

function deleteUdhaarEntry(id) {
  db.prepare("DELETE FROM udhaar_entries WHERE id = ?").run(id);
  db.prepare(`
    DELETE FROM person_ledger
    WHERE reference_id = ? AND entry_type = 'udhaar'
  `).run(id);
  return { ok: true };
}

function updateUdhaarEntry(data) {
  const id = Number(data.id);
  db.prepare(`
    UPDATE udhaar_entries
    SET person_custom_id = ?,
        amount = ?,
        entry_date = ?,
        reason = ?
    WHERE id = ?
  `).run(
    data.person_custom_id,
    data.amount,
    data.entry_date,
    data.reason || "",
    id
  );

  db.prepare(`
    UPDATE person_ledger
    SET debit = ?,
        entry_date = ?,
        person_custom_id = ?,
        description = ?
    WHERE reference_id = ?
    AND entry_type = 'udhaar'
  `).run(
    data.amount,
    data.entry_date,
    data.person_custom_id,
    `उधार${data.reason ? ": " + data.reason : ""}`,
    id
  );

  return { ok: true };
}

function getAllUdhaarEntries() {
  return db.prepare(`
    SELECT u.*, p.name as person_name
    FROM udhaar_entries u
    LEFT JOIN persons p ON u.person_custom_id = p.custom_id
    WHERE COALESCE(u.is_deleted, 0) = 0
    AND (u.archive_id IS NULL)
    ORDER BY u.entry_date DESC, u.id DESC
  `).all();
}

function deleteStockEntry(id) {
  db.prepare("UPDATE khad_stock SET is_deleted = 1 WHERE id = ?").run(id);
  return { ok: true };
}

function getStockRowById(id) {
  return db.prepare(`
    SELECT
      s.id,
      s.category_id,
      s.arrival_date,
      s.total_bories,
      s.remaining_bories,
      s.rate_per_bori,
      s.notes,
      c.category_name,
      c.subcategory_name,
      CASE
        WHEN s.total_bories > 0
        THEN ROUND(s.remaining_bories * 100.0 / s.total_bories)
        ELSE 0
      END as pct_remaining
    FROM khad_stock s
    JOIN khad_categories c ON s.category_id = c.id
    WHERE s.id = ?
      AND COALESCE(s.is_deleted, 0) = 0
  `).get(id);
}

function updateStockEntry(data) {
  const id = Number(data.id);
  if (!id) return { ok: false, error: "Invalid stock id" };

  const total = Number(data.total_bories);
  const remaining = Number(data.remaining_bories);
  const rate = Number(data.rate_per_bori);

  const result = db.prepare(`
    UPDATE khad_stock
    SET total_bories = ?,
        remaining_bories = ?,
        rate_per_bori = ?,
        arrival_date = ?,
        notes = ?
    WHERE id = ?
      AND COALESCE(is_deleted, 0) = 0
  `).run(
    total,
    remaining,
    rate,
    data.arrival_date,
    data.notes || "",
    id
  );

  if (result.changes === 0) {
    return { ok: false, error: "Stock record not found" };
  }

  if (data.category_id) {
    db.prepare(`
      UPDATE khad_categories
      SET rate_per_bori = ?
      WHERE id = ?
    `).run(rate, Number(data.category_id));
  }

  const row = getStockRowById(id);
  return { ok: true, row };
}

function getCategories() {
  return db.prepare("SELECT * FROM khad_categories WHERE is_active=1 ORDER BY category_name, subcategory_name").all();
}

function getAllCategories() {
  return db.prepare("SELECT * FROM khad_categories ORDER BY is_active DESC, category_name, subcategory_name").all();
}

function addCategory(payload) {
  db.prepare("INSERT INTO khad_categories(category_name, subcategory_name, rate_per_bori, is_active) VALUES (?,?,?,1)")
    .run(payload.category_name, payload.subcategory_name, Number(payload.rate_per_bori || 0));
  return { ok: true };
}

function updateCategory(payload) {
  db.prepare("UPDATE khad_categories SET category_name=?, subcategory_name=?, rate_per_bori=? WHERE id=?")
    .run(payload.category_name, payload.subcategory_name, Number(payload.rate_per_bori || 0), payload.id);
  return { ok: true };
}

function deleteCategory(id) {
  db.prepare("UPDATE khad_categories SET is_active=0 WHERE id=?").run(id);
  return { ok: true };
}

function getRateForCategory(categoryId) {
  const row = db.prepare("SELECT rate_per_bori FROM khad_stock WHERE category_id=? ORDER BY id DESC LIMIT 1").get(categoryId);
  return row?.rate_per_bori || 0;
}

function calculateSettlement(data) {
  const personId = data.person_custom_id ?? data.personId;

  const milkTotal = db.prepare(`
    SELECT COALESCE(SUM(paid_amount), 0) as total
    FROM milk_entries
    WHERE person_custom_id = ?
    AND from_date >= ?
    AND to_date <= ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
  `).get(personId, data.from_date, data.to_date);

  const khadTotal = db.prepare(`
    SELECT COALESCE(
      SUM(amount + COALESCE(hamali_charges,0)), 0
    ) as total
    FROM khad_entries
    WHERE person_custom_id = ?
    AND entry_date >= ?
    AND entry_date <= ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
  `).get(personId, data.from_date, data.to_date);

  const udhaarTotal = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM udhaar_entries
    WHERE person_custom_id = ?
    AND is_settled = 0
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
  `).get(personId);

  const lastSettlement = db.prepare(`
    SELECT remaining_balance
    FROM settlements
    WHERE person_custom_id = ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
    ORDER BY settlement_date DESC
    LIMIT 1
  `).get(personId);

  const udhaarList = db.prepare(`
    SELECT amount, entry_date, reason
    FROM udhaar_entries
    WHERE person_custom_id = ?
    AND is_settled = 0
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
    ORDER BY entry_date ASC
  `).all(personId);

  const milkList = db.prepare(`
    SELECT from_date, to_date, paid_amount, is_paid
    FROM milk_entries
    WHERE person_custom_id = ?
    AND from_date >= ?
    AND to_date <= ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL)
    ORDER BY from_date ASC
  `).all(personId, data.from_date, data.to_date);

  const milk = milkTotal?.total || 0;
  const khad = khadTotal?.total || 0;
  const udhaar = udhaarTotal?.total || 0;
  const prev = lastSettlement?.remaining_balance || 0;

  const kayamBakiRow = db.prepare(`
    SELECT amount, reason FROM kayam_baki
    WHERE person_custom_id = ?
    AND is_active = 1
    LIMIT 1
  `).get(personId);
  const kayam_baki = kayamBakiRow?.amount || 0;
  const kayam_baki_reason = kayamBakiRow?.reason || "";

  const totalPayable = milk - (khad + udhaar + prev + kayam_baki);

  return {
    milk_total: milk,
    khad_total: khad,
    udhaar_total: udhaar,
    previous_balance: prev,
    kayam_baki,
    kayam_baki_reason,
    total_payable: totalPayable,
    udhaar_list: udhaarList,
    milk_list: milkList
  };
}

function settlementPreview(personId, fromDate, toDate) {
  return calculateSettlement({
    person_custom_id: personId,
    from_date: fromDate,
    to_date: toDate
  });
}

function saveSettlement(data) {
  const t = today();
  const remaining = Number(data.remaining_balance) || 0;
  const status = remaining > 0 ? "pending" : "clear";

  const result = db.prepare(`
    INSERT INTO settlements
    (person_custom_id, from_date, to_date,
     milk_total, khad_total, udhaar_total,
     previous_balance, total_payable,
     paid_amount, remaining_balance,
     settlement_date, status, is_deleted)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)
  `).run(
    data.person_custom_id,
    data.from_date,
    data.to_date,
    data.milk_total || 0,
    data.khad_total || 0,
    data.udhaar_total || 0,
    data.previous_balance || 0,
    data.total_payable || 0,
    data.paid_amount || 0,
    remaining,
    t,
    status
  );

  const settlementId = result.lastInsertRowid;

  if (Number(data.paid_amount) > 0) {
    db.prepare(`
      INSERT INTO person_ledger
      (person_custom_id, entry_date, entry_type,
       description, debit, credit,
       reference_id, is_deleted)
      VALUES (?, ?, 'settlement', ?, 0, ?, ?, 0)
    `).run(
      data.person_custom_id,
      t,
      `हिशोब: ${fmtDateDb(data.from_date)} ते ${fmtDateDb(data.to_date)}`,
      data.paid_amount,
      settlementId
    );
  }

  db.prepare(`
    UPDATE udhaar_entries
    SET is_settled = 1
    WHERE person_custom_id = ?
    AND is_settled = 0
    AND COALESCE(is_deleted, 0) = 0
  `).run(data.person_custom_id);

  return { ok: true, id: settlementId, status };
}

function getPersonLedger(personId, fromDate, toDate) {
  const person = db.prepare("SELECT * FROM persons WHERE custom_id=?").get(personId);
  const milk = db.prepare(`
    SELECT * FROM milk_entries
    WHERE person_custom_id = ?
    AND entry_date BETWEEN ? AND ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL OR archive_id = 0)
    ORDER BY entry_date
  `).all(personId, fromDate, toDate);
  const khad = db.prepare(`
    SELECT * FROM khad_entries
    WHERE person_custom_id = ?
    AND entry_date BETWEEN ? AND ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL OR archive_id = 0)
    ORDER BY entry_date
  `).all(personId, fromDate, toDate);
  const udhaar = db.prepare(`
    SELECT * FROM udhaar_entries
    WHERE person_custom_id = ?
    AND entry_date BETWEEN ? AND ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL OR archive_id = 0)
    ORDER BY entry_date
  `).all(personId, fromDate, toDate);
  const lastSettlement = db.prepare(`
    SELECT settlement_date FROM settlements
    WHERE person_custom_id = ?
    AND COALESCE(is_deleted, 0) = 0
    AND (archive_id IS NULL OR archive_id = 0)
    ORDER BY id DESC LIMIT 1
  `).get(personId)?.settlement_date || "-";
  return { person, milk, khad, udhaar, lastSettlement };
}

function setKayamBaki(personId, amount, reason) {
  const todayStr = new Date().toISOString().split("T")[0];
  db.prepare(`
    UPDATE kayam_baki SET is_active = 0
    WHERE person_custom_id = ?
  `).run(Number(personId));
  if (Number(amount) <= 0) return { ok: true, removed: true };
  db.prepare(`
    INSERT INTO kayam_baki
    (person_custom_id, amount, reason, set_date, is_active)
    VALUES (?, ?, ?, ?, 1)
  `).run(Number(personId), Number(amount), reason || "", todayStr);
  return { ok: true };
}

function getKayamBaki(personId) {
  return db.prepare(`
    SELECT * FROM kayam_baki
    WHERE person_custom_id = ?
    AND is_active = 1
    ORDER BY id DESC LIMIT 1
  `).get(Number(personId)) || null;
}

function getAllKayamBaki() {
  return db.prepare(`
    SELECT k.*, p.name as person_name
    FROM kayam_baki k
    LEFT JOIN persons p ON k.person_custom_id = p.custom_id
    WHERE k.is_active = 1
    ORDER BY k.amount DESC
  `).all();
}

function addStock(data) {
  // data: { category_id, arrival_date, total_bories,
  //         rate_per_bori, notes }

  // Check if entry already exists for this category
  // (same category_id — we treat each category as ONE row)
  const existing = db.prepare(`
    SELECT id, total_bories, remaining_bories, rate_per_bori
    FROM khad_stock
    WHERE category_id = ?
    ORDER BY arrival_date DESC
    LIMIT 1
  `).get(data.category_id);

  if (existing) {
    // UPDATE existing entry — add new bories, update price
    const newTotal = existing.total_bories +
      Number(data.total_bories);
    const newRemaining = existing.remaining_bories +
      Number(data.total_bories);
    const newRate = Number(data.rate_per_bori);
    const priceChanged = newRate !== existing.rate_per_bori;

    db.prepare(`
      UPDATE khad_stock
      SET total_bories = ?,
          remaining_bories = ?,
          rate_per_bori = ?,
          arrival_date = ?
      WHERE id = ?
    `).run(
      newTotal,
      newRemaining,
      newRate,
      data.arrival_date,
      existing.id
    );

    // Always update category price to latest
    db.prepare(`
      UPDATE khad_categories
      SET rate_per_bori = ?
      WHERE id = ?
    `).run(newRate, data.category_id);

    return {
      ok: true,
      id: existing.id,
      action: "updated",
      price_changed: priceChanged,
      old_price: existing.rate_per_bori,
      new_price: newRate,
      bories_added: Number(data.total_bories),
      new_total: newTotal,
      new_remaining: newRemaining
    };
  } else {
    // INSERT new entry — first time this category
    const result = db.prepare(`
      INSERT INTO khad_stock
      (category_id, arrival_date, total_bories,
       remaining_bories, rate_per_bori, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      data.category_id,
      data.arrival_date,
      Number(data.total_bories),
      Number(data.total_bories),
      Number(data.rate_per_bori),
      data.notes || ""
    );

    // Update category price
    db.prepare(`
      UPDATE khad_categories
      SET rate_per_bori = ?
      WHERE id = ?
    `).run(Number(data.rate_per_bori), data.category_id);

    return {
      ok: true,
      id: result.lastInsertRowid,
      action: "inserted",
      price_changed: false,
      new_total: Number(data.total_bories)
    };
  }
}

function getLatestRateForCategory(categoryId) {
  const latestStock = db.prepare(`
    SELECT rate_per_bori, arrival_date
    FROM khad_stock
    WHERE category_id = ?
    ORDER BY arrival_date DESC
    LIMIT 1
  `).get(categoryId);

  if (latestStock) return { rate_per_bori: latestStock.rate_per_bori };

  const cat = db.prepare(`
    SELECT rate_per_bori
    FROM khad_categories WHERE id = ?
  `).get(categoryId);

  return { rate_per_bori: cat?.rate_per_bori || 0 };
}

function getStock() {
  const threshold = Number(getSetting("low_stock_alert_threshold") || 5);
  const rows = db.prepare(`
    SELECT s.*, c.category_name, c.subcategory_name,
    ROUND((s.remaining_bories * 100.0 / s.total_bories),2) remain_pct
    FROM khad_stock s JOIN khad_categories c ON c.id=s.category_id
    WHERE COALESCE(s.is_deleted, 0) = 0
    ORDER BY s.id DESC
  `).all();
  return { threshold, rows, alerts: rows.filter((r) => r.remaining_bories <= threshold) };
}

function getStockList() {
  return db.prepare(`
    SELECT
      s.id,
      s.category_id,
      s.arrival_date,
      s.total_bories,
      s.remaining_bories,
      s.rate_per_bori,
      s.notes,
      c.category_name,
      c.subcategory_name,
      CASE
        WHEN s.total_bories > 0
        THEN ROUND(s.remaining_bories * 100.0 / s.total_bories)
        ELSE 0
      END as pct_remaining
    FROM khad_stock s
    JOIN khad_categories c ON s.category_id = c.id
    WHERE c.is_active = 1
      AND COALESCE(s.is_deleted, 0) = 0
    ORDER BY c.category_name, c.subcategory_name ASC, s.id DESC
  `).all();
}

function getStockAlerts() {
  const threshold = Number(getSetting("low_stock_alert_threshold") || 5);
  return db.prepare(`
    SELECT
      s.id,
      s.category_id,
      s.arrival_date,
      s.total_bories,
      s.remaining_bories,
      s.rate_per_bori,
      c.category_name,
      c.subcategory_name,
      ROUND(s.remaining_bories * 100.0 / s.total_bories) as pct_remaining
    FROM khad_stock s
    JOIN khad_categories c ON s.category_id = c.id
    WHERE s.remaining_bories <= ?
      AND COALESCE(s.is_deleted, 0) = 0
    ORDER BY c.category_name, s.arrival_date ASC
  `).all(threshold);
}

function getPersonsAll() {
  return db.prepare("SELECT p.*, (SELECT settlement_date FROM settlements s WHERE s.person_custom_id=p.custom_id ORDER BY s.id DESC LIMIT 1) last_settlement FROM persons p ORDER BY custom_id").all();
}

function addPerson(data) {
  const todayStr = new Date().toISOString().split("T")[0];

  const existingPerson = db.prepare(`
    SELECT * FROM persons WHERE custom_id = ?
  `).get(Number(data.custom_id));

  if (existingPerson) {
    if (existingPerson.is_active === 1) {
      return {
        ok: false,
        error: `क्र. ${data.custom_id} आधीच वापरात आहे`
      };
    }

    db.prepare(`
      UPDATE persons SET
        name = ?,
        mobile = ?,
        address = ?,
        is_active = 1,
        joined_date = ?,
        created_at = ?
      WHERE custom_id = ?
    `).run(
      data.name,
      data.mobile || "",
      data.address || "",
      todayStr,
      new Date().toISOString(),
      Number(data.custom_id)
    );

    console.log(`[Person] Reused ID ${data.custom_id} for ${data.name}`);
    return { ok: true, id: Number(data.custom_id), reused: true };
  }

  db.prepare(`
    INSERT INTO persons
    (custom_id, name, mobile, address, is_active, joined_date)
    VALUES (?, ?, ?, ?, 1, ?)
  `).run(
    Number(data.custom_id),
    data.name,
    data.mobile || "",
    data.address || "",
    todayStr
  );

  return { ok: true, id: Number(data.custom_id), reused: false };
}

function updatePerson(payload) {
  const sets = ["name = ?", "mobile = ?", "address = ?"];
  const vals = [payload.name, payload.mobile || "", payload.address || ""];
  if (payload.is_active !== undefined) {
    sets.push("is_active = ?");
    vals.push(payload.is_active ? 1 : 0);
  }
  if (payload.joined_date) {
    sets.push("joined_date = ?");
    vals.push(payload.joined_date);
  }
  vals.push(payload.custom_id);
  db.prepare(`UPDATE persons SET ${sets.join(", ")} WHERE custom_id = ?`).run(...vals);
  return { ok: true };
}

function getPersons() {
  return db.prepare(`
    SELECT * FROM persons 
    WHERE is_active = 1 
    ORDER BY custom_id ASC
  `).all();
}

function deactivatePerson(customId) {
  const todayStr = new Date().toISOString().split("T")[0];

  const oldPerson = db.prepare(`
    SELECT * FROM persons WHERE custom_id = ?
  `).get(Number(customId));

  if (!oldPerson) return { ok: false, error: "Person not found" };

  db.prepare(`
    CREATE TABLE IF NOT EXISTS archived_persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      original_custom_id INTEGER,
      name TEXT,
      mobile TEXT,
      address TEXT,
      joined_date TEXT,
      deactivated_date TEXT,
      archive_reason TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `).run();

  db.prepare(`
    INSERT INTO archived_persons
    (original_custom_id, name, mobile, address,
     joined_date, deactivated_date, archive_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    oldPerson.custom_id,
    oldPerson.name,
    oldPerson.mobile || "",
    oldPerson.address || "",
    oldPerson.joined_date || "",
    todayStr,
    "deactivated"
  );

  const archiveId = db.prepare(`
    SELECT id FROM archived_persons
    WHERE original_custom_id = ?
    ORDER BY id DESC LIMIT 1
  `).get(Number(customId))?.id;

  const tables = [
    "milk_entries",
    "khad_entries",
    "udhaar_entries",
    "settlements",
    "person_ledger"
  ];

  tables.forEach((table) => {
    try {
      db.prepare(`
        ALTER TABLE ${table}
        ADD COLUMN archive_id INTEGER DEFAULT NULL
      `).run();
    } catch (e) {
      /* column may already exist */
    }
  });

  tables.forEach((table) => {
    try {
      db.prepare(`
        UPDATE ${table}
        SET archive_id = ?
        WHERE person_custom_id = ?
        AND archive_id IS NULL
      `).run(archiveId, Number(customId));
    } catch (e) {
      console.warn(`[Archive] Could not tag ${table}:`, e.message);
    }
  });

  tables.forEach((table) => {
    try {
      db.prepare(`
        UPDATE ${table}
        SET is_deleted = 1
        WHERE person_custom_id = ?
        AND archive_id = ?
      `).run(Number(customId), archiveId);
    } catch (e) {
      /* is_deleted may not exist on all tables */
    }
  });

  db.prepare(`
    UPDATE persons
    SET is_active = 0,
        name = name || ' [निष्क्रिय-' || ? || ']'
    WHERE custom_id = ?
  `).run(todayStr, Number(customId));

  console.log(`[Archive] Person ${customId} archived as archive_id ${archiveId}`);

  return {
    ok: true,
    archiveId,
    message: `${oldPerson.name} यांचा डेटा archive झाला`
  };
}

function getArchivedPersonHistory(customId) {
  const archives = db.prepare(`
    SELECT * FROM archived_persons
    WHERE original_custom_id = ?
    ORDER BY deactivated_date DESC
  `).all(Number(customId));

  if (archives.length === 0) return [];

  return archives.map((archive) => {
    const milkTotal = db.prepare(`
      SELECT COALESCE(SUM(paid_amount), 0) as total
      FROM milk_entries
      WHERE person_custom_id = ?
      AND archive_id = ?
    `).get(Number(customId), archive.id);

    const khadTotal = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM khad_entries
      WHERE person_custom_id = ?
      AND archive_id = ?
    `).get(Number(customId), archive.id);

    return {
      ...archive,
      milk_total: milkTotal?.total || 0,
      khad_total: khadTotal?.total || 0
    };
  });
}

function getAllPersons() {
  return db.prepare(`
    SELECT * FROM persons
    ORDER BY custom_id ASC
  `).all();
}

function getPersonById(id) {
  const n = Number(id);
  return (
    db.prepare("SELECT * FROM persons WHERE custom_id = ?").get(n) ||
    db.prepare("SELECT * FROM persons WHERE id = ?").get(n) ||
    null
  );
}

function getKhadByPerson(personId) {
  return db.prepare(`
    SELECT k.*,
      c.category_name,
      c.subcategory_name
    FROM khad_entries k
    LEFT JOIN khad_categories c
      ON k.category_id = c.id
    WHERE k.person_custom_id = ?
    AND COALESCE(k.is_deleted, 0) = 0
    AND (k.archive_id IS NULL)
    ORDER BY k.entry_date DESC
  `).all(Number(personId));
}

function getUdhaarByPerson(personId) {
  return db.prepare(`
    SELECT u.*, p.name as person_name
    FROM udhaar_entries u
    LEFT JOIN persons p ON u.person_custom_id = p.custom_id
    WHERE u.person_custom_id = ?
    AND COALESCE(u.is_deleted, 0) = 0
    AND (u.archive_id IS NULL)
    ORDER BY u.entry_date DESC, u.id DESC
  `).all(Number(personId));
}

function getSettlementsByPerson(personId) {
  return db.prepare(`
    SELECT * FROM settlements
    WHERE person_custom_id = ?
    AND COALESCE(is_deleted, 0) = 0
    ORDER BY settlement_date DESC
  `).all(Number(personId));
}

function addUdhaarEntry(payload) {
  return addUdhaar(payload);
}

function getKhadCategories() {
  return getCategories();
}

function addKhadCategory(payload) {
  return addCategory(payload);
}

function updateKhadCategory(payload) {
  return updateCategory(payload);
}

function deleteKhadCategory(id) {
  return deleteCategory(id);
}

function getDailyPrediction() {
  return { insufficient_data: true };
}

function getWeeklyPrediction() {
  return [];
}

function getMonthlyPattern() {
  return [];
}

function getPersonTrend() {
  return {};
}

function getModelAccuracy() {
  return { mae: 0, accuracy_pct: 0 };
}

function importExcel() {
  return { ok: true, inserted: 0, skipped: 0 };
}

function getSetting(key) {
  return db.prepare("SELECT value FROM owner_settings WHERE key=?").get(key)?.value || "";
}

function setSetting(key, value) {
  db.prepare("INSERT INTO owner_settings(key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, value);
  return { ok: true };
}

function ownerMonthlySummary(month = today().slice(0, 7)) {
  const rows = db.prepare(`
    SELECT p.custom_id, p.name, ROUND(COALESCE(SUM(m.liters),0),2) liters, ROUND(COALESCE(SUM(m.amount),0),2) amount
    FROM persons p LEFT JOIN milk_entries m ON p.custom_id=m.person_custom_id AND substr(m.entry_date,1,7)=?
    GROUP BY p.custom_id,p.name ORDER BY liters DESC
  `).all(month);
  const khadRevenue = db.prepare("SELECT ROUND(COALESCE(SUM(amount),0),2) v FROM khad_entries WHERE substr(entry_date,1,7)=?").get(month).v;
  return { rows, khadRevenue };
}

function chartMilkHeatmap() {
  return db.prepare(`
    SELECT entry_date AS date, ROUND(COALESCE(SUM(liters), 0), 2) AS value
    FROM milk_entries
    WHERE entry_date >= date('now', '-365 days')
    GROUP BY entry_date
    ORDER BY entry_date
  `).all();
}

function chartKhadHeatmap() {
  return db.prepare(`
    SELECT entry_date AS date, ROUND(COALESCE(SUM(bories), 0), 2) AS value
    FROM khad_entries
    WHERE entry_date >= date('now', '-365 days')
    GROUP BY entry_date
    ORDER BY entry_date
  `).all();
}

function chartUdhaarHeatmap() {
  return db.prepare(`
    SELECT entry_date AS date, ROUND(COALESCE(SUM(amount), 0), 2) AS value
    FROM udhaar_entries
    WHERE entry_date >= date('now', '-365 days')
    GROUP BY entry_date
    ORDER BY entry_date
  `).all();
}

function chartRevenueHeatmap() {
  return db.prepare(`
    SELECT d AS date, ROUND(COALESCE(SUM(v), 0), 2) AS value
    FROM (
      SELECT entry_date AS d, amount AS v FROM milk_entries
        WHERE entry_date >= date('now', '-365 days')
      UNION ALL
      SELECT entry_date AS d, amount AS v FROM khad_entries
        WHERE entry_date >= date('now', '-365 days')
    )
    GROUP BY d
    ORDER BY d
  `).all();
}

function chartMoneyHeatmap() {
  return chartRevenueHeatmap();
}

function getBusinessAnalytics() {
  return {
    milk: chartMilkHeatmap(),
    khadBories: chartKhadHeatmap(),
    udhaar: chartUdhaarHeatmap(),
    revenue: chartRevenueHeatmap()
  };
}

function buildDbApi() {
  return {
    connectDb,
    checkpointDb,
    today,
    getDashboard,
    getDashboardData,
    getPersons,
    getAllPersons,
    getPersonsAll,
    searchPersons,
    getPersonById,
    addPerson,
    updatePerson,
    deactivatePerson,
    getArchivedPersonHistory,
    addMilkEntry,
    getTodayMilkEntries,
    getMilkByPerson,
    deleteMilkEntry,
    updateMilkEntry,
    addKhadEntry,
    getTodayKhadEntries,
    getKhadByPerson,
    deleteKhadEntry,
    updateKhadEntry,
    getKhadCategories,
    getCategories,
    getAllCategories,
    addKhadCategory,
    updateKhadCategory,
    deleteKhadCategory,
    addCategory,
    updateCategory,
    deleteCategory,
    getLatestRateForCategory,
    getRateForCategory,
    addUdhaarEntry,
    addUdhaar,
    getAllUdhaarEntries,
    getUdhaarByPerson,
    deleteUdhaarEntry,
    updateUdhaarEntry,
    calculateSettlement,
    settlementPreview,
    saveSettlement,
    setKayamBaki,
    getKayamBaki,
    getAllKayamBaki,
    getSettlementsByPerson,
    getStockList,
    getStock,
    addStock,
    getStockAlerts,
    deleteStockEntry,
    updateStockEntry,
    getLedgerByPerson,
    getPersonLedger,
    getPersonBalance,
    getAllPersonBalances,
    deleteLedgerEntry,
    addLedgerEntry,
    getOwnerSetting,
    setOwnerSetting,
    getSetting,
    setSetting,
    getDeletionPin,
    setDeletionPin,
    getOwnerAuth,
    updateOwnerAuth,
    saveOTP,
    verifyOTP,
    getTodayTables,
    ownerMonthlySummary,
    chartMilkHeatmap,
    chartKhadHeatmap,
    chartUdhaarHeatmap,
    chartRevenueHeatmap,
    chartMoneyHeatmap,
    getBusinessAnalytics,
    getDailyPrediction,
    getWeeklyPrediction,
    getMonthlyPattern,
    getPersonTrend,
    getModelAccuracy,
    importExcel,
    generateReceiptHtml: () => "<p>Receipt</p>"
  };
}

function bindDatabase(database) {
  db = database;
  db.pragma("journal_mode = WAL");
  initSchema();
  seedData();
  return buildDbApi();
}

function dbFactory(database) {
  if (database && typeof database.prepare === "function") {
    return bindDatabase(database);
  }
  return buildDbApi();
}

dbFactory.connectDb = connectDb;
dbFactory.checkpointDb = checkpointDb;
dbFactory.bindDatabase = bindDatabase;
Object.assign(dbFactory, buildDbApi());

module.exports = dbFactory;
