import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  KARNATAKA_CENTRES,
  KARNATAKA_EXTRA_SCHEDULES,
  KARNATAKA_WAREHOUSES,
} from './karnatakaSeedData.ts';

const dbPath = path.resolve(process.cwd(), 'procurement.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function maskGovtId(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `XXXX-XXXX-${digits.slice(-4)}`;
  }
  return `XXXX-${trimmed.slice(-4).toUpperCase()}`;
}

export type ExtendedScheduleStatus =
  | 'Scheduled'
  | 'Open'
  | 'Filling Fast'
  | 'Slots Full'
  | 'Delayed'
  | 'Completed'
  | 'Closed';

export const NON_BOOKABLE_SCHEDULE_STATUSES = new Set<string>([
  'Scheduled',
  'Slots Full',
  'Delayed',
  'Completed',
  'Closed',
]);

export function computeScheduleStatus(
  availableSlots: number,
  totalSlots: number,
  requestedStatus?: string
): ExtendedScheduleStatus {
  if (requestedStatus === 'Completed') return 'Completed';
  if (requestedStatus === 'Closed') return 'Closed';
  if (requestedStatus === 'Delayed') return 'Delayed';
  if (requestedStatus === 'Scheduled') return 'Scheduled';
  if (requestedStatus === 'Slots Full' || availableSlots <= 0) {
    return 'Slots Full';
  }
  const ratio = totalSlots > 0 ? availableSlots / totalSlots : 0;
  if (availableSlots <= 10 || ratio <= 0.25) {
    return 'Filling Fast';
  }
  return 'Open';
}

export function computeCrowdMetrics(
  availableSlots: number,
  totalSlots: number,
  status: string
): {
  level: 'Green' | 'Amber' | 'Red';
  label: string;
  waitMinutes: number;
  suggestedWindow: string;
} {
  if (status === 'Completed' || status === 'Closed') {
    return {
      level: 'Red',
      label: status === 'Completed' ? 'Procurement Completed' : 'Schedule Closed',
      waitMinutes: 0,
      suggestedWindow: 'Alternate Mandi Recommended',
    };
  }
  if (status === 'Delayed') {
    return {
      level: 'Amber',
      label: 'Schedule Delayed',
      waitMinutes: 60,
      suggestedWindow: 'Await Updated Timing Alert',
    };
  }
  if (status === 'Scheduled') {
    return {
      level: 'Green',
      label: 'Upcoming Window',
      waitMinutes: 0,
      suggestedWindow: 'Opens on Start Date',
    };
  }
  if (status === 'Slots Full' || availableSlots <= 0) {
    return {
      level: 'Red',
      label: 'All Slots Occupied',
      waitMinutes: 65,
      suggestedWindow: 'Alternate Mandi / e-NWR Recommended',
    };
  }
  const booked = Math.max(0, totalSlots - availableSlots);
  const occupancy = totalSlots > 0 ? booked / totalSlots : 0;
  if (occupancy >= 0.75 || availableSlots <= 10) {
    return {
      level: 'Amber',
      label: 'Moderate Gate Crowd',
      waitMinutes: 35,
      suggestedWindow: '10:00 AM – 12:00 PM',
    };
  }
  return {
    level: 'Green',
    label: 'Low Gate Crowd',
    waitMinutes: 15,
    suggestedWindow: '08:00 AM – 10:00 AM',
  };
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS farmers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      village TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      govt_id_masked TEXT,
      land_area_acres REAL NOT NULL,
      main_crop TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS centres (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      centre_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      village TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      latitude REAL DEFAULT 29.6857,
      longitude REAL DEFAULT 76.9905,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      centre_id INTEGER NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
      crop_name TEXT NOT NULL,
      msp_rate REAL NOT NULL,
      start_date TEXT NOT NULL,
      last_date TEXT NOT NULL,
      total_slots INTEGER NOT NULL,
      available_slots INTEGER NOT NULL,
      status TEXT NOT NULL,
      weather_risk TEXT DEFAULT 'Clear',
      rain_probability INTEGER DEFAULT 10,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id TEXT UNIQUE NOT NULL,
      token_number TEXT UNIQUE NOT NULL,
      farmer_id INTEGER NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
      schedule_id INTEGER NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
      centre_id INTEGER NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
      crop_name TEXT NOT NULL,
      quantity_quintals REAL NOT NULL,
      msp_rate REAL NOT NULL,
      estimated_payout REAL NOT NULL,
      preferred_date TEXT NOT NULL,
      allocated_date TEXT,
      vehicle_number TEXT NOT NULL,
      status TEXT NOT NULL,
      remarks TEXT,
      arrival_window TEXT,
      moisture_reading REAL,
      net_weight_quintals REAL,
      quality_grade TEXT,
      mandi_fee REAL DEFAULT 0,
      net_payable REAL,
      j_form_locked INTEGER DEFAULT 0,
      j_form_hash TEXT,
      tractor_pool_joined INTEGER DEFAULT 0,
      ivr_alerts_enabled INTEGER DEFAULT 1,
      offline_qr_payload TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      warehouse_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      capacity_mt INTEGER NOT NULL,
      available_mt INTEGER NOT NULL,
      storage_rate_per_qtl_month REAL NOT NULL,
      wdra_accredited INTEGER DEFAULT 1,
      contact_phone TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS warehouse_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enwr_number TEXT UNIQUE NOT NULL,
      farmer_id INTEGER NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      crop_name TEXT NOT NULL,
      quantity_quintals REAL NOT NULL,
      duration_months INTEGER NOT NULL,
      estimated_storage_fee REAL NOT NULL,
      estimated_pledge_loan REAL NOT NULL,
      deposit_date TEXT NOT NULL,
      status TEXT NOT NULL,
      qr_payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      target_farmer_id INTEGER REFERENCES farmers(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_credentials (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      claimed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS portal_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedule_update_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      centre_id INTEGER,
      crop_name TEXT,
      centre_name TEXT,
      district TEXT,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      changed_fields TEXT,
      updated_by TEXT NOT NULL,
      is_verified INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mandi_queues (
      centre_id INTEGER PRIMARY KEY REFERENCES centres(id) ON DELETE CASCADE,
      current_token TEXT,
      current_token_num INTEGER DEFAULT 0,
      waiting_count INTEGER DEFAULT 0,
      served_today INTEGER DEFAULT 0,
      active_counters INTEGER DEFAULT 2,
      avg_service_minutes INTEGER DEFAULT 12,
      queue_status TEXT DEFAULT 'Active',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sms_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER REFERENCES farmers(id) ON DELETE SET NULL,
      mobile TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'SMS',
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'Demo Gateway (Logged)',
      created_at TEXT NOT NULL
    );
  `);

  // Safe schema evolution for pre-existing procurement.db files
  ensureColumn('centres', 'latitude', 'REAL DEFAULT 29.6857');
  ensureColumn('centres', 'longitude', 'REAL DEFAULT 76.9905');
  ensureColumn('schedules', 'weather_risk', "TEXT DEFAULT 'Clear'");
  ensureColumn('schedules', 'rain_probability', 'INTEGER DEFAULT 10');
  ensureColumn('schedules', 'timings', "TEXT DEFAULT '08:00 AM – 05:00 PM'");
  ensureColumn('schedules', 'target_quantity_qtls', 'REAL DEFAULT 1000');
  ensureColumn('schedules', 'procured_quantity_qtls', 'REAL DEFAULT 0');
  ensureColumn('schedules', 'data_source', "TEXT DEFAULT 'demonstration'");
  ensureColumn('schedules', 'updated_by', "TEXT DEFAULT 'Demo Seed'");
  ensureColumn('schedules', 'change_note', 'TEXT');
  ensureColumn('schedules', 'updated_at', 'TEXT');
  ensureColumn('applications', 'arrival_window', 'TEXT');
  ensureColumn('applications', 'moisture_reading', 'REAL');
  ensureColumn('applications', 'net_weight_quintals', 'REAL');
  ensureColumn('applications', 'quality_grade', 'TEXT');
  ensureColumn('applications', 'mandi_fee', 'REAL DEFAULT 0');
  ensureColumn('applications', 'net_payable', 'REAL');
  ensureColumn('applications', 'j_form_locked', 'INTEGER DEFAULT 0');
  ensureColumn('applications', 'j_form_hash', 'TEXT');
  ensureColumn('applications', 'tractor_pool_joined', 'INTEGER DEFAULT 0');
  ensureColumn('applications', 'ivr_alerts_enabled', 'INTEGER DEFAULT 1');
  ensureColumn('applications', 'offline_qr_payload', 'TEXT');
  ensureColumn('applications', 'payment_status', "TEXT DEFAULT 'Pending'");
  ensureColumn('applications', 'payment_ref', 'TEXT');
  ensureColumn('applications', 'payment_updated_at', 'TEXT');
  ensureColumn('farmers', 'taluka', "TEXT DEFAULT ''");
  ensureColumn('applications', 'taluka', "TEXT DEFAULT ''");
  ensureColumn('applications', 'booking_latitude', 'REAL');
  ensureColumn('applications', 'booking_longitude', 'REAL');
  ensureColumn('applications', 'booking_location_label', 'TEXT');
  ensureColumn('applications', 'cancellation_reason', 'TEXT');

  // Backfill updated_at and realistic demonstration quantities for pre-existing schedules
  db.exec(`
    UPDATE schedules
    SET updated_at = COALESCE(updated_at, created_at),
        timings = COALESCE(NULLIF(timings, ''), '08:00 AM – 05:00 PM'),
        target_quantity_qtls = CASE WHEN target_quantity_qtls IS NULL OR target_quantity_qtls <= 0 THEN total_slots * 25 ELSE target_quantity_qtls END,
        procured_quantity_qtls = CASE WHEN procured_quantity_qtls IS NULL OR procured_quantity_qtls < 0 THEN MAX(0, (total_slots - available_slots) * 20) ELSE procured_quantity_qtls END,
        data_source = COALESCE(NULLIF(data_source, ''), 'demonstration'),
        updated_by = COALESCE(NULLIF(updated_by, ''), 'Demo Seed'),
        status = CASE WHEN available_slots <= 0 AND status = 'Closed' THEN 'Slots Full' ELSE status END;

    UPDATE applications
    SET payment_status = CASE
      WHEN status = 'Credited via DBT/UPI' THEN 'Completed'
      WHEN status IN ('Weighment Locked', 'Quality Approved', 'Payment Sanctioned') THEN 'Processing'
      WHEN status IN ('Cancelled', 'Rejected') THEN 'Cancelled'
      ELSE COALESCE(NULLIF(payment_status, ''), 'Pending')
    END,
    payment_updated_at = COALESCE(payment_updated_at, updated_at);
  `);

  // Seed one initial baseline history record if table is empty
  const histCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM schedule_update_history')
    .get() as { cnt: number };
  if (histCountRow.cnt === 0) {
    db.prepare(
      `INSERT INTO schedule_update_history (
        schedule_id, centre_id, crop_name, centre_name, district,
        action, summary, changed_fields, updated_by, is_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      null,
      null,
      'All Crops',
      'System Baseline',
      'All Districts',
      'baseline',
      'Initial demonstration procurement schedules loaded. Updates made by the authorized admin appear below in real time as verified records.',
      null,
      'System Seed (Demo Data)',
      0,
      new Date().toISOString()
    );
  }

  const whCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM warehouses')
    .get() as { cnt: number };
  if (whCountRow.cnt === 0) {
    const whNow = '2026-12-01T08:00:00.000Z';
    const insertWh = db.prepare(
      `INSERT INTO warehouses (
         warehouse_code, name, district, state, capacity_mt, available_mt,
         storage_rate_per_qtl_month, wdra_accredited, contact_phone, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertWh.run(
      'WDRA-HR-101',
      'Karnal CWC Accredited Silo & Grain Warehouse',
      'Karnal',
      'Haryana',
      5000,
      1420,
      8.5,
      1,
      '0184-2291120',
      whNow
    );
    insertWh.run(
      'WDRA-HR-104',
      'Kurukshetra State Warehousing Corp Depot',
      'Kurukshetra',
      'Haryana',
      3500,
      890,
      8.0,
      1,
      '01744-224490',
      whNow
    );
    insertWh.run(
      'WDRA-PB-202',
      'Ludhiana PUNGRAIN Modern Steel Silo',
      'Ludhiana',
      'Punjab',
      8000,
      2640,
      9.0,
      1,
      '0161-2548810',
      whNow
    );
    insertWh.run(
      'WDRA-MP-301',
      'Sehore MPWLC Soy & Pulse Cold-Dry Storage',
      'Sehore',
      'Madhya Pradesh',
      4200,
      1150,
      7.5,
      1,
      '07562-227190',
      whNow
    );
  }

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM centres').get() as {
    cnt: number;
  };
  if (countRow.cnt > 0) {
    // Ensure coordinates & sample weather/pool records exist on upgraded DBs
    db.prepare(
      "UPDATE centres SET latitude = 29.6857, longitude = 76.9905 WHERE centre_code = 'HR-KNL-01' AND (latitude IS NULL OR latitude = 29.6857)"
    ).run();
    db.prepare(
      "UPDATE centres SET latitude = 29.9695, longitude = 76.8783 WHERE centre_code = 'HR-KKR-02'"
    ).run();
    db.prepare(
      "UPDATE centres SET latitude = 30.7056, longitude = 76.2222 WHERE centre_code = 'PB-KHN-01'"
    ).run();
    db.prepare(
      "UPDATE centres SET latitude = 30.3398, longitude = 76.3869 WHERE centre_code = 'PB-PTL-03'"
    ).run();
    db.prepare(
      "UPDATE centres SET latitude = 23.2032, longitude = 77.0844 WHERE centre_code = 'MP-SHR-01'"
    ).run();
    db.prepare(
      "UPDATE centres SET latitude = 28.7306, longitude = 77.7759 WHERE centre_code = 'UP-HPR-02'"
    ).run();

    // Ensure at least one nearby centre within 25km of Karnal exists (Nilokheri Yard, ~17 km)
    const nilokheriCentre = db
      .prepare("SELECT id FROM centres WHERE centre_code = 'HR-NLK-03'")
      .get();
    if (!nilokheriCentre) {
      const now = '2026-12-01T08:00:00.000Z';
      const nlId = Number(
        db
          .prepare(
            'INSERT INTO centres (centre_code, name, village, district, state, contact_phone, latitude, longitude, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .run(
            'HR-NLK-03',
            'Nilokheri Sub-Yard Grain Mandi',
            'Nilokheri',
            'Karnal',
            'Haryana',
            '01745-242190',
            29.8321,
            76.9255,
            now
          ).lastInsertRowid
      );
      db.prepare(
        "INSERT INTO schedules (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, available_slots, status, weather_risk, rain_probability, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Clear', 8, ?)"
      ).run(nlId, 'Wheat (Sharbati)', 2425, '2026-12-04', '2026-12-20', 45, 29, 'Open', now);
    }

    // Ensure second Nilokheri farmer exists for Tractor-Pool matching
    const sukhbir = db
      .prepare("SELECT id FROM farmers WHERE mobile = '9812400111'")
      .get();
    if (!sukhbir) {
      const now = '2026-12-02T09:00:00.000Z';
      const f4 = Number(
        db
          .prepare(
            'INSERT INTO farmers (farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .run(
            'FMR-HR-5190',
            'Sukhbir Singh',
            '9812400111',
            'Nilokheri',
            'Karnal',
            'Haryana',
            'XXXX-XXXX-5190',
            4.5,
            'Wheat (Sharbati)',
            'RESET_REQUIRED',
            now
          ).lastInsertRowid
      );
      const s1Row = db
        .prepare("SELECT id, centre_id FROM schedules WHERE crop_name = 'Wheat (Sharbati)' LIMIT 1")
        .get() as { id: number; centre_id: number } | undefined;
      if (s1Row) {
        db.prepare(
          `INSERT INTO applications (
            application_id, token_number, farmer_id, schedule_id, centre_id,
            crop_name, quantity_quintals, msp_rate, estimated_payout,
            preferred_date, allocated_date, vehicle_number, status, remarks,
            arrival_window, net_payable, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          'APP-2026-1005',
          'TKN-505',
          f4,
          s1Row.id,
          s1Row.centre_id,
          'Wheat (Sharbati)',
          32,
          2425,
          77600,
          '2026-12-06',
          '2026-12-06',
          'HR-05-BK-2104',
          'Scheduled',
          'Open for shared village tractor-pool transport.',
          '09:15 AM – 10:00 AM',
          77600,
          now,
          now
        );
      }
    }
    // Normalize legacy escrow statuses to end-to-end DBT/UPI stages
    db.prepare(
      "UPDATE applications SET status = 'Weighment Locked' WHERE status = 'Weighment Verified'"
    ).run();
    db.prepare(
      "UPDATE applications SET status = 'Credited via DBT/UPI' WHERE status IN ('Procurement Completed', 'Credited to Bank Account')"
    ).run();

    // Ensure APP-2026-1003 has locked J-Form fields populated on upgraded DBs
    db.prepare(
      `UPDATE applications
       SET j_form_locked = 1,
           j_form_hash = COALESCE(j_form_hash, 'JFRM-8F29A10C44E2'),
           moisture_reading = COALESCE(moisture_reading, 7.4),
           net_weight_quintals = COALESCE(net_weight_quintals, 17.8),
           quality_grade = COALESCE(quality_grade, 'FAQ Grade A'),
           net_payable = COALESCE(net_payable, 105910),
           arrival_window = '08:00 AM – 10:00 AM'
       WHERE application_id = 'APP-2026-1003'`
    ).run();
    db.prepare(
      "UPDATE applications SET arrival_window = '08:00 AM – 10:00 AM' WHERE arrival_window = '09:15 AM – 10:00 AM'"
    ).run();
    db.prepare(
      "UPDATE applications SET arrival_window = '10:00 AM – 12:00 PM' WHERE arrival_window IN ('10:30 AM – 11:15 AM', '11:30 AM – 12:15 PM')"
    ).run();

    ensureKarnatakaData();
    return;
  }

  const now = '2026-12-01T08:00:00.000Z';

  const insertCentre = db.prepare(`
    INSERT INTO centres (centre_code, name, village, district, state, contact_phone, latitude, longitude, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const c1 = Number(
    insertCentre.run(
      'HR-KNL-01',
      'Karnal New Grain Market — Gate 2',
      'Nilokheri',
      'Karnal',
      'Haryana',
      '0184-2254102',
      29.6857,
      76.9905,
      now
    ).lastInsertRowid
  );
  const c2 = Number(
    insertCentre.run(
      'HR-KKR-02',
      'Kurukshetra APMC Procurement Yard',
      'Thanesar',
      'Kurukshetra',
      'Haryana',
      '01744-220918',
      29.9695,
      76.8783,
      now
    ).lastInsertRowid
  );
  const c3 = Number(
    insertCentre.run(
      'PB-KHN-01',
      'Khanna Asia Grain Mandi',
      'Samrala',
      'Ludhiana',
      'Punjab',
      '01628-231044',
      30.7056,
      76.2222,
      now
    ).lastInsertRowid
  );
  const c4 = Number(
    insertCentre.run(
      'PB-PTL-03',
      'Patiala Rajpura Mandi Yard',
      'Rajpura',
      'Patiala',
      'Punjab',
      '0175-2308411',
      30.3398,
      76.3869,
      now
    ).lastInsertRowid
  );
  const c5 = Number(
    insertCentre.run(
      'MP-SHR-01',
      'Sehore Krishi Upaj Mandi',
      'Ashta',
      'Sehore',
      'Madhya Pradesh',
      '07562-224019',
      23.2032,
      77.0844,
      now
    ).lastInsertRowid
  );
  const c6 = Number(
    insertCentre.run(
      'UP-HPR-02',
      'Hapur Naveen Galla Mandi',
      'Garhmukteshwar',
      'Hapur',
      'Uttar Pradesh',
      '0122-2315590',
      28.7306,
      77.7759,
      now
    ).lastInsertRowid
  );
  const c7 = Number(
    insertCentre.run(
      'HR-NLK-03',
      'Nilokheri Sub-Yard Grain Mandi',
      'Nilokheri',
      'Karnal',
      'Haryana',
      '01745-242190',
      29.8321,
      76.9255,
      now
    ).lastInsertRowid
  );

  const insertSchedule = db.prepare(`
    INSERT INTO schedules (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, available_slots, status, weather_risk, rain_probability, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const s1 = Number(
    insertSchedule.run(
      c1,
      'Wheat (Sharbati)',
      2425,
      '2026-12-03',
      '2026-12-18',
      60,
      24,
      'Open',
      'Clear',
      12,
      now
    ).lastInsertRowid
  );
  const s2 = Number(
    insertSchedule.run(
      c2,
      'Mustard (Rapeseed)',
      5950,
      '2026-12-04',
      '2026-12-15',
      40,
      8,
      'Filling Fast',
      'Rain Alert',
      78,
      now
    ).lastInsertRowid
  );
  const s3 = Number(
    insertSchedule.run(
      c3,
      'Paddy (Basmati)',
      2320,
      '2026-12-03',
      '2026-12-16',
      80,
      31,
      'Open',
      'Clear',
      8,
      now
    ).lastInsertRowid
  );
  const s4 = Number(
    insertSchedule.run(
      c4,
      'Wheat (Sharbati)',
      2425,
      '2026-12-05',
      '2026-12-22',
      50,
      19,
      'Open',
      'Clear',
      5,
      now
    ).lastInsertRowid
  );
  const s5 = Number(
    insertSchedule.run(
      c5,
      'Soybean (Yellow)',
      4892,
      '2026-12-04',
      '2026-12-14',
      45,
      7,
      'Filling Fast',
      'Clear',
      15,
      now
    ).lastInsertRowid
  );
  insertSchedule.run(
    c6,
    'Maize (Yellow)',
    2225,
    '2026-12-06',
    '2026-12-20',
    35,
    22,
    'Open',
    'Clear',
    10,
    now
  );
  insertSchedule.run(
    c7,
    'Wheat (Sharbati)',
    2425,
    '2026-12-04',
    '2026-12-20',
    45,
    29,
    'Open',
    'Clear',
    8,
    now
  );
  insertSchedule.run(
    c1,
    'Paddy (Basmati)',
    2320,
    '2026-11-15',
    '2026-11-30',
    50,
    0,
    'Closed',
    'Clear',
    0,
    now
  );

  const insertFarmer = db.prepare(`
    INSERT INTO farmers (farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const f1 = Number(
    insertFarmer.run(
      'FMR-HR-4821',
      'Rameshwar Singh',
      '9812456789',
      'Nilokheri',
      'Karnal',
      'Haryana',
      'XXXX-XXXX-4821',
      6.5,
      'Wheat (Sharbati)',
      'RESET_REQUIRED',
      now
    ).lastInsertRowid
  );
  const f2 = Number(
    insertFarmer.run(
      'FMR-PB-7310',
      'Harpreet Kaur Gill',
      '9876501234',
      'Samrala',
      'Ludhiana',
      'Punjab',
      'XXXX-XXXX-7310',
      8.0,
      'Paddy (Basmati)',
      'RESET_REQUIRED',
      now
    ).lastInsertRowid
  );
  const f3 = Number(
    insertFarmer.run(
      'FMR-MP-2190',
      'Mahendra Patel',
      '9826112233',
      'Ashta',
      'Sehore',
      'Madhya Pradesh',
      'XXXX-XXXX-2190',
      5.2,
      'Soybean (Yellow)',
      'RESET_REQUIRED',
      now
    ).lastInsertRowid
  );
  const f4 = Number(
    insertFarmer.run(
      'FMR-HR-5190',
      'Sukhbir Singh',
      '9812400111',
      'Nilokheri',
      'Karnal',
      'Haryana',
      'XXXX-XXXX-5190',
      4.5,
      'Wheat (Sharbati)',
      'RESET_REQUIRED',
      now
    ).lastInsertRowid
  );

  const insertApp = db.prepare(`
    INSERT INTO applications (
      application_id, token_number, farmer_id, schedule_id, centre_id,
      crop_name, quantity_quintals, msp_rate, estimated_payout,
      preferred_date, allocated_date, vehicle_number, status, remarks,
      arrival_window, moisture_reading, net_weight_quintals, quality_grade, mandi_fee, net_payable,
      j_form_locked, j_form_hash, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertApp.run(
    'APP-2026-1001',
    'TKN-501',
    f1,
    s1,
    c1,
    'Wheat (Sharbati)',
    48,
    2425,
    116400,
    '2026-12-06',
    '2026-12-06',
    'HR-05-AT-4412',
    'Scheduled',
    'Bay A-04 assigned. Arrive during allocated 2-hour window.',
    '08:00 AM – 10:00 AM',
    null,
    null,
    null,
    0,
    116400,
    0,
    null,
    '2026-12-01T10:15:00.000Z',
    '2026-12-02T14:20:00.000Z'
  );
  insertApp.run(
    'APP-2026-1002',
    'TKN-502',
    f2,
    s3,
    c3,
    'Paddy (Basmati)',
    62,
    2320,
    143840,
    '2026-12-07',
    null,
    'PB-10-GQ-8910',
    'Under Verification',
    'Acreage and crop sowing verification in progress by Mandi Inspector.',
    '10:00 AM – 12:00 PM',
    null,
    null,
    null,
    0,
    143840,
    0,
    null,
    '2026-12-02T09:40:00.000Z',
    '2026-12-02T16:10:00.000Z'
  );
  insertApp.run(
    'APP-2026-1003',
    'TKN-503',
    f1,
    s2,
    c2,
    'Mustard (Rapeseed)',
    18,
    5950,
    107100,
    '2026-12-04',
    '2026-12-04',
    'HR-05-AT-4412',
    'Credited via DBT/UPI',
    'Digital J-Form locked. DBT settlement credited to Aadhaar-linked account.',
    '08:00 AM – 10:00 AM',
    7.4,
    17.8,
    'FAQ Grade A',
    0,
    105910,
    1,
    'JFRM-8F29A10C44E2',
    '2026-11-28T07:30:00.000Z',
    '2026-12-02T17:50:00.000Z'
  );
  insertApp.run(
    'APP-2026-1004',
    'TKN-504',
    f3,
    s5,
    c5,
    'Soybean (Yellow)',
    30,
    4892,
    146760,
    '2026-12-08',
    '2026-12-08',
    'MP-37-CA-7715',
    'Approved',
    'Slot approved. Bay allocation confirmed.',
    '10:00 AM – 12:00 PM',
    null,
    null,
    null,
    0,
    146760,
    0,
    null,
    '2026-12-02T11:00:00.000Z',
    '2026-12-03T04:10:00.000Z'
  );
  insertApp.run(
    'APP-2026-1005',
    'TKN-505',
    f4,
    s1,
    c1,
    'Wheat (Sharbati)',
    32,
    2425,
    77600,
    '2026-12-06',
    '2026-12-06',
    'HR-05-BK-2104',
    'Scheduled',
    'Open for shared village tractor-pool transport from Nilokheri.',
    '08:00 AM – 10:00 AM',
    null,
    null,
    null,
    0,
    77600,
    0,
    null,
    '2026-12-02T12:00:00.000Z',
    '2026-12-02T12:00:00.000Z'
  );

  const insertNotif = db.prepare(`
    INSERT INTO notifications (category, title, message, target_farmer_id, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    'New Schedule',
    'Rabi Wheat Procurement Window Extended at Karnal & Nilokheri',
    'Additional procurement slots have been released for Sharbati Wheat (MSP ₹2,425/Qtl) at Karnal New Grain Market and Nilokheri Sub-Yard through December 20.',
    null,
    '2026-12-03T04:30:00.000Z'
  );
  insertNotif.run(
    'Weather & Date Update',
    'Rain Advisory Flagged for Kurukshetra Open-Air Mandi',
    'High rain probability (78%) forecasted around Kurukshetra APMC Yard. Farmers with scheduled Mustard slots can use one-click priority rescheduling.',
    null,
    '2026-12-02T18:00:00.000Z'
  );
  insertNotif.run(
    'Token Confirmation',
    'Bay A-04 Confirmed for Token TKN-501',
    'Your Wheat procurement application APP-2026-1001 is scheduled for 2026-12-06 (09:15 AM – 10:00 AM) at Karnal New Grain Market — Gate 2.',
    f1,
    '2026-12-02T14:25:00.000Z'
  );
  insertNotif.run(
    'Centre Guidelines',
    'Pre-Visit Checklist & Offline QR Gate Pass Active',
    'Complete the 3-step readiness checklist before arrival and download your signed QR Gate Pass for zero-network verification at the mandi gate.',
    null,
    '2026-12-01T09:00:00.000Z'
  );

  ensureKarnatakaData();
}

function ensureKarnatakaData(): void {
  const kaNow = '2026-12-03T08:00:00.000Z';

  const findWh = db.prepare(
    'SELECT id FROM warehouses WHERE warehouse_code = ?'
  );
  const insertWh = db.prepare(
    `INSERT INTO warehouses (
       warehouse_code, name, district, state, capacity_mt, available_mt,
       storage_rate_per_qtl_month, wdra_accredited, contact_phone, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const wh of KARNATAKA_WAREHOUSES) {
    if (!findWh.get(wh.warehouse_code)) {
      insertWh.run(
        wh.warehouse_code,
        wh.name,
        wh.district,
        wh.state,
        wh.capacity_mt,
        wh.available_mt,
        wh.storage_rate_per_qtl_month,
        wh.wdra_accredited,
        wh.contact_phone,
        kaNow
      );
    }
  }

  const findCentre = db.prepare(
    'SELECT id FROM centres WHERE centre_code = ?'
  );
  const insertCentre = db.prepare(
    `INSERT INTO centres (
       centre_code, name, village, district, state, contact_phone, latitude, longitude, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const findSched = db.prepare(
    'SELECT id FROM schedules WHERE centre_id = ? AND crop_name = ?'
  );
  const insertSchedule = db.prepare(
    `INSERT INTO schedules (
       centre_id, crop_name, msp_rate, start_date, last_date, total_slots,
       available_slots, status, weather_risk, rain_probability, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const c of KARNATAKA_CENTRES) {
    const existing = findCentre.get(c.centre_code) as { id: number } | undefined;
    let centreId = existing?.id;
    if (!centreId) {
      centreId = Number(
        insertCentre.run(
          c.centre_code,
          c.name,
          c.village,
          c.district,
          c.state,
          c.contact_phone,
          c.latitude,
          c.longitude,
          kaNow
        ).lastInsertRowid
      );
    }
    if (!findSched.get(centreId, c.crop_name)) {
      insertSchedule.run(
        centreId,
        c.crop_name,
        c.msp_rate,
        c.start_date,
        c.last_date,
        c.total_slots,
        c.available_slots,
        c.status,
        c.weather_risk,
        c.rain_probability,
        kaNow
      );
    }
  }

  for (const extra of KARNATAKA_EXTRA_SCHEDULES) {
    const centre = findCentre.get(extra.centre_code) as
      | { id: number }
      | undefined;
    if (!centre) continue;
    if (!findSched.get(centre.id, extra.crop_name)) {
      insertSchedule.run(
        centre.id,
        extra.crop_name,
        extra.msp_rate,
        extra.start_date,
        extra.last_date,
        extra.total_slots,
        extra.available_slots,
        extra.status,
        extra.weather_risk,
        extra.rain_probability,
        kaNow
      );
    }
  }
}

export function getOrCreateHmacSecret(): string {
  const existing = db
    .prepare("SELECT value FROM portal_config WHERE key = 'hmac_secret'")
    .get() as { value: string } | undefined;
  if (existing?.value && existing.value.length >= 32) {
    return existing.value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare(
    "INSERT OR REPLACE INTO portal_config (key, value) VALUES ('hmac_secret', ?)"
  ).run(generated);
  return generated;
}

// Ensure all schedule & booking dates start from 2027-01-01 onward
try {
  db.exec(`
    UPDATE schedules
    SET start_date = '2027-01-' || substr(start_date, 9, 2)
    WHERE start_date LIKE '2026-12-%';

    UPDATE schedules
    SET last_date = '2027-01-' || substr(last_date, 9, 2)
    WHERE last_date LIKE '2026-12-%';

    UPDATE schedules
    SET start_date = '2027-01-01', last_date = '2027-01-15'
    WHERE start_date LIKE '2026-11-%';

    UPDATE applications
    SET preferred_date = '2027-01-' || substr(preferred_date, 9, 2)
    WHERE preferred_date LIKE '2026-12-%';

    UPDATE applications
    SET allocated_date = '2027-01-' || substr(allocated_date, 9, 2)
    WHERE allocated_date LIKE '2026-12-%';

    UPDATE warehouse_bookings
    SET deposit_date = '2027-01-' || substr(deposit_date, 9, 2)
    WHERE deposit_date LIKE '2026-12-%';
  `);
} catch {
  // Ignore if optional table not yet initialized
}


