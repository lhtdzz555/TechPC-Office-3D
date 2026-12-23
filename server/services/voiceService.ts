import {moveMonth,payoutPreview} from './payrollCycle.js';
import {markPayrollPaid} from './hrPayrollService.js';
import {withTransaction} from '../db/connection.js';
import {salesLedger} from './salesLedger.js';
import {workQueue} from './operations.js';
import {getBot} from './zaloBot.js';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AppMode, AuthUser, DepartmentId } from '../../shared/types.js';
import { hasPermission } from '../../shared/rbac.js';
import { writeActivityLog } from '../middleware/audit.js';
import { advanceCase } from './workflowService.js';
import { approveQuotation } from './quotationService.js';
import {
  approveMonthlyPayroll,
  calculateMonthlyPayroll,
  listDailyAttendance,
  synthesizeMonthlyAttendanceFromLogs, listAttendance, payrollRefresh,
} from './hrPayrollService.js';
import {dbManager} from '../db/connection.js';
import {officeReport,NoReport} from './officeReports.js';
import {directSpeech,noteText,reportRequest,reportTypes,salaryReport,payrollMonth,words,type ReportType} from '../../shared/zaloReports.js';
import { getWorkingTimeState, updateWorkingTimeConfig } from './workingTimeService.js';
import { meetingBlock, selectMeetingAttendees, createEnterpriseMeeting, listEnterpriseEvents, scanAndTriggerEnterpriseEvents } from './meetingEventService.js';
import { sseHub } from './sseHub.js';

export type VoiceClientAction =
  | { type: 'CAMERA_FOCUS'; departmentId: DepartmentId }
  | { type: 'CAMERA_PRESET'; preset: string }
  | { type: 'NAVIGATE'; path: string };

export interface VoiceResponse {
  ok: boolean;
  intent: string;
  replyText: string;
  recognizedText?: string;
  engineMode?: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER';
  awaitingFollowUp?: boolean;
  requiresConfirmation?: boolean;
  confirmationId?: string;
  actionSummary?: string;
  clientAction?: VoiceClientAction;
  data?: unknown;
}

interface PendingAction {
  id: string;
  userId: number;
  mode: AppMode;
  intent: string;
  params: Record<string, unknown>;
  expiresAt: number;
}

interface VoiceConversationContext {
  pendingIntent?: 'TRANSFER_CASE' | 'CHECK_STOCK' | 'CONVENE_MEETING';
  partialDept?: { dept: DepartmentId; label: string };
  partialCaseCode?: string;
  lastCaseCode?: string;
  lastDepartment?: DepartmentId;
  updatedAt: number;
}

const pendingConfirmations = new Map<string, PendingAction>();
const voiceSessions = new Map<string, VoiceConversationContext>();

export function stripVn(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getVoiceEngineStatus(): {
  engineMode: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER';
  llmConfigured: boolean;
  model: string;
} {
  const apiKey = (process.env.VOICE_LLM_API_KEY || '').trim();
  const model = (process.env.VOICE_LLM_MODEL || 'gemini-2.5-flash').trim();
  return {
    engineMode: apiKey ? 'LLM_ADAPTER' : 'INTERNAL_NLU_V2',
    llmConfigured: Boolean(apiKey),
    model: apiKey ? model : 'TechPC Vietnamese NLU 2.0 (Local)',
  };
}

const ROOM_KEYWORDS: Array<{ keywords: string[]; dept: DepartmentId; label: string }> = [
  { keywords: ['le tan', 'sanh'], dept: 'ROOM_RECEPTION', label: 'Sảnh lễ tân' },
  { keywords: ['showroom', 'trung bay'], dept: 'ROOM_SHOWROOM', label: 'Showroom PC' },
  { keywords: ['kinh doanh', 'sales', 'ban hang'], dept: 'ROOM_SALES', label: 'Phòng kinh doanh' },
  { keywords: ['cskh', 'ban giao', 'cham soc'], dept: 'ROOM_CSKH', label: 'Phòng CSKH & Bàn giao' },
  { keywords: ['bao gia'], dept: 'ROOM_QUOTATION', label: 'Phòng báo giá' },
  { keywords: ['ke toan', 'tai chinh'], dept: 'ROOM_ACCOUNTING', label: 'Phòng kế toán' },
  { keywords: ['nhan su', 'tien luong', 'hr'], dept: 'ROOM_HR', label: 'Phòng nhân sự' },
  { keywords: ['pho giam doc', 'pgd', 'ta quang son', 'quang son'], dept: 'ROOM_VICE_DIRECTOR', label: 'Phòng phó giám đốc' },
  { keywords: ['giam doc', 'ceo', 'luu hoang thai', 'hoang thai'], dept: 'ROOM_DIRECTOR', label: 'Phòng giám đốc' },
  { keywords: ['phong hop'], dept: 'ROOM_MEETING', label: 'Phòng họp' },
  { keywords: ['ky thuat', 'tech'], dept: 'ROOM_TECH', label: 'Phòng kỹ thuật' },
  { keywords: ['kho linh kien', 'phong kho', 'kho'], dept: 'ROOM_WAREHOUSE', label: 'Kho linh kiện' },
  { keywords: ['lap rap', 'kiem thu', 'test may'], dept: 'ROOM_ASSEMBLY', label: 'Phòng lắp ráp' },
  { keywords: ['bao hanh', 'rma'], dept: 'ROOM_WARRANTY', label: 'Phòng bảo hành' },
  { keywords: ['nghi ngoi', 'lounge'], dept: 'ROOM_LOUNGE', label: 'Khu nghỉ ngơi' },
  { keywords: ['pantry', 'ca phe'], dept: 'ROOM_PANTRY', label: 'Pantry & Cà phê' },
];

const CAMERA_PRESET_KEYWORDS: Array<{ keywords: string[]; preset: string; label: string }> = [
  { keywords: ['bai do xe', 'nha xe', 'cho do xe', 'bai xe', 'parking'], preset: 'PARKING', label: 'Bãi đỗ xe thông minh' },
  { keywords: ['thanh pho', 'toan canh thanh pho', 'do thi'], preset: 'CITY_OVERVIEW', label: 'Toàn cảnh thành phố 3D' },
  { keywords: ['mat tien', 'ngoai that'], preset: 'FACADE', label: 'Mặt tiền trụ sở TechPC' },
  { keywords: ['cong chinh', 'cua chinh'], preset: 'MAIN_GATE', label: 'Cổng chính TechPC' },
  { keywords: ['duong pho', 'giao thong'], preset: 'STREET', label: 'Đường phố trung tâm' },
  { keywords: ['dien anh', 'flycam', 'trinh dien'], preset: 'CINEMATIC_TOUR', label: 'Trình diễn Flycam điện ảnh' },
  { keywords: ['toan canh van phong', 'toan canh'], preset: 'OFFICE_OVERVIEW', label: 'Toàn cảnh Văn phòng 3D' },
];

function detectDepartments(ascii: string): Array<{ dept: DepartmentId; label: string }> {
  const matches: Array<{ dept: DepartmentId; label: string }> = [];
  let working = ascii;
  for (const r of ROOM_KEYWORDS) {
    if (r.keywords.some((k) => working.includes(k))) {
      matches.push({ dept: r.dept, label: r.label });
      if (r.dept === 'ROOM_VICE_DIRECTOR') {
        working = working.replace(/pho giam doc/g, '');
      }
    }
  }
  return matches;
}

function detectCameraPreset(ascii: string): { preset: string; label: string } | null {
  for (const p of CAMERA_PRESET_KEYWORDS) {
    if (p.keywords.some((k) => ascii.includes(k))) {
      return { preset: p.preset, label: p.label };
    }
  }
  return null;
}

function extractBudgetVnd(ascii: string): number | null {
  const m = ascii.match(/(\d+(?:[.,]\d+)?)\s*(trieu|tr|cu|m)\b/i);
  if (m) {
    const val = Number(m[1].replace(',', '.'));
    if (!Number.isNaN(val) && val > 0) return Math.round(val * 1_000_000);
  }
  return null;
}

async function tryOptionalLlmNormalize(rawText: string): Promise<string | null> {
  const apiKey = (process.env.VOICE_LLM_API_KEY || '').trim();
  const baseUrl = (process.env.VOICE_LLM_BASE_URL || '').trim();
  if (!apiKey || !baseUrl) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.VOICE_LLM_MODEL || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'Chuẩn hóa câu lệnh điều hành doanh nghiệp TechPC sang câu tiếng Việt ngắn gọn giữ nguyên mã hồ sơ, tên nhân viên, mã linh kiện, số tiền, giờ giấc.',
          },
          { role: 'user', content: rawText },
        ],
        temperature: 0,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return json.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

function queueConfirmation(
  user: AuthUser,
  mode: AppMode,
  intent: string,
  params: Record<string, unknown>,
  actionSummary: string,
  replyText: string,
  engineMode: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER',
  recognizedText: string,
): VoiceResponse {
  for(const [id,item] of pendingConfirmations)if(item.expiresAt<=Date.now())pendingConfirmations.delete(id);
  const confId = crypto.randomUUID();
  pendingConfirmations.set(confId, {
    id: confId,
    userId: user.id,
    mode,
    intent,
    params,
    expiresAt: Date.now() + 180_000,
  });
  return {
    ok: true,
    intent,
    recognizedText,
    engineMode,
    requiresConfirmation: true,
    confirmationId: confId,
    actionSummary,
    replyText,
  };
}

function canSend(user:AuthUser,type:ReportType){
  return hasPermission(user.role,'zalo:send_report') && hasPermission(user.role,'reports:read') &&
    (!salaryReport(type) || hasPermission(user.role,'payroll:read_all'));
}
export function cancelConfirmation(user:AuthUser,mode:AppMode,id:string){
  const p=pendingConfirmations.get(id);
  if(p?.userId===user.id && p.mode===mode)pendingConfirmations.delete(id);
}
type Delivery={type:ReportType|'NOTE';parts:string[];recipient:string;period?:string;employee?:string};
type Prepared={delivery:Delivery;label:string};
function prepareReport(db:DatabaseSync,mode:AppMode,user:AuthUser,type:ReportType,raw:string,local=false,spoken=false):VoiceResponse|Prepared {
  if(!canSend(user,type))return {ok:false,intent:'FORBIDDEN',replyText:'Tài khoản chưa có quyền gửi báo cáo này.'};
  const recipient=getBot(dbManager.getDb('LIVE')).recipient();
  const linkHelp='Chưa ghép Zalo Bot Manager. Hãy mở Kết nối Zalo và ghép tài khoản trước.';
  if(!recipient && !local)return {ok:false,intent:'ZALO_NOT_LINKED',replyText:linkHelp};
  try{
    const q=words(raw).replace(/\b(?:cua |tai )?van phong 3d\b/g,'').trim();
    const code=q.match(/\bnv\s*-?\s*(\d{1,5})\b/);
    let employee=code?'NV-'+code[1].padStart(3,'0'):undefined;
    if(salaryReport(type) && !employee){
      const matches=db.prepare('SELECT code AS employee_code,full_name FROM employees').all()
        .filter(r=>q.includes(words(String(r.full_name))));
      if(matches.length===1)employee=String(matches[0].employee_code);
      else if(matches.length>1 || (spoken && /\b(?:cua|rieng|chi minh|chi cho|nv|tung nguoi|danh cho)\b/.test(q)) || /\b(?:phieu luong|luong (?:cua|cho|rieng)|luong (?!nhan vien|thang|qua|ve|zalo|hom nay|giup|len|toan|ca cong ty|tat ca|cong ty)|luong nhan vien (?!thang|qua|ve|zalo|hom nay|giup|len|toan|ca cong ty|tat ca|cong ty)|nv |phong |bo phan)\b/.test(q))
        throw new NoReport('Để gửi riêng một người, hãy nói mã nhân viên, ví dụ “Gửi bảng lương NV-001 qua Zalo”.');
    }
    const month=salaryReport(type)?payrollMonth(q.replace(code?.[0]??'',''),getWorkingTimeState(db,mode).clock.monthKey):undefined;
    if(month===null)throw new NoReport('Kỳ lương chưa rõ. Hãy nói tháng và năm, ví dụ tháng 12 năm 2026.');
    const {parts,period}=officeReport(db,mode,type,month,employee);
    const data={parts,period,type,label:recipient?.label??''};
    if(!recipient)return {ok:true,intent:'LOCAL_PREVIEW',replyText:linkHelp,data};
    return {delivery:{type,parts,period,employee,recipient:recipient.key},label:recipient.label};
  }catch(e){
    return {ok:false,intent:'REPORT_UNAVAILABLE',replyText:e instanceof NoReport?e.message:'Chưa đọc được dữ liệu báo cáo. Vui lòng thử lại.'};
  }
}


function prepareNote(mode:AppMode,user:AuthUser,note:string):Prepared|VoiceResponse{
  if(!canSend(user,'DAY'))return {ok:false,intent:'FORBIDDEN',replyText:'Không có quyền gửi Zalo.'};
  if(!note || /\b(?:mat khau|password|khoa bi mat|token|otp|api key|ma pin)\b/.test(words(note)))
    return {ok:false,intent:'NOTE_INVALID',replyText:'Cần nội dung lời nhắn. Không đưa mật khẩu hay khóa truy cập vào tin.'};
  const to=getBot(dbManager.getDb('LIVE')).recipient();
  if(!to)return {ok:false,intent:'ZALO_NOT_LINKED',replyText:'Hãy ghép Zalo Bot Manager trước.'};
  const parts=['TechPC · '+(mode==='LIVE'?'LIVE':'Văn phòng 3D')+' · Lời nhắn\n'+note];
  return {delivery:{recipient:to.key,parts,type:'NOTE'},label:to.label};
}

function manualPreview(result:Prepared|VoiceResponse,user:AuthUser,mode:AppMode,raw:string):VoiceResponse{
  if(!('delivery' in result))return result;
  const {delivery,label}=result;
  const {parts,period,type}=delivery;
  const note=type!=='NOTE'&&salaryReport(type)?' Chỉ gửi thông tin cho người nhận đã ghép. Không chuyển tiền hay cập nhật trạng thái lương.':'';
  const action='Gửi thật tới '+label+' · '+parts.length+' tin qua Zalo'+note;
  const pending=queueConfirmation(user,mode,'SEND_ZALO_REPORT',delivery,
    action+'\n\n'+parts.join('\n\n'),'Kiểm tra '+(type==='NOTE'?'lời nhắn':reportTypes[type][0].toLowerCase())+' trước khi gửi.'+note,'INTERNAL_NLU_V2',raw);
  return {...pending,data:{parts,period,type,label}};
}
export function previewReport(db:DatabaseSync,mode:AppMode,user:AuthUser,type:ReportType,raw:string,local=false):VoiceResponse {
  return manualPreview(prepareReport(db,mode,user,type,raw,local),user,mode,raw);
}

async function deliverReport(db:DatabaseSync,mode:AppMode,user:AuthUser,delivery:Delivery,operationId:string,recheck:boolean):Promise<VoiceResponse>{
  const bot=getBot(dbManager.getDb('LIVE'));
  const {type,parts,recipient,period,employee}=delivery;
  if(!canSend(user,type==='NOTE'?'DAY':type) || !recipient || bot.recipient()?.key!==recipient)
    return {ok:false,intent:'SEND_ZALO_REPORT_FAILED',replyText:'Người nhận hoặc quyền gửi đã thay đổi. Vui lòng yêu cầu lại.'};
  if(recheck && type!=='NOTE' && salaryReport(type)){
    const current=officeReport(db,mode,type,period,employee).parts;
    const body=(p:string)=>p.replace(/\d\d:\d\d ICT/,'ICT');
    if(current.length!==parts.length || current.some((p,i)=>body(p)!==body(parts[i])))
      return {ok:false,intent:'PAYROLL_CHANGED',replyText:'Bảng lương đã thay đổi. Hãy xem lại bản mới trước khi gửi.'};
  }
  let delivered=0;
  try{
    for(const part of parts){
      if(bot.recipient()?.key!==recipient)throw new Error('Người nhận đã thay đổi.');
      if(!await bot.send(part,'report:'+mode+':'+type+':'+operationId+':'+(delivered+1)))throw new Error('Đã chặn tin trùng.');
      delivered++;
    }
  }catch(err){
    return {ok:false,intent:'SEND_ZALO_REPORT_FAILED',replyText:'Zalo xác nhận '+delivered+'/'+parts.length+' tin. '+(err instanceof Error?err.message:'Lỗi gửi tin.')+' Kiểm tra cuộc trò chuyện trước khi gửi lại.'};
  }
  return {ok:true,intent:'SEND_ZALO_REPORT',replyText:'Zalo đã xác nhận '+delivered+'/'+parts.length+' tin · '+(type==='NOTE'?'Lời nhắn':reportTypes[type][0])+'.'};
}

// Keep the explicit group action separate from reports and from LLM rewrites.
function payoutPeriod(raw:string){
  if(raw.includes('?'))return;
  return /^(?:hay )?(?:phat|chi|tra) luong (?:cho )?(?:toan bo|tat ca) nhan vien thang (nay|truoc)$/.exec(words(raw))?.[1];
}

export async function spokenCommand(db:DatabaseSync,mode:AppMode,user:AuthUser,text:string,requestId:string):Promise<VoiceResponse>{
  const raw=text.trim();
  if(payoutPeriod(raw))return processVoiceCommand(db,mode,user,raw);
  const note=noteText(raw);
  const report=note===undefined?reportRequest(raw):undefined;
  if(!report && note===undefined)return processVoiceCommand(db,mode,user,raw);
  if(!directSpeech(raw)){
    return {ok:false,intent:'VOICE_NOT_SENT',replyText:'Chưa gửi tin nào. Hãy nói rõ “Gửi tổng kết cuối ngày qua Zalo” hoặc chọn báo cáo để xem trước.'};
  }
  voiceSessions.delete(user.id+':'+mode);
  const office=dbManager.getDb('SIMULATION');
  const prepared=note!==undefined?prepareNote('SIMULATION',user,note):
    report?.type?prepareReport(office,'SIMULATION',user,report.type,raw,false,true):undefined;
  if(!prepared)return {ok:false,intent:'REPORT_CLARIFY',replyText:'Chưa rõ nội dung cần gửi.'};
  if(!('delivery' in prepared))return prepared;
  return deliverReport(office,'SIMULATION',user,prepared.delivery,'mic-'+user.id+'-'+requestId,false);
}

export async function processVoiceCommand(
  db: DatabaseSync,
  mode: AppMode,
  user: AuthUser,
  rawText: string,
): Promise<VoiceResponse> {
  const trimmed = rawText.trim();
  const engine = getVoiceEngineStatus();

  if (!trimmed) {
    return {
      ok: false,
      intent: 'EMPTY',
      engineMode: engine.engineMode,
      replyText: 'Vui lòng nói hoặc nhập câu lệnh điều hành tiếng Việt.',
    };
  }

  const period=payoutPeriod(trimmed);
  if(period){
    voiceSessions.delete(user.id+':'+mode);
    if(mode!=='SIMULATION'||!hasPermission(user.role,'payroll:approve'))
      return {ok:false,intent:'FORBIDDEN',replyText:'Chỉ người có quyền duyệt mới được dùng lệnh phát lương trong Simulation. LIVE cần chứng từ tại bảng lương.'};
    const current=getWorkingTimeState(db,mode).clock.monthKey;
    const month=period==='truoc'?moveMonth(current,-1):current;
    try{
      const preview=payoutPreview(db,month);
      const summary='Phát lương kỳ '+month+' cho '+preview.count+' nhân viên · '+preview.amount.toLocaleString('vi-VN')+' đ';
      return queueConfirmation(user,mode,'PAY_SIMULATION',{month,current,signature:preview.signature},summary,
        summary+'. Xác nhận để khóa kỳ này trong Simulation. Không chuyển khoản ngân hàng.',engine.engineMode,trimmed);
    }catch(e){return {ok:false,intent:'PAYROLL_BLOCKED',replyText:e instanceof Error?e.message:'Chưa thể phát lương.'};}
  }
  const note=noteText(trimmed);
  if(note!==undefined)return manualPreview(prepareNote(mode,user,note),user,mode,trimmed);
  const requested=reportRequest(trimmed);
  if(requested){
    voiceSessions.delete(user.id+':'+mode);
    if(!requested.type)return {ok:false,intent:'REPORT_CLARIFY',replyText:requested.error};
    return previewReport(db,mode,user,requested.type,trimmed);
  }
  const llmNormalized = await tryOptionalLlmNormalize(trimmed);
  const text = llmNormalized || trimmed;
  const ascii = stripVn(text).replace(/\b(?:gia lo|za lo|da lo|jalo)\b/g,'zalo')
    .replace(/\bca me ra\b/g,'camera');
  const viewCommand = /\b(?:camera|goc nhin|quan sat|den phong|sang phong)\b/.test(ascii) ||
    /\b(?:mo|xem|hien thi|dua toi den|den|chuyen sang) (?:phong|sanh|le tan|bai |mat tien|cong chinh|toan canh|showroom|khu |thanh pho|duong pho)/.test(ascii);
  const sessionKey = `${user.id}:${mode}`;
  const ctx = voiceSessions.get(sessionKey) ?? { updatedAt: Date.now() };
  if (Date.now() - ctx.updatedAt > 5 * 60_000) {
    ctx.pendingIntent = undefined;
    ctx.partialDept = undefined;
    ctx.partialCaseCode = undefined;
  }

  // A new, explicit command must not be consumed by an old clarification.
  if(viewCommand || /\b(?:zalo|huy|bo qua|trieu tap|hop khan|kiem tra|giao viec)\b/.test(ascii)){
    ctx.pendingIntent=undefined;ctx.partialCaseCode=undefined;ctx.partialDept=undefined;
  }
  if (/^(?:huy|bo qua|thoi|dung lai)[.!?]*$/.test(ascii)) return {ok:true,intent:'CANCEL',replyText:'Đã bỏ qua câu lệnh trước.'};
  if(ascii.includes('zalo') && /\b(?:ket noi|cau hinh|mo cai dat)\b/.test(ascii)){
    if(!hasPermission(user.role,'zalo:manage'))return {ok:false,intent:'FORBIDDEN',replyText:'Hãy đăng nhập bằng tài khoản quản trị viên hoặc giám đốc.'};
    return {ok:true,intent:'OPEN_ZALO',replyText:'Đang mở cài đặt Zalo Bot Manager.',clientAction:{type:'NAVIGATE',path:'/zalo'}};
  }
  if(!viewCommand && !ascii.includes('hop khan') && /(?:cho lau|dang cho|doi lau|khach cho|ho so tre|don tre|ho so qua han|don qua han)/.test(ascii)){
    if(!hasPermission(user.role,'cases:read'))return {ok:false,intent:'FORBIDDEN',replyText:'Bạn chưa có quyền tra cứu hồ sơ.'};
    const rows=workQueue(db,getWorkingTimeState(db,mode).clock.isoString);
    const overdue=/(?:tre|qua han)/.test(ascii);
    const queue=rows.filter(r=>overdue?r.late:r.waiting);
    const first=queue[0];
    voiceSessions.delete(sessionKey);
    return {ok:true,intent:'QUEUE_QUERY',replyText:first?
      'Có '+queue.length+' hồ sơ '+(overdue?'quá hạn':'đang chờ')+'. '+first.code+' ở bước '+first.label+' lâu nhất, '+first.minutes+' phút. Phụ trách: '+first.owner+'.':
      'Hiện chưa có hồ sơ '+(overdue?'quá hạn.':'đang chờ.'),data:queue};
  }
  if(!viewCommand && !ascii.includes('hop') && /(?:sap het|het hang|can nhap them|ton thap)/.test(ascii)){
    if(!hasPermission(user.role,'inventory:read'))return {ok:false,intent:'FORBIDDEN',replyText:'Bạn chưa có quyền xem kho.'};
    voiceSessions.delete(sessionKey);
    return {ok:true,intent:'LOW_STOCK',replyText:officeReport(db,mode,'STOCK').parts[0]};
  }
  // Multi-turn follow-up resolution
  if (ctx.pendingIntent === 'TRANSFER_CASE') {
    const codeMatch = text.match(/(PC-\d+|SCEN-\d+)/i);
    const depts = detectDepartments(ascii);
    const resolvedCode = codeMatch?.[1]?.toUpperCase() || ctx.partialCaseCode;
    const resolvedDept = depts[0] || ctx.partialDept;
    if (resolvedCode && resolvedDept) {
      ctx.pendingIntent = undefined;
      ctx.partialCaseCode = undefined;
      ctx.partialDept = undefined;
      ctx.lastCaseCode = resolvedCode;
      ctx.lastDepartment = resolvedDept.dept;
      ctx.updatedAt = Date.now();
      voiceSessions.set(sessionKey, ctx);
      return executeCaseTransfer(db, mode, user, resolvedCode, resolvedDept, engine.engineMode, trimmed);
    }
  }

  if (ctx.pendingIntent === 'CHECK_STOCK' && !ascii.includes('huy') && ascii.length <= 32) {
    ctx.pendingIntent = undefined;
    ctx.updatedAt = Date.now();
    voiceSessions.set(sessionKey, ctx);
    return executeStockLookup(db, user, ascii, engine.engineMode, trimmed);
  }

  // 1. Sensitive approvals: Quotation
  if (
    (ascii.includes('duyet') || ascii.includes('phe duyet')) &&
    ascii.includes('bao gia') &&
    !ascii.includes('kiem tra') &&
    !ascii.includes('xem')
  ) {
    if (!hasPermission(user.role, 'quotations:approve')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không được phép phê duyệt báo giá.`,
      };
    }
    const pendingQ = db
      .prepare("SELECT id, code, total_amount FROM quotations WHERE status = 'PENDING_APPROVAL' ORDER BY id DESC LIMIT 1")
      .get() as { id: number; code: string; total_amount: number } | undefined;
    if (!pendingQ) {
      return {
        ok: true,
        intent: 'NO_PENDING_QUOTE',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: 'Hiện không có báo giá nào đang chờ phê duyệt.',
      };
    }
    return queueConfirmation(
      user,
      mode,
      'APPROVE_QUOTATION',
      { quotationId: pendingQ.id, code: pendingQ.code },
      `Phê duyệt báo giá ${pendingQ.code} trị giá ${pendingQ.total_amount.toLocaleString('vi-VN')} đ`,
      `Thao tác quan trọng: Vui lòng xác nhận phê duyệt báo giá ${pendingQ.code} (${pendingQ.total_amount.toLocaleString('vi-VN')} đ).`,
      engine.engineMode,
      trimmed,
    );
  }

  // 2. Sensitive payroll actions: Prepare or Approve Payroll
  if (
    (ascii.includes('chuan bi') || ascii.includes('tinh') || ascii.includes('lap') || ascii.includes('tong hop')) &&
    (ascii.includes('bang luong') || ascii.includes('luong thang'))
  ) {
    if (!hasPermission(user.role, 'payroll:calculate')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không được phép tổng hợp và chuẩn bị bảng lương.`,
      };
    }
    const month = getWorkingTimeState(db, mode).clock.monthKey;
    return queueConfirmation(
      user,
      mode,
      'PREPARE_PAYROLL',
      { month },
      `Tổng hợp chấm công & tính bảng lương kỳ ${month}`,
      `Xác nhận nghiệp vụ lương: Hệ thống sẽ tổng hợp dữ liệu chấm công và tính bảng lương tháng ${month}. Vui lòng xác nhận.`,
      engine.engineMode,
      trimmed,
    );
  }

  if ((ascii.includes('duyet') || ascii.includes('phe duyet')) && (ascii.includes('luong') || ascii.includes('bang luong'))) {
    if (!hasPermission(user.role, 'payroll:approve')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không được phép duyệt bảng lương.`,
      };
    }
    const month = getWorkingTimeState(db, mode).clock.monthKey;
    return queueConfirmation(
      user,
      mode,
      'APPROVE_PAYROLL',
      { month },
      `Phê duyệt bảng lương tháng ${month}`,
      `Thao tác thay đổi tiền lương: Vui lòng xác nhận phê duyệt bảng lương tháng ${month}.`,
      engine.engineMode,
      trimmed,
    );
  }

  if (ascii.includes('huy don') || ascii.includes('xuat kho')) {
    return {
      ok: true,
      intent: 'SENSITIVE_MANUAL_REQUIRED',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      requiresConfirmation: true,
      actionSummary: trimmed,
      replyText: 'Các thao tác hủy đơn hoặc xuất kho cần xác nhận trực tiếp trên hồ sơ/phiếu kho để đảm bảo an toàn tồn kho.',
    };
  }

  // 3. Today's late / absent employees ("Cho tôi biết hôm nay ai đi làm muộn")
  if (
    ascii.includes('di lam muon') ||
    ascii.includes('di muon') ||
    ascii.includes('tre gio') ||
    ascii.includes('vang mat') ||
    ascii.includes('cham cong hom nay')
  ) {
    const wt = getWorkingTimeState(db, mode);
    const logs = listDailyAttendance(db, mode, wt.clock.dateKey);
    const lateList = logs.filter((l) => l.status === 'LATE' || l.lateMinutes > 0);
    const absentList = logs.filter((l) => l.status === 'ABSENT');
    if (lateList.length === 0 && absentList.length === 0) {
      return {
        ok: true,
        intent: 'CHECK_LATE_ATTENDANCE',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Ngày vận hành ${wt.clock.dateKey} (${wt.clock.hm} ICT): Chưa ghi nhận nhân sự nào đi làm muộn hoặc vắng mặt không phép (${logs.length} bản ghi chấm công).`,
        data: { dateKey: wt.clock.dateKey, lateList: [], absentList: [], totalLogs: logs.length },
      };
    }
    const lateSummary = lateList
      .map(
        (l) =>
          `${l.employeeName || l.employeeCode} (${l.departmentName || ''} - muộn ${l.lateMinutes} phút, vào lúc ${l.checkInTime || 'N/A'})`,
      )
      .join('; ');
    const absentSummary = absentList.map((a) => `${a.employeeName || a.employeeCode} (vắng mặt)`).join('; ');
    return {
      ok: true,
      intent: 'CHECK_LATE_ATTENDANCE',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Chấm công ngày ${wt.clock.dateKey}: ${
        lateList.length > 0 ? `Có ${lateList.length} nhân sự đi muộn: ${lateSummary}. ` : 'Không có ai đi muộn. '
      }${absentList.length > 0 ? `Vắng mặt: ${absentSummary}.` : ''}`.trim(),
      data: { dateKey: wt.clock.dateKey, lateList, absentList },
    };
  }

  // 4. Convene Emergency / Departmental Meeting ("Triệu tập họp khẩn cấp phòng kỹ thuật và kho")
  if (
    /\btrieu tap\b/.test(ascii) ||
    ascii.includes('hop khan cap') ||
    ascii.includes('tao cuoc hop') ||
    ascii.includes('mo cuoc hop') ||
    /\bhop khan\b|\bhop (?:voi )?phong\b/.test(ascii)
  ) {
    if (!hasPermission(user.role, 'cases:write') && user.role !== 'DIRECTOR' && user.role !== 'VICE_DIRECTOR' && user.role !== 'ADMIN') {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không được phép triệu tập cuộc họp điều hành.`,
      };
    }
    const depts = detectDepartments(ascii).filter((d) => d.dept !== 'ROOM_MEETING');
    const targetDepts: DepartmentId[] =
      depts.length > 0 ? depts.map((d) => d.dept) : ['ROOM_TECH', 'ROOM_WAREHOUSE', 'ROOM_SALES'];
    const isEmergency = ascii.includes('khan');
    const title = isEmergency
      ? `Họp khẩn cấp: ${depts.length > 0 ? depts.map((d) => d.label).join(' & ') : 'Điều hành liên phòng ban'}`
      : `Họp điều phối: ${depts.length > 0 ? depts.map((d) => d.label).join(' & ') : 'Ban giám đốc'}`;

    const block=meetingBlock(db,mode);
    if(block || !selectMeetingAttendees(db,[]).length){
      return {ok:false,intent:'CONVENE_MEETING',recognizedText:trimmed,engineMode:engine.engineMode,
        replyText:block??'Không có lãnh đạo trực để chủ trì cuộc họp.'};
    }
    const meeting = createEnterpriseMeeting(db, mode, {
      meetingType: isEmergency ? 'EMERGENCY' : 'STRATEGY',
      severity: isEmergency ? 'P1' : 'P2',
      title,
      agenda: `Triệu tập qua Voice Assistant bởi ${user.fullName}: "${trimmed}"`,
      departmentIds: targetDepts,
      actorCode: user.employeeCode,
      startImmediately: true,
    });

    ctx.lastDepartment = 'ROOM_MEETING';
    ctx.updatedAt = Date.now();
    voiceSessions.set(sessionKey, ctx);

    return {
      ok: true,
      intent: 'CONVENE_MEETING',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Đã triệu tập ${meeting.title} (${meeting.code}) tại Phòng họp với ${meeting.attendeeCodes.length} nhân sự chủ chốt.`,
      clientAction: { type: 'CAMERA_FOCUS', departmentId: 'ROOM_MEETING' },
      data: meeting,
    };
  }

  // 5. Vice Director handle VIP order ("Yêu cầu Phó giám đốc xử lý đơn hàng VIP")
  if (
    (ascii.includes('pho giam doc') || ascii.includes('ta quang son')) &&
    (ascii.includes('xu ly') || ascii.includes('phu trach') || ascii.includes('don hang') || ascii.includes('vip') || ascii.includes('ho so'))
  ) {
    if (!hasPermission(user.role, 'cases:write')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không được phép giao việc cho Phó giám đốc.`,
      };
    }
    const vipCase = db
      .prepare(`
        SELECT c.id, c.code, c.title, c.customer_budget, cu.full_name as customer_name
        FROM cases c
        LEFT JOIN customers cu ON cu.id = c.customer_id
        WHERE c.stage NOT IN ('HANDOVER_COMPLETED', 'CANCELLED')
        ORDER BY CASE WHEN cu.tier = 'VIP' OR c.priority = 'P0' THEN 0 ELSE 1 END ASC, c.customer_budget DESC
        LIMIT 1
      `)
      .get() as { id: number; code: string; title: string; customer_budget: number; customer_name: string | null } | undefined;

    if (!vipCase) {
      return {
        ok: true,
        intent: 'ASSIGN_VICE_DIRECTOR_VIP',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: 'Hiện tại không có đơn hàng hoặc hồ sơ VIP nào đang mở cần Phó giám đốc Tạ Quang Sơn trực tiếp xử lý.',
      };
    }

    const nowIso = getWorkingTimeState(db,mode).clock.isoString;
    db.prepare('UPDATE cases SET assigned_employee_code = ?, priority = ?, updated_at = ? WHERE id = ?').run(
      'NV-002',
      'P0',
      nowIso,
      vipCase.id,
    );
    db.prepare("UPDATE employees SET current_task = ?, status = 'BUSY' WHERE code = 'NV-002'").run(
      `[${vipCase.code}] Trực tiếp chỉ đạo đơn VIP (${vipCase.customer_name || 'Khách VIP'})`,
    );
    writeActivityLog(
      db,
      'VOICE',
      user.employeeCode,
      'ROOM_VICE_DIRECTOR',
      vipCase.code,
      `Phó giám đốc Tạ Quang Sơn tiếp nhận chỉ đạo trực tiếp hồ sơ VIP ${vipCase.code}`,
      'WARN',
    );
    sseHub.emit(mode, 'CASE_UPDATED', { caseCode: vipCase.code, assignedEmployeeCode: 'NV-002' });

    return {
      ok: true,
      intent: 'ASSIGN_VICE_DIRECTOR_VIP',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Đã chuyển quyền chỉ đạo hồ sơ VIP ${vipCase.code} (${vipCase.customer_name || 'Khách VIP'}, ngân sách ${vipCase.customer_budget.toLocaleString('vi-VN')} đ) cho Phó giám đốc Tạ Quang Sơn (NV-002).`,
      clientAction: { type: 'CAMERA_FOCUS', departmentId: 'ROOM_VICE_DIRECTOR' },
      data: vipCase,
    };
  }

  // 6. Time simulation controls ("Cho nhân viên nghỉ trưa", "Chuyển đến 8 giờ sáng hôm sau")
  if (
    ascii.includes('nghi trua') ||
    ascii.includes('an trua') ||
    ascii.includes('tan lam') ||
    ascii.includes('hop dau ngay') ||
    ((ascii.includes('chuyen den') || ascii.includes('tua den') || ascii.includes('chuyen thoi gian')) &&
      (ascii.includes('gio') || ascii.includes('hom sau') || ascii.includes('ngay mai')))
  ) {
    if (!hasPermission(user.role, 'simulation:control')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không có quyền điều chỉnh đồng hồ vận hành doanh nghiệp.`,
      };
    }

    if(mode==='LIVE')return {ok:false,intent:'TIME_CONTROL',recognizedText:trimmed,engineMode:engine.engineMode,
      replyText:'LIVE dùng giờ thực. Chuyển sang Simulation để chỉnh đồng hồ.'};
    let jumpTarget = '12:05';
    let label = 'khung giờ Nghỉ trưa (12:05 ICT)';

    if (ascii.includes('hom sau') || ascii.includes('ngay mai')) {
      const hrMatch = ascii.match(/(\d{1,2})\s*(?:gio|h)(?:\s*(\d{1,2}))?/);
      let hh = hrMatch ? Number(hrMatch[1]) : 8;
      const mm = hrMatch?.[2] ? Number(hrMatch[2]) : 0;
      if ((ascii.includes('chieu') || ascii.includes('toi')) && hh < 12) hh += 12;
      jumpTarget = `+1d ${String(Math.min(23, hh)).padStart(2, '0')}:${String(Math.min(59, mm)).padStart(2, '0')}`;
      label = `${jumpTarget.replace('+1d ', '')} ngày hôm sau`;
    } else if (ascii.includes('nghi trua') || ascii.includes('an trua')) {
      jumpTarget = '12:05';
      label = 'khung giờ Nghỉ trưa luân phiên (12:05 ICT)';
    } else if (ascii.includes('tan lam')) {
      jumpTarget = '17:35';
      label = 'khung giờ Tan làm (17:35 ICT)';
    } else if (ascii.includes('hop dau ngay')) {
      jumpTarget = '08:05';
      label = 'khung giờ Họp nhanh đầu ngày (08:05 ICT)';
    } else {
      const hrMatch = ascii.match(/(\d{1,2})\s*(?:gio|h)(?:\s*(\d{1,2}))?/);
      let hh = hrMatch ? Number(hrMatch[1]) : 8;
      const mm = hrMatch?.[2] ? Number(hrMatch[2]) : 0;
      if ((ascii.includes('chieu') || ascii.includes('toi')) && hh < 12) hh += 12;
      jumpTarget = `${String(Math.min(23, hh)).padStart(2, '0')}:${String(Math.min(59, mm)).padStart(2, '0')}`;
      label = `${jumpTarget} ICT`;
    }

    const updated = updateWorkingTimeConfig(db, mode, {
      clockMode: 'SIMULATED',
      isPaused: false,
      jumpToIsoOrHm: jumpTarget,
      actorCode: user.employeeCode,
    });

    return {
      ok: true,
      intent: 'TIME_CONTROL',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Đã chuyển đồng hồ vận hành sang ${label} (${updated.clock.dateKey} ${updated.clock.hm} - ${updated.clock.activeSlot.label}). Toàn bộ ánh sáng thành phố, mật độ giao thông và trạng thái 30 nhân viên đã đồng bộ.`,
      data: updated,
    };
  }

  // 7. Follow customer / employee ("Theo dõi khách hàng vừa đến công ty")
  if (ascii.includes('theo doi') && (ascii.includes('khach') || ascii.includes('nhan vien') || ascii.includes('xe'))) {
    const preset = ascii.includes('khach')
      ? 'FOLLOW_CUSTOMER'
      : ascii.includes('xe')
        ? 'FOLLOW_VEHICLE'
        : 'FOLLOW_EMPLOYEE';
    const label =
      preset === 'FOLLOW_CUSTOMER'
        ? 'khách hàng đang đến trụ sở TechPC'
        : preset === 'FOLLOW_VEHICLE'
          ? 'phương tiện giao thông'
          : 'nhân viên đang hoạt động';
    sseHub.emit(mode, 'CAMERA_PRESET', { preset });
    return {
      ok: true,
      intent: 'CAMERA_FOLLOW',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Đã chuyển Camera 3D sang chế độ theo dõi trực tiếp ${label}.`,
      clientAction: { type: 'CAMERA_PRESET', preset },
    };
  }

  // 8. Camera switch to Parking / City / Facade / Room (exclude case-transfer commands)
  if (
    !ascii.includes('chuyen ho so') &&
    !/\bchuyen ca\b/.test(ascii) &&
    !ascii.includes('dieu chuyen ho so') &&
    viewCommand
  ) {
    const presetTarget = detectCameraPreset(ascii);
    if (presetTarget) {
      sseHub.emit(mode, 'CAMERA_PRESET', { preset: presetTarget.preset });
      return {
        ok: true,
        intent: 'CAMERA_PRESET',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Đã chuyển camera 3D sang ${presetTarget.label}.`,
        clientAction: { type: 'CAMERA_PRESET', preset: presetTarget.preset },
      };
    }

    const depts = detectDepartments(ascii);
    if (depts.length === 0) {
      return {
        ok: false,
        intent: 'CAMERA_UNKNOWN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: 'Vui lòng nêu rõ khu vực muốn xem (ví dụ: Phòng giám đốc, Showroom, Bãi đỗ xe, Mặt tiền, Toàn cảnh thành phố).',
      };
    }
    const target = depts[0];
    ctx.lastDepartment = target.dept;
    ctx.updatedAt = Date.now();
    voiceSessions.set(sessionKey, ctx);
    sseHub.emit(mode, 'CAMERA_FOCUS', { departmentId: target.dept });
    return {
      ok: true,
      intent: 'CAMERA_FOCUS',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Đã chuyển camera 3D đến ${target.label}.`,
      clientAction: { type: 'CAMERA_FOCUS', departmentId: target.dept },
    };
  }

  // 9. Report all incidents today ("Báo cáo toàn bộ sự cố hôm nay")
  if (!ascii.includes('zalo') && (ascii.includes('su co') || ascii.includes('canh bao') || ascii.includes('loi he thong') || ascii.includes('qua han'))) {
    scanAndTriggerEnterpriseEvents(db, mode, false);
    const events = listEnterpriseEvents(db).filter((e) => e.status !== 'RESOLVED');
    const overdueCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM cases WHERE is_overdue = 1 AND stage NOT IN ('HANDOVER_COMPLETED','CANCELLED')")
        .get() as { c: number }
    ).c;
    const outStockCount = (db.prepare('SELECT COUNT(*) as c FROM components WHERE stock_qty - reserved_qty <= 0').get() as { c: number }).c;

    if (events.length === 0 && overdueCount === 0 && outStockCount === 0) {
      return {
        ok: true,
        intent: 'INCIDENT_REPORT',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: 'Hệ thống vận hành ổn định (HEALTHY): Không có sự cố khẩn cấp, không có hồ sơ quá hạn và không có linh kiện đứt hàng.',
        data: { events: [], overdueCount: 0, outStockCount: 0 },
      };
    }
    const topTitles = events
      .slice(0, 3)
      .map((e) => `[${e.severity}] ${e.title}`)
      .join('; ');
    return {
      ok: true,
      intent: 'INCIDENT_REPORT',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Báo cáo sự cố hôm nay: Ghi nhận ${events.length} sự kiện vận hành, ${overdueCount} hồ sơ quá hạn và ${outStockCount} mã linh kiện hết hàng. ${topTitles ? `Chi tiết: ${topTitles}.` : ''}`,
      data: { events, overdueCount, outStockCount },
    };
  }

  // 11. Stock lookup
  if (
    ascii.includes('ton kho') ||
    ascii.includes('kiem tra kho') ||
    ascii.includes('con bao nhieu') ||
    (ascii.includes('kiem tra') && /(rtx|gtx|rx|core|ryzen|i5|i7|i9|ram|ssd|psu|z790|b760|b650)/i.test(ascii))
  ) {
    return executeStockLookup(db, user, ascii, engine.engineMode, trimmed, sessionKey, ctx);
  }

  // 12. Transfer Case
  if (ascii.includes('chuyen ho so') || /\bchuyen ca\b/.test(ascii) || ascii.includes('dieu chuyen ho so')) {
    if (!hasPermission(user.role, 'cases:advance')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không có quyền điều chuyển hồ sơ.`,
      };
    }
    const codeMatch = text.match(/(PC-\d+|SCEN-\d+)/i);
    const depts = detectDepartments(ascii);
    const caseCode = codeMatch?.[1]?.toUpperCase();
    const target = depts[0];

    if (!caseCode || !target) {
      ctx.pendingIntent = 'TRANSFER_CASE';
      ctx.partialCaseCode = caseCode;
      ctx.partialDept = target;
      ctx.updatedAt = Date.now();
      voiceSessions.set(sessionKey, ctx);
      const missingMsg =
        !caseCode && target
          ? `Bạn muốn chuyển mã hồ sơ nào sang ${target.label}? (Ví dụ: PC-002)`
          : caseCode && !target
            ? `Bạn muốn chuyển hồ sơ ${caseCode} sang phòng ban nào?`
            : 'Vui lòng cho biết mã hồ sơ (VD: PC-002) và tên phòng ban tiếp nhận.';
      return {
        ok: true,
        intent: 'CLARIFY_TRANSFER_CASE',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        awaitingFollowUp: true,
        replyText: missingMsg,
      };
    }

    ctx.lastCaseCode = caseCode;
    ctx.lastDepartment = target.dept;
    ctx.updatedAt = Date.now();
    voiceSessions.set(sessionKey, ctx);
    return executeCaseTransfer(db, mode, user, caseCode, target, engine.engineMode, trimmed);
  }

  // 13. Assign Task / Idle Sales Consultant
  if (
    ascii.includes('giao') &&
    (ascii.includes('tu van') || ascii.includes('nhiem vu') || ascii.includes('khach') || ascii.includes('ngan sach'))
  ) {
    if (!hasPermission(user.role, 'cases:write')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không có quyền giao nhiệm vụ mới.`,
      };
    }
    const depts = detectDepartments(ascii);
    const target = depts[0] ?? { dept: 'ROOM_SALES' as DepartmentId, label: 'Phòng kinh doanh' };
    const budget = extractBudgetVnd(ascii) ?? 30_000_000;
    const cust = db.prepare('SELECT id, full_name FROM customers ORDER BY id DESC LIMIT 1').get() as
      | { id: number; full_name: string }
      | undefined;

    const emp = db
      .prepare(`
        SELECT e.code, e.full_name,
               (SELECT COUNT(*) FROM cases c WHERE c.assigned_employee_code = e.code AND c.stage NOT IN ('HANDOVER_COMPLETED','CANCELLED')) as active_load
        FROM employees e
        WHERE e.department_id = ? AND e.status != 'ON_LEAVE'
        ORDER BY active_load ASC, e.kpi_score DESC
        LIMIT 1
      `)
      .get(target.dept) as { code: string; full_name: string; active_load: number } | undefined;

    if (!cust) {
      return {
        ok: false,
        intent: 'ASSIGN_TASK',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: 'Chưa có khách hàng trong cơ sở dữ liệu hiện tại để tạo hồ sơ tư vấn.',
      };
    }

    const count = (db.prepare('SELECT COUNT(*) as c FROM cases').get() as { c: number }).c;
    const newCode = `PC-${String(count + 1).padStart(3, '0')}`;
    const nowIso = getWorkingTimeState(db,mode).clock.isoString;

    db.prepare(`
      INSERT INTO cases (
        code, title, customer_id, customer_budget, segment, requirement, stage,
        department_id, assigned_employee_code, priority, deadline, config_items_json,
        compatibility_status, compatibility_summary, qa_passed, is_overdue, handover_history_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'GAMING', ?, 'SALES_CONSULTING', ?, ?, 'P1', ?, '[]', 'NEEDS_TECH_REVIEW', 'Chờ chọn linh kiện chi tiết', 0, 0, ?, ?, ?)
    `).run(
      newCode,
      `Tư vấn cấu hình ngân sách ${(budget / 1_000_000).toFixed(0)} triệu`,
      cust.id,
      budget,
      trimmed,
      target.dept,
      emp?.code ?? user.employeeCode,
      new Date(Date.parse(nowIso) + 24 * 3600000).toISOString(),
      JSON.stringify([
        {
          timestamp: nowIso,
          fromStage: 'INIT',
          toStage: 'SALES_CONSULTING',
          departmentId: target.dept,
          actorCode: user.employeeCode,
          note: `Tạo từ Voice Assistant: ${trimmed}`,
        },
      ]),
      nowIso,
      nowIso,
    );

    if (emp) {
      db.prepare("UPDATE employees SET current_task = ?, status = 'BUSY' WHERE code = ?").run(
        `[${newCode}] Tư vấn PC ngân sách ${(budget / 1_000_000).toFixed(0)}tr`,
        emp.code,
      );
    }
    writeActivityLog(
      db,
      'VOICE',
      user.employeeCode,
      target.dept,
      newCode,
      `Voice phân công ${emp?.full_name ?? target.label} (tải hiện tại ${emp?.active_load ?? 0} ca) tư vấn ${newCode}`,
      'INFO',
    );
    sseHub.emit(mode, 'CASE_UPDATED', { caseCode: newCode, departmentId: target.dept });

    return {
      ok: true,
      intent: 'ASSIGN_TASK',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Đã tự động chọn nhân sự rảnh ${emp?.full_name ?? target.label} (${emp?.code ?? ''}) phụ trách hồ sơ ${newCode} với ngân sách ${budget.toLocaleString('vi-VN')} đ.`,
      clientAction: { type: 'CAMERA_FOCUS', departmentId: target.dept },
      data: { caseCode: newCode, assignee: emp, budget },
    };
  }

  // 14. Idle employees
  if (ascii.includes('nhan vien') && (ascii.includes('ranh') || ascii.includes('trong') || ascii.includes('san sang'))) {
    const rows = db
      .prepare(`
        SELECT e.code, e.full_name, e.role_title, d.short_label
        FROM employees e
        LEFT JOIN departments d ON d.id = e.department_id
        WHERE e.status != 'ON_LEAVE'
          AND e.code NOT IN (SELECT assigned_employee_code FROM cases WHERE stage NOT IN ('HANDOVER_COMPLETED','CANCELLED'))
        LIMIT 8
      `)
      .all() as Array<{ code: string; full_name: string; role_title: string; short_label: string }>;

    const summary = rows.map((r) => `${r.full_name} (${r.short_label})`).join(', ');
    return {
      ok: true,
      intent: 'IDLE_EMPLOYEES',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText:
        rows.length > 0
          ? `Hiện có ${rows.length} nhân sự sẵn sàng nhận nhiệm vụ mới: ${summary}.`
          : 'Tất cả nhân sự hiện đang có hồ sơ phụ trách.',
      data: rows,
    };
  }

  // 15. Pending quotations
  if (ascii.includes('bao gia') && (ascii.includes('cho duyet') || ascii.includes('kiem tra') || ascii.includes('xem'))) {
    const rows = db
      .prepare("SELECT code, total_amount, created_by FROM quotations WHERE status = 'PENDING_APPROVAL'")
      .all() as Array<{ code: string; total_amount: number; created_by: string }>;
    if (rows.length === 0) {
      return {
        ok: true,
        intent: 'PENDING_QUOTES',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: 'Hiện không có báo giá nào chờ phê duyệt.',
      };
    }
    const list = rows.map((r) => `${r.code} (${r.total_amount.toLocaleString('vi-VN')} đ)`).join(', ');
    return {
      ok: true,
      intent: 'PENDING_QUOTES',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText: `Có ${rows.length} báo giá đang chờ duyệt: ${list}.`,
      data: rows,
    };
  }

  // 16. Total payroll
  if (ascii.includes('tong luong') || ascii.includes('quy luong') || ascii.includes('tong quy luong')) {
    if (!hasPermission(user.role, 'payroll:read_all')) {
      return {
        ok: false,
        intent: 'FORBIDDEN',
        recognizedText: trimmed,
        engineMode: engine.engineMode,
        replyText: `Quyền ${user.role} không được phép xem tổng quỹ lương công ty. Bạn chỉ xem được phiếu lương cá nhân.`,
      };
    }
    const month = getWorkingTimeState(db, mode).clock.monthKey;
    const agg = db
      .prepare('SELECT COUNT(*) as c, COALESCE(SUM(net_salary), 0) as total, MAX(status) as status FROM payroll_records WHERE month = ?')
      .get(month) as { c: number; total: number; status: string | null };
    return {
      ok: true,
      intent: 'PAYROLL_TOTAL',
      recognizedText: trimmed,
      engineMode: engine.engineMode,
      replyText:
        agg.c > 0
          ? `Tổng quỹ lương thực nhận kỳ ${month} (${agg.c} nhân sự, trạng thái ${agg.status}): ${agg.total.toLocaleString('vi-VN')} đ.`
          : `Chưa có bảng lương kỳ ${month} được tính. Bạn có thể nói "Chuẩn bị bảng lương tháng này".`,
      data: agg,
    };
  }

  // 17. Revenue / Business status
  if (ascii.includes('doanh thu') || ascii.includes('loi nhuan')) {
    const ord=db.prepare("SELECT COUNT(*) as cnt, COALESCE(SUM(paid_amount),0) as paid FROM orders WHERE fulfillment_status!='CANCELLED'").get() as {cnt:number;paid:number};
    const ledger=salesLedger(db,getWorkingTimeState(db,mode).clock.dateKey);
    const today=ascii.includes('hom nay');
    const revenue=today?ledger.today.revenue:ord.paid;
    const profit=today?ledger.today.profit:ledger.profit;
    const orders=today?ledger.today.orders_count:ord.cnt;
    return {ok:true,intent:'REVENUE_QUERY',recognizedText:trimmed,engineMode:engine.engineMode,
      replyText:(today?'Hôm nay':'Lũy kế')+' đã thu '+revenue.toLocaleString('vi-VN')+' đ. Lãi gộp ước tính '+profit.toLocaleString('vi-VN')+' đ.',
      data:{revenue,orders,profit}};
  }

  return {
    ok: true,
    intent: 'FALLBACK_HELP',
    recognizedText: trimmed,
    engineMode: engine.engineMode,
    replyText:
      'Tôi chưa chắc chắn yêu cầu của bạn. Bạn có thể nói: "Hôm nay ai đi làm muộn", "Triệu tập họp khẩn cấp phòng kỹ thuật và kho", "Kiểm tra còn bao nhiêu RTX 5070", "Chuyển đến 8 giờ sáng hôm sau", hoặc "Chuyển camera sang bãi đỗ xe".',
  };
}

function executeStockLookup(
  db: DatabaseSync,
  user: AuthUser,
  ascii: string,
  engineMode: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER',
  recognizedText: string,
  sessionKey?: string,
  ctx?: VoiceConversationContext,
): VoiceResponse {
  if (!hasPermission(user.role, 'inventory:read')) {
    return {
      ok: false,
      intent: 'FORBIDDEN',
      recognizedText,
      engineMode,
      replyText: 'Bạn không có quyền tra cứu tồn kho.',
    };
  }
  const cleaned = ascii
    .replace(
      /\b(kiem tra ton kho|kiem tra kho|kiem tra xem|kiem tra|ton kho|con bao nhieu|bao nhieu|chiec|cai|card|linh kien|trong kho|khong|xem)\b/g,
      ' ',
    )
    .replace(/[.,!?;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned && sessionKey && ctx) {
    ctx.pendingIntent = 'CHECK_STOCK';
    ctx.updatedAt = Date.now();
    voiceSessions.set(sessionKey, ctx);
    return {
      ok: true,
      intent: 'CLARIFY_STOCK',
      recognizedText,
      engineMode,
      awaitingFollowUp: true,
      replyText: 'Bạn muốn kiểm tra tồn kho của mã linh kiện nào? (Ví dụ: RTX 5070, RTX 5060 Ti, Core i7-14700K)',
    };
  }

  const compactToken = cleaned.replace(/\s+/g, '');
  const rows = db
    .prepare(`
      SELECT sku, name, model, stock_qty, reserved_qty, sell_price
      FROM components
      WHERE LOWER(name) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(model) LIKE ?
         OR REPLACE(LOWER(name), ' ', '') LIKE ? OR REPLACE(LOWER(sku), '-', '') LIKE ?
      LIMIT 5
    `)
    .all(`%${cleaned}%`, `%${cleaned}%`, `%${cleaned}%`, `%${compactToken}%`, `%${compactToken}%`) as Array<{
    sku: string;
    name: string;
    model: string;
    stock_qty: number;
    reserved_qty: number;
    sell_price: number;
  }>;

  if (rows.length === 0) {
    return {
      ok: true,
      intent: 'CHECK_STOCK',
      recognizedText,
      engineMode,
      replyText: `Không tìm thấy mã linh kiện nào khớp với "${cleaned}".`,
    };
  }
  const lines = rows.map(
    (r) => `${r.name} (${r.sku}): tồn thực ${r.stock_qty} chiếc, khả dụng ${Math.max(0, r.stock_qty - r.reserved_qty)} chiếc`,
  );
  return {
    ok: true,
    intent: 'CHECK_STOCK',
    recognizedText,
    engineMode,
    replyText: `Kết quả tồn kho: ${lines.join(' | ')}.`,
    data: rows,
  };
}

function executeCaseTransfer(
  db: DatabaseSync,
  mode: AppMode,
  user: AuthUser,
  caseCode: string,
  target: { dept: DepartmentId; label: string },
  engineMode: 'INTERNAL_NLU_V2' | 'LLM_ADAPTER',
  recognizedText: string,
): VoiceResponse {
  const cRow = db.prepare('SELECT id FROM cases WHERE code = ?').get(caseCode) as { id: number } | undefined;
  if (!cRow) {
    return {
      ok: false,
      intent: 'TRANSFER_CASE',
      recognizedText,
      engineMode,
      replyText: `Không tìm thấy hồ sơ ${caseCode} trong chế độ ${mode}.`,
    };
  }
  try {
    advanceCase(db, mode, {
      caseId: cRow.id,
      actorCode: user.employeeCode,
      targetDepartment: target.dept,
      note: `Điều chuyển bằng Voice Assistant sang ${target.label}`,
    });
    return {
      ok: true,
      intent: 'TRANSFER_CASE',
      recognizedText,
      engineMode,
      replyText: `Đã chuyển hồ sơ ${caseCode} sang ${target.label} và đồng bộ lên Văn phòng 3D.`,
      clientAction: { type: 'CAMERA_FOCUS', departmentId: target.dept },
    };
  } catch (err) {
    return {
      ok: false,
      intent: 'TRANSFER_CASE_BLOCKED',
      recognizedText,
      engineMode,
      replyText: err instanceof Error ? err.message : 'Không thể chuyển bước hồ sơ.',
    };
  }
}

export async function confirmVoiceAction(
  db: DatabaseSync,
  mode: AppMode,
  user: AuthUser,
  confirmationId: string,
): Promise<VoiceResponse> {
  const pending = pendingConfirmations.get(confirmationId);
  if (!pending || pending.expiresAt < Date.now()) {
    return { ok: false, intent: 'CONFIRM_EXPIRED', replyText: 'Yêu cầu xác nhận đã hết hạn hoặc không tồn tại.' };
  }
  if (pending.userId !== user.id || pending.mode !== mode) {
    return { ok: false, intent: 'FORBIDDEN', replyText: 'Không đúng người dùng hoặc môi trường xác nhận.' };
  }
  pendingConfirmations.delete(confirmationId);

  try {
    if(pending.intent==='PAY_SIMULATION'){
      if(mode!=='SIMULATION'||!hasPermission(user.role,'payroll:approve'))
        return {ok:false,intent:'FORBIDDEN',replyText:'Không được phép phát lương.'};
      const month=String(pending.params.month);
      withTransaction(db,()=>{
        if(getWorkingTimeState(db,mode).clock.monthKey!==pending.params.current||
           payoutPreview(db,month).signature!==pending.params.signature)
          throw Error('Kỳ hoặc số liệu đã thay đổi. Vui lòng kiểm tra và ra lệnh lại.');
        markPayrollPaid(db,mode,month,user.employeeCode);
      });
      return {ok:true,intent:'PAY_SIMULATION',replyText:'Đã ghi nhận phát lương kỳ '+month+' trong Simulation. Kỳ này đã khóa.'};
    }
    if (pending.intent === 'APPROVE_QUOTATION') {
      const qId = Number(pending.params.quotationId);
      approveQuotation(db, mode, qId, user.employeeCode);
      return { ok: true, intent: 'APPROVE_QUOTATION', replyText: `Đã phê duyệt báo giá ${String(pending.params.code)}.` };
    }

    if (pending.intent === 'PREPARE_PAYROLL') {
      const month = String(pending.params.month);
      const attCount=listAttendance(db,month,mode).length;
      if (attCount === 0 || payrollRefresh(db,month).needsAttendance) {
        const logCount = (
          db
            .prepare('SELECT COUNT(*) as c FROM daily_attendance_logs WHERE substr(work_date, 1, 7) = ?')
            .get(month) as { c: number }
        ).c;
        if (logCount > 0) {
          synthesizeMonthlyAttendanceFromLogs(db, mode, month, user.employeeCode);
        }
      }
      const records = calculateMonthlyPayroll(db, mode, month, user.employeeCode);
      const totalNet = records.reduce((s, r) => s + r.netSalary, 0);
      return {
        ok: true,
        intent: 'PREPARE_PAYROLL',
        replyText: `Đã chuẩn bị bảng lương kỳ ${month} cho ${records.length} nhân sự (tổng thực nhận ${totalNet.toLocaleString('vi-VN')} đ) và chuyển chờ Giám đốc phê duyệt.`,
        data: { count: records.length, totalNet },
      };
    }

    if (pending.intent === 'APPROVE_PAYROLL') {
      const month = String(pending.params.month);
      approveMonthlyPayroll(db, mode, month, user.employeeCode);
      return { ok: true, intent: 'APPROVE_PAYROLL', replyText: `Đã phê duyệt bảng lương tháng ${month}.` };
    }

    if (pending.intent === 'SEND_ZALO_REPORT') {
      return await deliverReport(db,mode,user,pending.params as Delivery,confirmationId,true);
    }
  } catch (err) {
    return {
      ok: false,
      intent: `${pending.intent}_ERROR`,
      replyText: err instanceof Error ? err.message : 'Thao tác thất bại khi thực thi API.',
    };
  }

  return { ok: false, intent: 'UNKNOWN', replyText: 'Không thể thực thi thao tác.' };
}
