import initSqlJs, { Database } from 'sql.js'
import { app } from 'electron'
import { join, dirname } from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

let db: Database
let SQL: initSqlJs.SqlJsStatic
let dbPath: string

function saveDatabase() {
  if (!db || !dbPath) return
  try {
    const data = db.export()
    const buffer = Buffer.from(data)
    fs.writeFileSync(dbPath, buffer)
  } catch (e) {
    console.error('Failed to save database:', e)
  }
}

function run(sql: string, params: any[] = []): any {
  try {
    const stmt = db.prepare(sql)
    stmt.run(params)
    stmt.free()
    saveDatabase()
    return { changes: db.getRowsModified(), lastInsertRowid: null }
  } catch (e) {
    console.error('SQL Error:', sql, params, e)
    throw e
  }
}

function get(sql: string, params: any[] = []): any {
  try {
    const stmt = db.prepare(sql)
    const result = stmt.getAsObject(params)
    stmt.free()
    return result && Object.keys(result).length > 0 ? result : undefined
  } catch (e) {
    console.error('SQL Error:', sql, params, e)
    throw e
  }
}

function all(sql: string, params: any[] = []): any[] {
  try {
    const stmt = db.prepare(sql)
    stmt.bind(params)
    const results: any[] = []
    while (stmt.step()) {
      results.push(stmt.getAsObject())
    }
    stmt.free()
    return results
  } catch (e) {
    console.error('SQL Error:', sql, params, e)
    throw e
  }
}

export async function initDatabase() {
  const wasmPath = join(__dirname, '../../node_modules/sql.js/dist/sql-wasm.wasm')
  const wasmBuffer = fs.readFileSync(wasmPath)
  SQL = await initSqlJs({ wasmBinary: wasmBuffer })
  const userDataPath = app.getPath('userData')
  dbPath = join(userDataPath, 'tally.db')

  let existingData: Uint8Array | null = null
  if (fs.existsSync(dbPath)) {
    try {
      const buffer = fs.readFileSync(dbPath)
      existingData = new Uint8Array(buffer)
    } catch (e) {
      console.error('Failed to read existing database:', e)
    }
  }

  db = existingData ? new SQL.Database(existingData) : new SQL.Database()

  createTables()
  initOfflineQueue()
}

export function getDatabase() {
  return { run, get, all, db }
}

function createTables() {
  const createTableSQL = `
    CREATE TABLE IF NOT EXISTS voyages (
      id TEXT PRIMARY KEY,
      voyage_no TEXT NOT NULL UNIQUE,
      vessel_name TEXT NOT NULL,
      vessel_no TEXT,
      route TEXT,
      cargo_type TEXT,
      departure_port TEXT,
      arrival_port TEXT,
      arrival_date TEXT,
      departure_date TEXT,
      status TEXT DEFAULT 'pending',
      total_cargo_weight REAL DEFAULT 0,
      total_actual_weight REAL DEFAULT 0,
      total_difference REAL DEFAULT 0,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS holds (
      id TEXT PRIMARY KEY,
      voyage_id TEXT NOT NULL,
      hold_no TEXT NOT NULL,
      hold_name TEXT,
      cargo_type TEXT,
      cargo_name TEXT,
      manifest_weight REAL DEFAULT 0,
      actual_weight REAL DEFAULT 0,
      difference REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS cargo_items (
      id TEXT PRIMARY KEY,
      hold_id TEXT NOT NULL,
      voyage_id TEXT NOT NULL,
      cargo_name TEXT NOT NULL,
      cargo_type TEXT,
      batch_no TEXT,
      specification TEXT,
      manifest_weight REAL DEFAULT 0,
      actual_weight REAL DEFAULT 0,
      unit TEXT DEFAULT '吨',
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS work_sessions (
      id TEXT PRIMARY KEY,
      voyage_id TEXT NOT NULL,
      hold_id TEXT,
      session_type TEXT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      duration REAL DEFAULT 0,
      operator TEXT,
      shift TEXT,
      weather TEXT,
      remark TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS grab_records (
      id TEXT PRIMARY KEY,
      voyage_id TEXT NOT NULL,
      hold_id TEXT NOT NULL,
      session_id TEXT,
      grab_no TEXT,
      grab_type TEXT,
      start_time TEXT,
      end_time TEXT,
      grab_count INTEGER DEFAULT 0,
      cargo_weight REAL DEFAULT 0,
      operator TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS weighbridge_records (
      id TEXT PRIMARY KEY,
      voyage_id TEXT NOT NULL,
      hold_id TEXT,
      cargo_item_id TEXT,
      ticket_no TEXT,
      vehicle_no TEXT,
      driver TEXT,
      gross_weight REAL,
      tare_weight REAL,
      net_weight REAL,
      weigh_time TEXT,
      operator TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS exception_photos (
      id TEXT PRIMARY KEY,
      voyage_id TEXT NOT NULL,
      hold_id TEXT,
      record_type TEXT,
      record_id TEXT,
      photo_path TEXT NOT NULL,
      photo_data BLOB,
      description TEXT,
      exception_type TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS differences (
      id TEXT PRIMARY KEY,
      voyage_id TEXT NOT NULL,
      hold_id TEXT,
      cargo_item_id TEXT,
      diff_type TEXT NOT NULL,
      manifest_weight REAL DEFAULT 0,
      actual_weight REAL DEFAULT 0,
      difference REAL DEFAULT 0,
      diff_percent REAL DEFAULT 0,
      reason TEXT,
      reason_category TEXT,
      confirmed INTEGER DEFAULT 0,
      confirmed_by TEXT,
      confirmed_at TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS handover_orders (
      id TEXT PRIMARY KEY,
      voyage_id TEXT NOT NULL UNIQUE,
      order_no TEXT NOT NULL,
      issue_date TEXT,
      issuer TEXT,
      receiver TEXT,
      status TEXT DEFAULT 'draft',
      total_manifest_weight REAL DEFAULT 0,
      total_actual_weight REAL DEFAULT 0,
      total_difference REAL DEFAULT 0,
      content TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS driver_signoffs (
      id TEXT PRIMARY KEY,
      handover_id TEXT NOT NULL,
      driver TEXT,
      vehicle_no TEXT,
      cargo_weight REAL,
      sign_date TEXT,
      signature_path TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS offline_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      operation TEXT NOT NULL,
      table_name TEXT NOT NULL,
      record_id TEXT,
      data TEXT,
      status TEXT DEFAULT 'pending',
      retry_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      synced_at TEXT
    );
  `

  db.run(createTableSQL)
  saveDatabase()

  try {
    db.run(`CREATE INDEX IF NOT EXISTS idx_voyages_voyage_no ON voyages(voyage_no)`)
    db.run(`CREATE INDEX IF NOT EXISTS idx_holds_voyage_id ON holds(voyage_id)`)
    db.run(`CREATE INDEX IF NOT EXISTS idx_cargo_items_hold_id ON cargo_items(hold_id)`)
    db.run(`CREATE INDEX IF NOT EXISTS idx_work_sessions_voyage_id ON work_sessions(voyage_id)`)
    db.run(`CREATE INDEX IF NOT EXISTS idx_grab_records_voyage_id ON grab_records(voyage_id)`)
    db.run(`CREATE INDEX IF NOT EXISTS idx_weighbridge_records_voyage_id ON weighbridge_records(voyage_id)`)
    db.run(`CREATE INDEX IF NOT EXISTS idx_differences_voyage_id ON differences(voyage_id)`)
    db.run(`CREATE INDEX IF NOT EXISTS idx_offline_queue_status ON offline_queue(status)`)
    saveDatabase()
  } catch (e) {
    console.error('Create index error:', e)
  }
}

function initOfflineQueue() {
  try {
    const result = all("SELECT name FROM sqlite_master WHERE type='table' AND name='offline_queue'")
    console.log('Offline queue table check:', result)
  } catch (e) {
    console.error('Offline queue init error:', e)
  }
}

export { run, get, all }
