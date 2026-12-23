import {shiftExceptions} from '../services/hrPayrollService.js';
import type { DatabaseSync } from 'node:sqlite';
import type {
  AppMode,
  DepartmentId,
  EnterpriseEventRecord,
  EnterpriseMeeting,
  MeetingActionItem,
  MeetingType,
} from '../../shared/types.js';
import { withTransaction } from '../db/connection.js';
import { writeActivityLog } from '../middleware/audit.js';
import { sseHub } from './sseHub.js';

import {meetingChairs} from '../../shared/officeStations.js';
import {getWorkingTimeState,refreshDeadlines} from './workingTimeService.js';
export const MEETING_ROOM_SEATS=meetingChairs;

export const MEETING_TYPE_LABELS: Record<MeetingType, string> = {
  DAILY_STANDUP: 'Họp nhanh đầu ngày',
  EOD_WRAPUP: 'Họp tổng kết cuối ngày',
  SALES_REVIEW: 'Họp doanh số kinh doanh',
  INVENTORY_REVIEW: 'Họp quản lý tồn kho',
  CUSTOMER_COMPLAINT: 'Họp xử lý khiếu nại khách hàng',
  TECH_INCIDENT: 'Họp xử lý sự cố kỹ thuật',
  HR_PAYROLL: 'Họp nhân sự & tiền lương',
  STRATEGY: 'Họp chiến lược kinh doanh',
  EMERGENCY: 'Họp khẩn cấp điều hành',
};

function mapMeetingRow(r: Record<string, unknown>): EnterpriseMeeting {
  return {
    id: Number(r.id),
    code: String(r.code),
    meetingType: r.meeting_type as MeetingType,
    severity: r.severity as EnterpriseMeeting['severity'],
    title: String(r.title),
    agenda: String(r.agenda),
    eventId: r.event_id ? Number(r.event_id) : null,
    chairCode: String(r.chair_code),
    attendeeCodes: JSON.parse(String(r.attendee_codes_json || '[]')) as string[],
    departmentIds: JSON.parse(String(r.department_ids_json || '[]')) as DepartmentId[],
    status: r.status as EnterpriseMeeting['status'],
    minutesSummary: String(r.minutes_summary || ''),
    actionItems: JSON.parse(String(r.action_items_json || '[]')) as MeetingActionItem[],
    startedAt: r.started_at ? String(r.started_at) : null,
    endedAt: r.ended_at ? String(r.ended_at) : null,
    createdAt: String(r.created_at),
  };
}

export function listEnterpriseEvents(db: DatabaseSync): EnterpriseEventRecord[] {
  const rows = db
    .prepare('SELECT * FROM enterprise_events ORDER BY id DESC LIMIT 40')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    eventKey: String(r.event_key),
    eventType: String(r.event_type),
    severity: r.severity as EnterpriseEventRecord['severity'],
    title: String(r.title),
    description: String(r.description),
    sourceRef: r.source_ref ? String(r.source_ref) : null,
    status: r.status as EnterpriseEventRecord['status'],
    detectedAt: String(r.detected_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));
}

export function listEnterpriseMeetings(db: DatabaseSync): EnterpriseMeeting[] {
  const rows = db
    .prepare('SELECT * FROM enterprise_meetings ORDER BY id DESC LIMIT 30')
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapMeetingRow);
}

export function getActiveMeeting(db: DatabaseSync): EnterpriseMeeting | null {
  const row = db
    .prepare("SELECT * FROM enterprise_meetings WHERE status = 'IN_PROGRESS' ORDER BY id DESC LIMIT 1")
    .get() as Record<string, unknown> | undefined;
  return row ? mapMeetingRow(row) : null;
}

/**
 * Selects only the relevant department heads/specialists (max 10 seats in ROOM_MEETING),
 * ensuring frontline Reception, Showroom, Sales & Warranty ALWAYS retain staff on duty!
 */
export function selectMeetingAttendees(
  db: DatabaseSync,
  departmentIds: DepartmentId[],
  includeViceDirector = true,
  excluded:ReadonlyMap<string,unknown>=new Map(),
): string[] {
  const candidatesOnRecord=db.prepare(`
    SELECT e.code,e.department_id,
      EXISTS(SELECT 1 FROM cases c WHERE c.assigned_employee_code=e.code
        AND c.stage NOT IN ('CANCELLED','HANDOVER_COMPLETED')) AS busy
    FROM employees e WHERE e.status NOT IN ('ON_LEAVE','ABSENT')
    ORDER BY busy ASC, e.kpi_score DESC,e.id ASC
  `).all() as Array<{code:string;department_id:DepartmentId}>;
  const people=candidatesOnRecord.filter(p=>!excluded.has(p.code));
  const attendees=new Set<string>();
  for(const code of includeViceDirector?['NV-001','NV-002']:['NV-001']){
    if(people.some(p=>p.code===code))attendees.add(code);
  }
  const counters=['ROOM_RECEPTION','ROOM_SHOWROOM','ROOM_SALES','ROOM_CSKH','ROOM_WARRANTY','ROOM_ACCOUNTING','ROOM_QUOTATION'];
  for(const dept of new Set(departmentIds)){
    if(attendees.size>=meetingChairs.length)break;
    if(['ROOM_DIRECTOR','ROOM_VICE_DIRECTOR'].includes(dept))continue;
    const candidates=people.filter(p=>p.department_id===dept);
    if(!candidates.length || (counters.includes(dept) && candidates.length<2))continue;
    attendees.add(candidates[0].code);
  }
  return [...attendees];
}

export function meetingWindow(slot:string){
  return !['ARRIVAL','DEPARTURE','CLOSED_SECURITY'].includes(slot);
}

// The business clock owns the deadline. A paused simulation cannot time out in real time.
export function expireMeeting(db:DatabaseSync,mode:AppMode){
  const row=db.prepare("SELECT id,clock_start,duration_minutes FROM enterprise_meetings WHERE status='IN_PROGRESS' ORDER BY id DESC LIMIT 1")
    .get() as {id:number;clock_start:string|null;duration_minutes:number|null}|undefined;
  if(!row)return;
  const {clock}=getWorkingTimeState(db,mode);
  const elapsed=row.clock_start?Date.parse(clock.isoString)-Date.parse(row.clock_start):0;
  if(elapsed<0 || elapsed>=(row.duration_minutes??15)*60000 || !meetingWindow(clock.activeSlot.code)){
    completeEnterpriseMeeting(db,mode,row.id,'SYSTEM');
  }
}

export function meetingBlock(db:DatabaseSync,mode:AppMode){
  expireMeeting(db,mode);
  const current=getActiveMeeting(db);
  if(current)return 'Phòng họp đang sử dụng cho '+current.code+'. Vui lòng kết thúc cuộc họp hiện tại trước.';
  if(!meetingWindow(getWorkingTimeState(db,mode).clock.activeSlot.code))return 'Chỉ triệu tập họp trong ca làm việc.';
  return null;
}

export function createEnterpriseMeeting(
  db: DatabaseSync,
  mode: AppMode,
  params: {
    meetingType: MeetingType;
    severity?: 'P0' | 'P1' | 'P2' | 'P3';
    title: string;
    agenda: string;
    departmentIds: DepartmentId[];
    eventId?: number | null;
    startImmediately?: boolean;
    durationMinutes?:number;
    actorCode: string;
  },
): EnterpriseMeeting {
  if(params.startImmediately!==false){
    const blocked=meetingBlock(db,mode);
    if(blocked)throw Error(blocked);
  }
  const duration=Number.isFinite(params.durationMinutes)?Math.min(180,Math.max(1,Math.round(params.durationMinutes!))):15;
  const clock=getWorkingTimeState(db,mode).clock;
  const attendees = selectMeetingAttendees(db, params.departmentIds, true,shiftExceptions(db,mode));
  if(!attendees.length || !['NV-001','NV-002'].includes(attendees[0]))throw Error('Không có lãnh đạo trực để chủ trì cuộc họp.');
  const chair=attendees[0];
  const count = (db.prepare('SELECT COALESCE(MAX(id),0) as c FROM enterprise_meetings').get() as { c: number }).c;
  const code = `MTG-${clock.dateKey.slice(0,4)}-${String(count + 1).padStart(3, '0')}`;
  const nowIso = new Date().toISOString();
  const status = params.startImmediately === false ? 'SCHEDULED' : 'IN_PROGRESS';
  const severity = params.severity ?? (params.meetingType === 'EMERGENCY' ? 'P0' : 'P2');

  // Do not publish decisions or assignments before a meeting actually ends.
  const actionItems: MeetingActionItem[] = [];
  const minutesSummary = '';
  let meetingId = 0;
  withTransaction(db, () => {
    const r = db
      .prepare(`
        INSERT INTO enterprise_meetings (
          code, meeting_type, severity, title, agenda, event_id, chair_code,
          attendee_codes_json, department_ids_json, status, minutes_summary,
          action_items_json, started_at, created_at, clock_start, duration_minutes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        code,
        params.meetingType,
        severity,
        params.title,
        params.agenda,
        params.eventId ?? null,chair,
        JSON.stringify(attendees),
        JSON.stringify([...new Set(params.departmentIds)]),
        status,
        minutesSummary,
        JSON.stringify(actionItems),
        status === 'IN_PROGRESS' ? nowIso : null,
        nowIso,
        status==='IN_PROGRESS'?clock.isoString:null, duration,
      );
    meetingId = Number(r.lastInsertRowid);

    if (params.eventId) {
      db.prepare("UPDATE enterprise_events SET status = 'IN_MEETING' WHERE id = ?").run(params.eventId);
    }

    // Keep action items on the meeting. The employee's existing task belongs to their dossier.
    writeActivityLog(
      db,
      mode,
      params.actorCode,
      'ROOM_MEETING',
      code,
      `[${severity}] Triệu tập ${MEETING_TYPE_LABELS[params.meetingType]} (${code}): ${params.title} — ${attendees.length} nhân sự tham dự.`,
      severity === 'P0' || severity === 'P1' ? 'WARN' : 'INFO',
    );
  });

  const created = mapMeetingRow(
    db.prepare('SELECT * FROM enterprise_meetings WHERE id = ?').get(meetingId) as Record<string, unknown>,
  );
  sseHub.emit(mode, 'MEETING_UPDATED', created);
  return created;
}

export function completeEnterpriseMeeting(
  db: DatabaseSync,
  mode: AppMode,
  meetingId: number,
  actorCode: string,
  summary?:string,
): EnterpriseMeeting {
  const row = db.prepare('SELECT * FROM enterprise_meetings WHERE id = ?').get(meetingId) as
    | Record<string, unknown>
    | undefined;
  if (!row) throw new Error('Không tìm thấy cuộc họp.');
  if(row.status!=='IN_PROGRESS')throw Error('Cuộc họp không còn diễn ra.');

  const nowIso=getWorkingTimeState(db,mode).clock.isoString;
  const meeting=mapMeetingRow(row);
  const elapsed=row.clock_start?Date.parse(nowIso)-Date.parse(String(row.clock_start)):0;
  const tasks:Partial<Record<DepartmentId,string>>={
    ROOM_SALES:'Xác nhận phương án và hẹn lại khách',
    ROOM_TECH:'Kiểm tra cấu hình, đề xuất linh kiện tương thích',
    ROOM_WAREHOUSE:'Đối chiếu hàng còn khả dụng và lịch nhập hàng',
    ROOM_QUOTATION:'Cập nhật giá và trình duyệt phương án',
    ROOM_ACCOUNTING:'Đối chiếu các khoản đã thu và còn thiếu',
    ROOM_ASSEMBLY:'Kiểm tra tiến độ lắp máy và kết quả QA',
    ROOM_CSKH:'Liên hệ khách và ghi nhận phản hồi',
    ROOM_VICE_DIRECTOR:'Tổng hợp kết quả và báo cáo người chủ trì',
    ROOM_HR:'Đối chiếu bảng công và phân công nhân sự',
    ROOM_WARRANTY:'Xác minh tình trạng bảo hành và lịch trả máy',
  };
  const conclusion=summary?.trim().slice(0,500);
  const interrupted=elapsed<0 || (elapsed<15000 && !conclusion);
  const items:MeetingActionItem[]=[];
  const topic=meeting.agenda.trim()||meeting.title;
  if(!interrupted){
    for(const code of meeting.attendeeCodes.filter(c=>c!==meeting.chairCode)){
      const person=db.prepare('SELECT full_name,department_id FROM employees WHERE code=?').get(code);
      if(!person)continue;
      const departmentId=person.department_id as DepartmentId;
      items.push({assigneeCode:code,assigneeName:String(person.full_name),departmentId,
        deadline:new Date(Date.parse(nowIso)+6*3600000).toISOString(),
        taskTitle:(tasks[departmentId]??'Kiểm tra phần việc của bộ phận')+' · '+topic.slice(0,140)});
    }
  }
  const minutes=interrupted?'Kết thúc sớm, chưa ghi nhận kết luận.':
    (conclusion||'Chưa có kết luận nhập tay. Các bộ phận cần rà soát nội dung đã nêu.')+' Có '+items.length+' việc cần theo dõi.';
  withTransaction(db, () => {
    const update=db.prepare(`UPDATE enterprise_meetings SET status='COMPLETED',ended_at=?,minutes_summary=?,action_items_json=?
      WHERE id=? AND status='IN_PROGRESS'`).run(nowIso,minutes,JSON.stringify(items),meetingId);
    if(!update.changes)throw Error('Cuộc họp đã kết thúc.');
    if(row.event_id)db.prepare("UPDATE enterprise_events SET status='OPEN',resolved_at=NULL WHERE id=? AND status='IN_MEETING'").run(Number(row.event_id));
    writeActivityLog(
      db,
      mode,
      actorCode,
      'ROOM_MEETING',
      String(row.code),
      `Kết thúc cuộc họp ${row.code} (${row.title}). Nhân sự quay về vị trí thực hiện nhiệm vụ.`,
      'INFO',
    );
  });

  const updated = mapMeetingRow(
    db.prepare('SELECT * FROM enterprise_meetings WHERE id = ?').get(meetingId) as Record<string, unknown>,
  );
  sseHub.emit(mode, 'MEETING_UPDATED', updated);
  return updated;
}

/**
 * V16 Real-Data Event Detector:
 * Scans live SQLite operational tables for out-of-stock critical SKUs, overdue/VIP failed cases,
 * QA failures, inventory discrepancies & cost anomalies. Never duplicates incidents (`event_key` UNIQUE).
 */
export function scanAndTriggerEnterpriseEvents(
  db: DatabaseSync,
  mode: AppMode,
  autoConveneEmergency = false,
): { newEvents: EnterpriseEventRecord[]; triggeredMeeting: EnterpriseMeeting | null } {
  refreshDeadlines(db,mode);
  const detected: Array<{
    key: string;
    type: string;
    severity: 'P0' | 'P1' | 'P2' | 'P3';
    title: string;
    description: string;
    ref: string;
    depts: DepartmentId[];
    meetingType: MeetingType;
  }> = [];

  // 1. Critical Component Out of Stock
  const oosRows = db
    .prepare('SELECT sku, name FROM components WHERE stock_qty-reserved_qty <= 0 ORDER BY sell_price DESC')
    .all() as Array<{ sku: string; name: string }>;
  for (const c of oosRows) {
    detected.push({
      key: `OOS:${c.sku}`,
      type: 'OUT_OF_STOCK',
      severity: 'P1',
      title: `Hết hàng linh kiện chủ lực: ${c.name}`,
      description: `Mã ${c.sku} đã về 0 tồn kho, cần nhập bổ sung hoặc tư vấn mã tương đương.`,
      ref: c.sku,
      depts: ['ROOM_WAREHOUSE', 'ROOM_TECH', 'ROOM_QUOTATION'],
      meetingType: 'INVENTORY_REVIEW',
    });
  }

  // 2. Overdue or VIP/QA Failed Cases
  const problemCases = db
    .prepare(`
      SELECT c.code, c.title, c.stage, c.is_overdue, c.compatibility_status, c.qa_passed, cu.tier
      FROM cases c
      LEFT JOIN customers cu ON cu.id = c.customer_id
      WHERE c.stage NOT IN ('HANDOVER_COMPLETED','CANCELLED')
        AND (c.is_overdue = 1 OR c.compatibility_status = 'FAIL')
      ORDER BY c.priority ASC,c.deadline ASC
    `)
    .all() as Array<{
    code: string;
    title: string;
    stage: string;
    is_overdue: number;
    compatibility_status: string;
    qa_passed: number;
    tier: string | null;
  }>;

  for (const pc of problemCases) {
    const isVip = pc.tier === 'VIP' || pc.tier === 'ENTERPRISE';
    if (pc.is_overdue === 1) {
      detected.push({
        key: `OVERDUE:${pc.code}`,
        type: isVip ? 'VIP_ORDER_ISSUE' : 'CASE_OVERDUE',
        severity: isVip ? 'P0' : 'P1',
        title: `Hồ sơ ${isVip ? 'VIP ' : ''}quá hạn xử lý: ${pc.code}`,
        description: `${pc.title} đang bị trễ hạn tại giai đoạn ${pc.stage}.`,
        ref: pc.code,
        depts: ['ROOM_SALES', 'ROOM_TECH', 'ROOM_ASSEMBLY'],
        meetingType: 'EMERGENCY',
      });
    }
    if (pc.compatibility_status === 'FAIL') {
      detected.push({
        key: `COMPAT_FAIL:${pc.code}`,
        type: 'TECH_INCOMPATIBLE',
        severity: 'P1',
        title: `Xung đột phần cứng trên hồ sơ ${pc.code}`,
        description: `Phát hiện lỗi tương thích linh kiện cần Kỹ thuật & Báo giá điều chỉnh ngay.`,
        ref: pc.code,
        depts: ['ROOM_TECH', 'ROOM_SALES', 'ROOM_QUOTATION'],
        meetingType: 'TECH_INCIDENT',
      });
    }
  }

  const nowIso = new Date().toISOString();
  const newEvents: EnterpriseEventRecord[] = [];
  let triggeredMeeting: EnterpriseMeeting | null = null;

  // Reconcile only events owned by these detectors. A meeting by itself fixes no inventory or case.
  const keys=detected.map(d=>d.key);
  const resolved=db.prepare(`UPDATE enterprise_events SET status='RESOLVED',resolved_at=?
    WHERE status='OPEN' AND (event_key LIKE 'OOS:%' OR event_key LIKE 'OVERDUE:%' OR event_key LIKE 'COMPAT_FAIL:%')
    AND event_key NOT IN (SELECT value FROM json_each(?))`).run(nowIso,JSON.stringify(keys));
  detected.sort((a,b)=>a.severity.localeCompare(b.severity));
  for (const d of detected) {
    const exists=db.prepare('SELECT id,status FROM enterprise_events WHERE event_key=?').get(d.key);
    if(exists && exists.status!=='RESOLVED')continue;

    const r = db
      .prepare(`
        INSERT INTO enterprise_events (event_key, event_type, severity, title, description, source_ref, status, detected_at)
        VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?)
        ON CONFLICT(event_key) DO UPDATE SET status='OPEN',resolved_at=NULL,detected_at=excluded.detected_at,
          severity=excluded.severity,title=excluded.title,description=excluded.description
      `)
      .run(d.key, d.type, d.severity, d.title, d.description, d.ref, nowIso);

    const evId = Number(exists?.id??r.lastInsertRowid);
    newEvents.push({
      id: evId,
      eventKey: d.key,
      eventType: d.type,
      severity: d.severity,
      title: d.title,
      description: d.description,
      sourceRef: d.ref,
      status: 'OPEN',
      detectedAt: nowIso,
    });

    writeActivityLog(
      db,
      mode,
      'NV-001',
      'ROOM_DIRECTOR',
      d.ref,
      `[Event Engine ${d.severity}] Phát hiện sự kiện: ${d.title} — Đã báo cáo Giám đốc Lưu Hoàng Thái & Phó GĐ Tạ Quang Sơn.`,
      d.severity === 'P0' ? 'ERROR' : 'WARN',
    );

    if (autoConveneEmergency && !triggeredMeeting && (d.severity === 'P0' || d.severity === 'P1') &&
        !meetingBlock(db,mode) && selectMeetingAttendees(db,[]).length) {
      triggeredMeeting = createEnterpriseMeeting(db, mode, {
        meetingType: d.meetingType,
        severity: d.severity,
        title: d.title,
        agenda: d.description,
        departmentIds: d.depts,
        eventId: evId,
        startImmediately: true,
        actorCode: 'NV-001',
      });
    }
  }

  if (newEvents.length > 0 || resolved.changes) {
    sseHub.emit(mode, 'EVENTS_UPDATED', { count: newEvents.length });
  }

  return { newEvents, triggeredMeeting };
}

export function finishAction(db:DatabaseSync,mode:AppMode,id:number,code:string,actor:string,manager:boolean){
  const row=db.prepare("SELECT * FROM enterprise_meetings WHERE id=? AND status='COMPLETED'").get(id);
  if(!row)throw Error('Chỉ cập nhật việc của cuộc họp đã kết thúc.');
  const meeting=mapMeetingRow(row);
  const item=meeting.actionItems.find(a=>a.assigneeCode===code);
  if(!item || (!manager && actor!==code && actor!==meeting.chairCode))throw Error('Không có quyền cập nhật đầu việc này.');
  if(item.completedAt)throw Error('Việc này đã hoàn thành.');
  item.completedAt=getWorkingTimeState(db,mode).clock.isoString;
  item.completedBy=actor;
  const result=db.prepare('UPDATE enterprise_meetings SET action_items_json=? WHERE id=? AND action_items_json=?')
    .run(JSON.stringify(meeting.actionItems),id,String(row.action_items_json));
  if(!result.changes)throw Error('Danh sách đã thay đổi. Hãy tải lại.');
  writeActivityLog(db,mode,actor,item.departmentId,meeting.code,'Hoàn thành việc sau họp · '+item.assigneeName+' · '+item.taskTitle,'INFO');
  sseHub.emit(mode,'MEETING_UPDATED',meeting);
  return meeting;
}
