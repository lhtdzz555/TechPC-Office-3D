import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_HOLIDAYS, DEFAULT_SCHEDULE_SLOTS } from '../../shared/workingTime.js';

function safeAddColumn(db: DatabaseSync, table: string, columnDef: string) {
  const colName = columnDef.trim().split(/\s+/)[0];
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === colName)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
  }
}

export function runAutonomousMigrations(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS payroll_policy(
    id INTEGER PRIMARY KEY CHECK(id=1), enabled_from TEXT, destination TEXT, revision INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
  );
  INSERT OR IGNORE INTO payroll_policy(id) VALUES(1);
  CREATE TABLE IF NOT EXISTS payroll_cycles(
    month TEXT PRIMARY KEY, closed_on TEXT, paid_on TEXT, delivery TEXT, destination TEXT
  );`);
  safeAddColumn(db,'orders','sales_owner TEXT');
  db.exec(`CREATE TABLE IF NOT EXISTS order_receipts(
    id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
    amount INTEGER NOT NULL CHECK(amount>0), paid_before INTEGER NOT NULL,
    actor_code TEXT NOT NULL, received_at TEXT NOT NULL,
    UNIQUE(order_id,paid_before)
  );
  CREATE INDEX IF NOT EXISTS receipt_time ON order_receipts(received_at);`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS work_time_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      clock_mode TEXT NOT NULL DEFAULT 'SIMULATED',
      virtual_iso_time TEXT NOT NULL,
      last_anchor_real_ms INTEGER NOT NULL,
      speed_multiplier INTEGER NOT NULL DEFAULT 1,
      is_paused INTEGER NOT NULL DEFAULT 0,
      work_days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]',
      holidays_json TEXT NOT NULL,
      schedule_slots_json TEXT NOT NULL,
      payroll_cutoff_day INTEGER NOT NULL DEFAULT 28,
      payroll_pay_day INTEGER NOT NULL DEFAULT 5,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_attendance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      employee_code TEXT NOT NULL,
      work_date TEXT NOT NULL,
      check_in_time TEXT,
      check_out_time TEXT,
      late_minutes INTEGER NOT NULL DEFAULT 0,
      early_leave_minutes INTEGER NOT NULL DEFAULT 0,
      overtime_hours REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PRESENT',
      source TEXT NOT NULL DEFAULT 'AUTO_CLOCK',
      note TEXT NOT NULL DEFAULT '',
      UNIQUE(employee_code, work_date)
    );

    CREATE TABLE IF NOT EXISTS salary_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_code TEXT NOT NULL,
      old_base_salary INTEGER NOT NULL,
      new_base_salary INTEGER NOT NULL,
      old_allowance INTEGER NOT NULL,
      new_allowance INTEGER NOT NULL,
      reason TEXT NOT NULL,
      adjusted_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enterprise_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_key TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'P2',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      source_ref TEXT,
      status TEXT NOT NULL DEFAULT 'OPEN',
      detected_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS enterprise_meetings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      meeting_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'P2',
      title TEXT NOT NULL,
      agenda TEXT NOT NULL,
      event_id INTEGER REFERENCES enterprise_events(id),
      chair_code TEXT NOT NULL DEFAULT 'NV-001',
      attendee_codes_json TEXT NOT NULL DEFAULT '[]',
      department_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      minutes_summary TEXT NOT NULL DEFAULT '',
      action_items_json TEXT NOT NULL DEFAULT '[]',
      started_at TEXT,
      ended_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS simulation_snapshots (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      snapshot_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );
  `);

  safeAddColumn(db, 'enterprise_meetings', 'clock_start TEXT');
  safeAddColumn(db, 'enterprise_meetings', 'duration_minutes INTEGER');

  // Safe column additions on existing V1 tables
  safeAddColumn(db, 'attendance_records', "record_origin TEXT NOT NULL DEFAULT 'LEGACY'");
  safeAddColumn(db, 'attendance_records', 'extra_ot REAL NOT NULL DEFAULT 0');
  db.exec(`CREATE TABLE IF NOT EXISTS payroll_refresh(
    month TEXT PRIMARY KEY, logs_dirty INTEGER NOT NULL DEFAULT 0, amounts_dirty INTEGER NOT NULL DEFAULT 0
  )`);
  safeAddColumn(db, 'payroll_records', 'payment_voucher TEXT');
  safeAddColumn(db, 'payroll_records', 'reviewed_by_hr TEXT');
  safeAddColumn(db, 'payroll_records', 'calculated_by TEXT');

  safeAddColumn(db, 'zalo_settings', "refresh_token_status TEXT NOT NULL DEFAULT 'NONE'");
  safeAddColumn(db, 'zalo_settings', 'last_verified_at TEXT');
  safeAddColumn(db, 'zalo_settings', "last_error TEXT NOT NULL DEFAULT ''");

  safeAddColumn(db, 'zalo_messages', 'is_simulated INTEGER NOT NULL DEFAULT 1');
  safeAddColumn(db, 'zalo_messages', 'retry_count INTEGER NOT NULL DEFAULT 0');
  safeAddColumn(db, 'zalo_messages', 'next_retry_at TEXT');
  safeAddColumn(db, 'zalo_messages', 'zalo_msg_id TEXT');

  // Seed default V14 working time row if not yet initialized
  const existingClock = db.prepare('SELECT id FROM work_time_config WHERE id = 1').get();
  if (!existingClock) {
    // Start simulation clock on a weekday morning at 08:30 ICT (+07:00)
    const defaultSimMorning = '2026-12-18T08:30:00+07:00';
    db.prepare(`
      INSERT INTO work_time_config (
        id, clock_mode, virtual_iso_time, last_anchor_real_ms, speed_multiplier,
        is_paused, work_days_json, holidays_json, schedule_slots_json,
        payroll_cutoff_day, payroll_pay_day, updated_at
      ) VALUES (1, 'SIMULATED', ?, ?, 1, 0, '[1,2,3,4,5,6]', ?, ?, 28, 5, ?)
    `).run(
      new Date(defaultSimMorning).toISOString(),
      Date.now(),
      JSON.stringify(DEFAULT_HOLIDAYS),
      JSON.stringify(DEFAULT_SCHEDULE_SLOTS),
      new Date().toISOString(),
    );
  }

  // Ensure DAILY_1730 (17:30 EOD Executive Brief) & LATE_0830 schedules exist alongside existing schedules
  const has1730 = db.prepare("SELECT id FROM report_schedules WHERE code = 'DAILY_1730'").get();
  if (!has1730) {
    const hasSchedules = (db.prepare('SELECT COUNT(*) as c FROM report_schedules').get() as { c: number }).c > 0;
    if (hasSchedules) {
      db.prepare(`
        INSERT OR IGNORE INTO report_schedules (code, name, cron_expr, timezone, report_type, is_enabled)
        VALUES
          ('DAILY_1730', 'Báo cáo tổng kết cuối ngày 17:30', '30 17 * * *', 'Asia/Ho_Chi_Minh', 'DAILY_BRIEF', 1),
          ('LATE_0830', 'Báo cáo chấm công đi muộn & vắng mặt 08:30', '30 8 * * 1-6', 'Asia/Ho_Chi_Minh', 'ATTENDANCE_ALERT', 1)
      `).run();
    }
  }
}
