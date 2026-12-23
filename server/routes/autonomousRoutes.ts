import {refreshDeadlines} from '../services/workingTimeService.js';
import {lastFrame,receiveFrame} from '../services/presence.js';
import { Router } from 'express';
import {
  attachModeDb,
  requireAuth,
  requirePermission,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { writeAuditLog } from '../middleware/audit.js';
import {
  getWorkingTimeState,

  saveSimulationSnapshot,
  updateWorkingTimeConfig,
} from '../services/workingTimeService.js';
import {
  completeEnterpriseMeeting, finishAction,
  createEnterpriseMeeting,
  getActiveMeeting,
  expireMeeting,
  listEnterpriseEvents,
  listEnterpriseMeetings,
  scanAndTriggerEnterpriseEvents,
} from '../services/meetingEventService.js';
import { dispatchZaloEmergencyAlert } from '../services/zaloService.js';
import type { ClockSpeedMultiplier, DepartmentId, MeetingType } from '../../shared/types.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

// V14: Smart Working Time Endpoints
router.get('/autonomous/time', (req, res) => {
  const authed = req as AuthenticatedRequest;
  const state = getWorkingTimeState(authed.db, authed.appMode);
  res.json({ ok: true, ...state });
});

router.put('/autonomous/time', requirePermission('simulation:control'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = (req.body ?? {}) as Record<string, unknown>;
  if(authed.appMode==='LIVE' && (b.clockMode==='SIMULATED'||b.jumpToIsoOrHm||Number(b.speedMultiplier)>1||b.paused===true||b.isPaused===true)){
    res.status(400).json({error:'LIVE dùng giờ thực. Chuyển sang Simulation để chỉnh đồng hồ.'});return;
  }
  const pausedVal =
    typeof b.isPaused === 'boolean' ? b.isPaused : typeof b.paused === 'boolean' ? b.paused : undefined;
  const workDaysVal = Array.isArray(b.workDaysOfWeek)
    ? (b.workDaysOfWeek as number[])
    : Array.isArray(b.workdays)
      ? (b.workdays as number[])
      : undefined;
  const slotsVal = Array.isArray(b.scheduleSlots)
    ? b.scheduleSlots
    : Array.isArray(b.slots)
      ? b.slots
      : undefined;

  if(b.expectedClock!==undefined && (authed.appMode!=='SIMULATION' || b.expectedClock!==getWorkingTimeState(authed.db,authed.appMode).config.updatedAt || getActiveMeeting(authed.db))){
    res.status(409).json({error:'Đồng hồ đã đổi hoặc có cuộc họp mới. Đã dừng trình diễn.'});return;
  }
  if(b.expectedSchedule!==undefined){
    const config=getWorkingTimeState(authed.db,authed.appMode).config;
    if(b.expectedSchedule!==JSON.stringify([config.payrollCutoffDay,config.payrollPayDay,config.scheduleSlots])){
      res.status(409).json({error:'Lịch đã thay đổi ở tab khác. Hãy kiểm tra lại trước khi lưu.'});return;
    }
  }
  if([b.payrollCutoffDay,b.payrollPayDay].some(d=>d!==undefined && (!Number.isInteger(d)||Number(d)<1||Number(d)>28))){
    res.status(400).json({error:'Ngày chốt công và phát lương phải từ 1 đến 28.'});return;
  }
  if(slotsVal){
    const hm=/^([01]\d|2[0-3]):[0-5]\d$/;
    const defaults=getWorkingTimeState(authed.db,authed.appMode).config.scheduleSlots;
    const mins=(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3));
    if(slotsVal.length!==defaults.length || slotsVal.some((slot,i)=>!slot||slot.code!==defaults[i].code ||
      !hm.test(slot.startHm)||!hm.test(slot.endHm)||slot.endHm!==slotsVal[(i+1)%slotsVal.length]?.startHm) ||
      slotsVal.reduce((sum,s)=>sum+(mins(s.endHm)-mins(s.startHm)+1440)%1440,0)!==1440 ||
      slotsVal.some(s=>s.startHm===s.endHm)){
      res.status(400).json({error:'Lịch phải kín 24 giờ. Giờ kết thúc mỗi ca phải trùng giờ bắt đầu ca kế tiếp.'});return;
    }
  }
  if((b.speedMultiplier!==undefined && ![1,2,5,10,30,60].includes(Number(b.speedMultiplier))) ||
    (typeof b.jumpToIsoOrHm==='string' && !/^(?:\+1d )?(?:[01]?\d|2[0-3]):[0-5]\d$/.test(b.jumpToIsoOrHm) &&
      (!/^\d{4}-\d{2}-\d{2}T/.test(b.jumpToIsoOrHm)||!Number.isFinite(Date.parse(b.jumpToIsoOrHm))))){
    res.status(400).json({error:'Thời điểm hoặc tốc độ không hợp lệ.'});return;
  }
  const updated = updateWorkingTimeConfig(authed.db, authed.appMode, {
    clockMode: b.clockMode === 'REALTIME' || b.clockMode === 'SIMULATED' ? b.clockMode : undefined,
    speedMultiplier: b.speedMultiplier ? (Number(b.speedMultiplier) as ClockSpeedMultiplier) : undefined,
    isPaused: pausedVal,
    jumpToIsoOrHm: typeof b.jumpToIsoOrHm === 'string' ? b.jumpToIsoOrHm : undefined,
    workDaysOfWeek: workDaysVal,
    holidays: Array.isArray(b.holidays) ? (b.holidays as never) : undefined,
    scheduleSlots: slotsVal as never,
    payrollCutoffDay: b.payrollCutoffDay ? Number(b.payrollCutoffDay) : undefined,
    payrollPayDay: b.payrollPayDay ? Number(b.payrollPayDay) : undefined,
    actorCode: authed.user!.employeeCode,
  });
  refreshDeadlines(authed.db,authed.appMode);
  expireMeeting(authed.db,authed.appMode);
  writeAuditLog(
    authed.db,
    req,
    'WORK_TIME_UPDATE',
    'SYSTEM',
    'work_time_config',
    `Cập nhật đồng hồ vận hành (${updated.clock.dateKey} ${updated.clock.hm}, x${updated.config.speedMultiplier})`,
  );
  res.json({ ok: true, ...updated, state: updated });
});

// V16: Enterprise Events & Emergency Meetings Endpoints
router.get('/autonomous/events', (req, res) => {
  const authed = req as AuthenticatedRequest;
  scanAndTriggerEnterpriseEvents(authed.db, authed.appMode, false);
  res.json({
    events: listEnterpriseEvents(authed.db),
    meetings: listEnterpriseMeetings(authed.db),
    activeMeeting: getActiveMeeting(authed.db),
  });
});

router.post('/autonomous/events/scan', requirePermission('cases:read'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  const autoConvene = Boolean((req.body ?? {}).autoConvene);
  const result = scanAndTriggerEnterpriseEvents(authed.db, authed.appMode, autoConvene);
  if (result.triggeredMeeting) {
    await dispatchZaloEmergencyAlert(
      authed.db,
      authed.appMode,
      `🚨 [HỌP KHẨN ${result.triggeredMeeting.severity}] ${result.triggeredMeeting.title} — Chủ trì: Giám đốc Lưu Hoàng Thái.`,
      `MTG_ALERT:${result.triggeredMeeting.code}`,
    );
  }
  res.json({
    ok: true,
    ...result,
    triggered: result.newEvents,
    events: listEnterpriseEvents(authed.db),
    meetings: listEnterpriseMeetings(authed.db),
  });
});

router.post('/autonomous/meetings', requirePermission('cases:write'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  const b = (req.body ?? {}) as {
    meetingType?: MeetingType;
    type?: MeetingType;
    severity?: 'P0' | 'P1' | 'P2' | 'P3';
    title?: string;
    agenda?: string;
    reason?: string;
    departmentIds?: DepartmentId[];
    departments?: DepartmentId[];
    startImmediately?: boolean;
    durationMinutes?:number;
  };
  const deptList =
    Array.isArray(b.departmentIds) && b.departmentIds.length > 0
      ? b.departmentIds
      : Array.isArray(b.departments) && b.departments.length > 0
        ? b.departments
        : (['ROOM_SALES', 'ROOM_TECH', 'ROOM_WAREHOUSE'] as DepartmentId[]);

  let meeting;
  try {
    meeting = createEnterpriseMeeting(authed.db, authed.appMode, {
    durationMinutes:b.durationMinutes,
    meetingType: b.meetingType || b.type || 'EMERGENCY',
    severity: b.severity || 'P1',
    title: (b.title || 'Họp điều hành đột xuất').trim(),
    agenda: (b.agenda || b.reason || 'Rà soát tiến độ đơn hàng, tồn kho và phân công xử lý sự cố.').trim(),
    departmentIds: deptList,
    startImmediately: b.startImmediately !== false,
    actorCode: authed.user!.employeeCode,
    });
  }catch(error){
    res.status(409).json({error:error instanceof Error?error.message:'Không thể mở cuộc họp.'});
    return;
  }

  if(meeting.status==='IN_PROGRESS')await dispatchZaloEmergencyAlert(
    authed.db,
    authed.appMode,
    `📢 [TRIỆU TẬP HỌP ${meeting.code}] ${meeting.title} (${meeting.attendeeCodes.length} nhân sự tại Phòng họp).`,
    `MTG_CREATE:${meeting.code}`,
  );

  writeAuditLog(authed.db, req, 'MEETING_CREATE', 'MEETING', meeting.code, meeting.title);
  res.status(201).json({ ok: true, meeting });
});

router.post('/autonomous/meetings/:id/actions/:code', (req,res)=>{
  const a=req as unknown as AuthenticatedRequest;
  try{
    const meeting=finishAction(a.db,a.appMode,Number(req.params.id),String(req.params.code),a.user!.employeeCode,
      ['ADMIN','DIRECTOR','VICE_DIRECTOR'].includes(a.user!.role));
    writeAuditLog(a.db,req,'MEETING_ACTION_COMPLETE','MEETING',meeting.code,String(req.params.code));
    res.json({meeting});
  }catch(e){res.status(409).json({error:e instanceof Error?e.message:'Chưa thể hoàn tất.'});}
});

router.post('/autonomous/meetings/:id/complete', requirePermission('cases:write'), (req, res) => {
  const authed = req as AuthenticatedRequest;
  try {
    const meeting = completeEnterpriseMeeting(
      authed.db,
      authed.appMode,
      Number(req.params.id),
      authed.user!.employeeCode,
      typeof req.body?.summary==='string'?req.body.summary:undefined,
    );
    writeAuditLog(authed.db, req, 'MEETING_COMPLETE', 'MEETING', meeting.code, 'Kết thúc cuộc họp & ban hành biên bản');
    res.json({ ok: true, meeting });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể kết thúc cuộc họp.' });
  }
});

// Bug Fix #6 & #7: Persist & Restore Simulation Runtime Snapshot across reloads & Dashboard navigation
router.get('/autonomous/snapshot', (req, res) => {
  const authed = req as AuthenticatedRequest;
  res.json({ snapshot: lastFrame(authed.db,authed.appMode) });
});

router.put('/autonomous/snapshot', (req, res) => {
  const authed = req as AuthenticatedRequest;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const snap =
    body.snapshot && typeof body.snapshot === 'object'
      ? (body.snapshot as Record<string, unknown>)
      : body;
  if ('updatedAt' in snap || 'clockRevision' in snap || 'cityStats' in snap) {
    res.json({ok:true,accepted:receiveFrame(authed.db,authed.appMode,snap)});
    return;
  }
  if (authed.appMode === 'SIMULATION' && !lastFrame(authed.db,authed.appMode)?.clockRevision) {
    saveSimulationSnapshot(authed.db, snap);
  }
  res.json({ ok: true });
});

export default router;
