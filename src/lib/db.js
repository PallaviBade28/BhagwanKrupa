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
  return new Date().toISOString().slice(0, 10);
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
  `);

  // Safe migrations (old DBs)
  ensureColumn("milk_entries", "from_date", "from_date TEXT");
  ensureColumn("milk_entries", "to_date", "to_date TEXT");
  ensureColumn("milk_entries", "is_paid", "is_paid INTEGER DEFAULT 0");
  ensureColumn("milk_entries", "paid_amount", "paid_amount REAL DEFAULT 0");
  ensureColumn("khad_categories", "rate_per_bori", "rate_per_bori REAL DEFAULT 0");
  ensureColumn("khad_entries", "hamali_charges", "hamali_charges REAL DEFAULT 0");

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

  db.prepare("INSERT OR IGNORE INTO owner_settings(key, value) VALUES ('page_password', '2805')").run();
  db.prepare(
    `UPDATE owner_settings SET value = '2805'
     WHERE key = 'page_password' AND (value IS NULL OR value = '' OR value = '0000')`
  ).run();
  db.prepare(
    "INSERT OR IGNORE INTO owner_settings(key, value) VALUES ('owner_panel_password', '@Pallavi2805')"
  ).run();
  db.prepare(
    `UPDATE owner_settings SET value = '@Pallavi2805'
     WHERE key = 'owner_panel_password' AND (value IS NULL OR value = '')`
  ).run();

  db.prepare("INSERT OR IGNORE INTO owner_auth (id) VALUES (1)").run();
}

function getOwnerSetting(key) {
  return db.prepare("SELECT value FROM owner_settings WHERE key = ?").get(key);
}

function setOwnerSetting(key, value) {
  db.prepare("INSERT OR REPLACE INTO owner_settings (key, value) VALUES (?, ?)").run(key, String(value));
  return { success: true };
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

function getPersonBalance(personId) {
  return db.prepare(`
    SELECT
      COALESCE(SUM(debit), 0) as total_debit,
      COALESCE(SUM(credit), 0) as total_credit,
      COALESCE(SUM(debit) - SUM(credit), 0) as net_balance
    FROM person_ledger
    WHERE person_custom_id = ?
  `).get(personId);
}

function getLedgerByPerson(personId) {
  return db.prepare(`
    SELECT *,
      (SELECT SUM(debit) - SUM(credit)
       FROM person_ledger p2
       WHERE p2.person_custom_id = p1.person_custom_id
         AND p2.id <= p1.id) as running_balance
    FROM person_ledger p1
    WHERE person_custom_id = ?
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
      COALESCE(SUM(l.debit) - SUM(l.credit), 0) as net_balance
    FROM persons p
    LEFT JOIN person_ledger l ON p.custom_id = l.person_custom_id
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

function getDashboard() {
  const t = today();
  const todayMilk = db.prepare("SELECT COALESCE(SUM(liters),0) liters, COALESCE(SUM(amount),0) amount FROM milk_entries WHERE entry_date=?").get(t);
  const todayFarmers = db.prepare("SELECT COUNT(DISTINCT person_custom_id) c FROM milk_entries WHERE entry_date=?").get(t).c;
  const khadToday = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM khad_entries WHERE entry_date=?").get(t).v;
  const pendingCount = db.prepare("SELECT COUNT(*) c FROM settlements WHERE status='pending'").get().c;
  const recent = db.prepare(`
    SELECT p.name, p.custom_id, m.amount milk_amount, 0 khad_amount, 0 udhaar, 'क्लिअर' status, m.created_at ts
    FROM milk_entries m JOIN persons p ON p.custom_id=m.person_custom_id
    UNION ALL
    SELECT p.name, p.custom_id, 0, k.amount, 0, 'बाकी आहे', k.created_at
    FROM khad_entries k JOIN persons p ON p.custom_id=k.person_custom_id
    UNION ALL
    SELECT p.name, p.custom_id, 0, 0, u.amount, 'बाकी आहे', u.created_at
    FROM udhaar_entries u JOIN persons p ON p.custom_id=u.person_custom_id WHERE u.is_settled=0
    ORDER BY ts DESC LIMIT 20
  `).all();
  const milkSeries = db.prepare(`
    SELECT entry_date date, ROUND(SUM(liters),2) liters
    FROM milk_entries
    WHERE entry_date >= date('now','-40 days')
    GROUP BY entry_date ORDER BY entry_date
  `).all();
  const last30 = milkSeries.slice(-30);
  const prediction = predictMilk(last30);
  const lowStockThreshold = Number(getSetting("low_stock_alert_threshold") || 5);
  const lowStock = db.prepare(`
    SELECT s.*, c.category_name, c.subcategory_name
    FROM khad_stock s JOIN khad_categories c ON c.id=s.category_id
    WHERE s.remaining_bories <= ?
  `).all(lowStockThreshold);
  return {
    cards: { todayMilkLiters: todayMilk.liters, todayFarmers, todayKhad: khadToday, pendingCount },
    recent,
    milkSeries,
    prediction,
    lowStock
  };
}

function searchPersons(q) {
  if (!q) return [];
  return db.prepare("SELECT * FROM persons WHERE is_active=1 AND (name LIKE ? OR custom_id = ?) LIMIT 10").all(`%${q}%`, Number(q) || -1);
}

function addMilkEntry(payload) {
  // New mode: milk salary/payment entry
  if (payload.paid_amount !== undefined || payload.from_date || payload.to_date) {
    const paidAmount = Number(payload.paid_amount || 0);
    const isPaid = payload.is_paid ? 1 : 0;
    const entryDate = payload.entry_date || today();
    const res = db.prepare(`
      INSERT INTO milk_entries(person_custom_id,entry_date,from_date,to_date,is_paid,paid_amount,cans,liters,rate,amount)
      VALUES (?,?,?,?,?,?,?,?,?,?)
    `).run(
      payload.person_custom_id,
      entryDate,
      payload.from_date || null,
      payload.to_date || null,
      isPaid,
      paidAmount,
      0,
      0,
      0,
      0
    );
    addLedgerEntry(
      payload.person_custom_id,
      entryDate,
      "milk_payment",
      `दूध पगार: ${payload.from_date || "-"} ते ${payload.to_date || "-"}`,
      paidAmount,
      0,
      Number(res.lastInsertRowid)
    );
    return { ok: true, paid_amount: paidAmount, is_paid: isPaid };
  }

  // Legacy mode: milk collection entry
  const amount = Number(payload.liters) * Number(payload.rate);
  db.prepare("INSERT INTO milk_entries(person_custom_id,entry_date,cans,liters,rate,amount) VALUES (?,?,?,?,?,?)")
    .run(payload.person_custom_id, payload.entry_date, payload.cans || 0, payload.liters, payload.rate, amount);
  return { ok: true, amount };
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
    milk: db.prepare("SELECT m.*, p.name FROM milk_entries m JOIN persons p ON p.custom_id=m.person_custom_id WHERE entry_date=? ORDER BY m.id DESC").all(t),
    khad: db.prepare("SELECT k.*, p.name, c.subcategory_name FROM khad_entries k JOIN persons p ON p.custom_id=k.person_custom_id JOIN khad_categories c ON c.id=k.category_id WHERE entry_date=? ORDER BY k.id DESC").all(t)
  };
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

function settlementPreview(personId, fromDate, toDate) {
  const milk = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM milk_entries WHERE person_custom_id=? AND entry_date BETWEEN ? AND ?").get(personId, fromDate, toDate).v;
  const khad = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM khad_entries WHERE person_custom_id=? AND entry_date BETWEEN ? AND ?").get(personId, fromDate, toDate).v;
  const udhaar = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM udhaar_entries WHERE person_custom_id=? AND is_settled=0 AND entry_date BETWEEN ? AND ?").get(personId, fromDate, toDate).v;
  const prev = db.prepare("SELECT COALESCE(remaining_balance,0) b FROM settlements WHERE person_custom_id=? ORDER BY id DESC LIMIT 1").get(personId)?.b || 0;
  const total = milk - (khad + prev + udhaar);
  return { milk_total: milk, khad_total: khad, udhaar_total: udhaar, previous_balance: prev, total_payable: total };
}

function saveSettlement(payload) {
  const status = Number(payload.remaining_balance) <= 0 ? "clear" : "pending";
  const res = db.prepare(`
    INSERT INTO settlements(person_custom_id,from_date,to_date,milk_total,khad_total,udhaar_total,previous_balance,total_payable,paid_amount,remaining_balance,settlement_date,status)
    VALUES (@person_custom_id,@from_date,@to_date,@milk_total,@khad_total,@udhaar_total,@previous_balance,@total_payable,@paid_amount,@remaining_balance,@settlement_date,@status)
  `).run({ ...payload, status });
  db.prepare("UPDATE udhaar_entries SET is_settled=1 WHERE person_custom_id=? AND is_settled=0 AND entry_date BETWEEN ? AND ?")
    .run(payload.person_custom_id, payload.from_date, payload.to_date);
  addLedgerEntry(
    payload.person_custom_id,
    payload.settlement_date,
    "settlement",
    `हिशोब: ${payload.from_date} ते ${payload.to_date}`,
    0,
    Number(payload.paid_amount || 0),
    Number(res.lastInsertRowid)
  );
  return { ok: true, status };
}

function getPersonLedger(personId, fromDate, toDate) {
  const person = db.prepare("SELECT * FROM persons WHERE custom_id=?").get(personId);
  const milk = db.prepare("SELECT * FROM milk_entries WHERE person_custom_id=? AND entry_date BETWEEN ? AND ? ORDER BY entry_date").all(personId, fromDate, toDate);
  const khad = db.prepare("SELECT * FROM khad_entries WHERE person_custom_id=? AND entry_date BETWEEN ? AND ? ORDER BY entry_date").all(personId, fromDate, toDate);
  const udhaar = db.prepare("SELECT * FROM udhaar_entries WHERE person_custom_id=? AND entry_date BETWEEN ? AND ? ORDER BY entry_date").all(personId, fromDate, toDate);
  const lastSettlement = db.prepare("SELECT settlement_date FROM settlements WHERE person_custom_id=? ORDER BY id DESC LIMIT 1").get(personId)?.settlement_date || "-";
  return { person, milk, khad, udhaar, lastSettlement };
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
    GROUP BY s.category_id
    ORDER BY c.category_name, c.subcategory_name ASC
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
    ORDER BY c.category_name, s.arrival_date ASC
  `).all(threshold);
}

function getPersonsAll() {
  return db.prepare("SELECT p.*, (SELECT settlement_date FROM settlements s WHERE s.person_custom_id=p.custom_id ORDER BY s.id DESC LIMIT 1) last_settlement FROM persons p ORDER BY custom_id").all();
}

function addPerson(payload) {
  db.prepare("INSERT INTO persons(custom_id,name,mobile,address,joined_date,is_active) VALUES (?,?,?,?,?,1)")
    .run(payload.custom_id, payload.name, payload.mobile || "", payload.address || "", payload.joined_date || today());
  return { ok: true };
}

function updatePerson(payload) {
  // payload: { custom_id, name, mobile, address }
  db.prepare(`
    UPDATE persons 
    SET name = ?, mobile = ?, address = ?
    WHERE custom_id = ?
  `).run(
    payload.name,
    payload.mobile || "",
    payload.address || "",
    payload.custom_id
  );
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
  db.prepare("UPDATE persons SET is_active=0 WHERE custom_id=?").run(customId);
  return { ok: true };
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
    SELECT entry_date AS date, ROUND(COALESCE(SUM(amount), 0), 2) AS value
    FROM khad_entries
    WHERE entry_date >= date('now', '-365 days')
    GROUP BY entry_date
    ORDER BY entry_date
  `).all();
}

function chartMoneyHeatmap() {
  return db.prepare(`
    SELECT entry_date AS date, ROUND(COALESCE(SUM(paid_amount), 0), 2) AS value
    FROM milk_entries
    WHERE entry_date >= date('now', '-365 days') AND paid_amount > 0
    GROUP BY entry_date
    ORDER BY entry_date
  `).all();
}

module.exports = {
  connectDb,
  checkpointDb,
  getDashboard,
  searchPersons,
  addMilkEntry,
  addKhadEntry,
  addUdhaar,
  getTodayTables,
  getCategories,
  getAllCategories,
  addCategory,
  updateCategory,
  deleteCategory,
  getRateForCategory,
  settlementPreview,
  saveSettlement,
  getPersonLedger,
  addStock,
  getLatestRateForCategory,
  getStock,
  getStockList,
  getStockAlerts,
  getPersonsAll,
  addPerson,
  updatePerson,
  getPersons,
  deactivatePerson,
  getSetting,
  setSetting,
  getOwnerSetting,
  setOwnerSetting,
  getOwnerAuth,
  updateOwnerAuth,
  saveOTP,
  verifyOTP,
  addLedgerEntry,
  getPersonBalance,
  getLedgerByPerson,
  getAllPersonBalances,
  ownerMonthlySummary,
  chartMilkHeatmap,
  chartKhadHeatmap,
  chartMoneyHeatmap,
  today
};
