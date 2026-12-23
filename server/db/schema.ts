import type { DatabaseSync } from 'node:sqlite';
import { runAutonomousMigrations } from './migrations.js';

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      employee_code TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      department_id TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      short_label TEXT NOT NULL,
      head_employee_code TEXT,
      floor_zone TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      gender TEXT NOT NULL,
      role_title TEXT NOT NULL,
      rbac_role TEXT NOT NULL,
      department_id TEXT NOT NULL REFERENCES departments(id),
      seat_x REAL NOT NULL,
      seat_y REAL NOT NULL DEFAULT 0,
      seat_z REAL NOT NULL,
      seat_rot_y REAL NOT NULL DEFAULT 0,
      appearance_json TEXT NOT NULL,
      base_salary INTEGER NOT NULL,
      allowance INTEGER NOT NULL,
      kpi_score REAL NOT NULL DEFAULT 85,
      current_task TEXT NOT NULL,
      activity_state TEXT NOT NULL DEFAULT 'Work',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      work_history_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      segment TEXT NOT NULL,
      requirement TEXT NOT NULL,
      budget INTEGER NOT NULL,
      tier TEXT NOT NULL DEFAULT 'STANDARD',
      appearance_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      address TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.8
    );

    CREATE TABLE IF NOT EXISTS components (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      brand TEXT NOT NULL,
      model TEXT NOT NULL,
      image_url TEXT NOT NULL,
      specs_json TEXT NOT NULL,
      cost_price INTEGER NOT NULL,
      sell_price INTEGER NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
      reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
      min_stock INTEGER NOT NULL DEFAULT 3,
      warranty_months INTEGER NOT NULL DEFAULT 36,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      price_note TEXT NOT NULL,
      recommended_segments_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS scenario_templates (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      segment TEXT NOT NULL,
      default_budget INTEGER NOT NULL,
      target_department TEXT NOT NULL,
      suggested_stage TEXT NOT NULL,
      preset_skus_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      customer_budget INTEGER NOT NULL,
      segment TEXT NOT NULL,
      requirement TEXT NOT NULL,
      stage TEXT NOT NULL,
      department_id TEXT NOT NULL REFERENCES departments(id),
      assigned_employee_code TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'P2',
      deadline TEXT NOT NULL,
      config_items_json TEXT NOT NULL DEFAULT '[]',
      compatibility_status TEXT NOT NULL DEFAULT 'NEEDS_TECH_REVIEW',
      compatibility_summary TEXT NOT NULL DEFAULT '',
      qa_passed INTEGER NOT NULL DEFAULT 0,
      is_overdue INTEGER NOT NULL DEFAULT 0,
      scenario_code TEXT,
      handover_history_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quotations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      case_id INTEGER NOT NULL REFERENCES cases(id),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      customer_budget INTEGER NOT NULL,
      items_snapshot_json TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      service_fee INTEGER NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 0.08,
      tax_amount INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      estimated_profit INTEGER NOT NULL,
      within_budget INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      created_by TEXT NOT NULL,
      approved_by TEXT,
      issued_at TEXT,
      created_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      UNIQUE(code, version)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      quotation_id INTEGER NOT NULL REFERENCES quotations(id),
      case_id INTEGER NOT NULL REFERENCES cases(id),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      total_amount INTEGER NOT NULL,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      fulfillment_status TEXT NOT NULL DEFAULT 'CONFIRMED',
      warranty_until TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      component_id INTEGER NOT NULL REFERENCES components(id),
      sku TEXT NOT NULL,
      component_name TEXT NOT NULL,
      tx_type TEXT NOT NULL,
      qty_delta INTEGER NOT NULL,
      stock_before INTEGER NOT NULL,
      stock_after INTEGER NOT NULL,
      reserved_after INTEGER NOT NULL,
      reference_code TEXT NOT NULL,
      actor_code TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id INTEGER NOT NULL REFERENCES cases(id),
      component_id INTEGER NOT NULL REFERENCES components(id),
      qty INTEGER NOT NULL CHECK (qty > 0),
      status TEXT NOT NULL DEFAULT 'RESERVED',
      created_at TEXT NOT NULL,
      UNIQUE(case_id, component_id, status)
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      month TEXT NOT NULL,
      work_days REAL NOT NULL,
      standard_days REAL NOT NULL DEFAULT 26,
      leave_days REAL NOT NULL DEFAULT 0,
      absent_days REAL NOT NULL DEFAULT 0,
      overtime_hours REAL NOT NULL DEFAULT 0,
      shift_type TEXT NOT NULL DEFAULT 'HC',
      UNIQUE(employee_id, month)
    );

    CREATE TABLE IF NOT EXISTS payroll_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      employee_id INTEGER NOT NULL REFERENCES employees(id),
      employee_code TEXT NOT NULL,
      employee_name TEXT NOT NULL,
      department_id TEXT NOT NULL,
      role_title TEXT NOT NULL,
      base_salary INTEGER NOT NULL,
      work_days REAL NOT NULL,
      standard_days REAL NOT NULL,
      prorated_salary INTEGER NOT NULL,
      allowance INTEGER NOT NULL,
      kpi_bonus INTEGER NOT NULL,
      commission INTEGER NOT NULL,
      overtime_pay INTEGER NOT NULL,
      deductions INTEGER NOT NULL,
      net_salary INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      approved_by TEXT,
      paid_at TEXT,
      UNIQUE(month, employee_id)
    );

    CREATE TABLE IF NOT EXISTS daily_metrics (
      date_label TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      revenue INTEGER NOT NULL,
      cost INTEGER NOT NULL,
      profit INTEGER NOT NULL,
      orders_count INTEGER NOT NULL,
      customers_count INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      actor_code TEXT NOT NULL,
      department_id TEXT,
      case_code TEXT,
      message TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'INFO',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      details TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS zalo_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      oa_id TEXT NOT NULL DEFAULT '',
      app_id TEXT NOT NULL DEFAULT '',
      webhook_secret TEXT NOT NULL DEFAULT '',
      api_base_url TEXT NOT NULL DEFAULT 'https://openapi.zalo.me/v3.0',
      token_status TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
      allowed_recipients_json TEXT NOT NULL DEFAULT '[]',
      auto_schedule_enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS zalo_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      direction TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      message_text TEXT NOT NULL,
      dedupe_key TEXT UNIQUE,
      status TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS report_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      cron_expr TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
      report_type TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      last_run_at TEXT,
      last_status TEXT
    );

    CREATE TABLE IF NOT EXISTS report_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_code TEXT NOT NULL,
      report_type TEXT NOT NULL,
      verdict TEXT NOT NULL,
      recipients_json TEXT NOT NULL,
      content_text TEXT NOT NULL,
      summary_json TEXT NOT NULL,
      delivery_status TEXT NOT NULL,
      dedupe_key TEXT UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_cases_stage ON cases(stage);
    CREATE INDEX IF NOT EXISTS idx_components_cat ON components(category);
    CREATE INDEX IF NOT EXISTS idx_inv_tx_created ON inventory_transactions(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);
  `);

  runAutonomousMigrations(db);
}
