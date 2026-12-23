import { Router } from 'express';
import { attachModeDb, requireAuth, requirePermission, type AuthenticatedRequest } from '../middleware/auth.js';
import { writeAuditLog } from '../middleware/audit.js';
import {reportTypes,type ReportType} from '../../shared/zaloReports.js';
import { spokenCommand,cancelConfirmation,previewReport,confirmVoiceAction, getVoiceEngineStatus, processVoiceCommand } from '../services/voiceService.js';

const router = Router();
router.use(attachModeDb);
router.use(requireAuth);

router.use('/voice',(_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});
router.post('/voice/report',requirePermission('voice:execute'),(req,res)=>{
  const {db,appMode,user}=req as AuthenticatedRequest;
  const type=req.body?.type as ReportType;
  const month=req.body?.month;
  if(typeof type!=='string'|| !Object.hasOwn(reportTypes,type) || (month && typeof month!=='string') || (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month)))){
    res.status(400).json({error:'Loại báo cáo hoặc kỳ lương không hợp lệ.'});return;
  }
  const raw=reportTypes[type][1]+(month?' tháng '+month.slice(5)+' năm '+month.slice(0,4):'');
  const result=previewReport(db,appMode,user!,type,raw,true);
  res.status(result.intent==='FORBIDDEN'?403:200).json(result);
});
router.post('/voice/cancel',(req,res)=>{
  const {appMode,user}=req as AuthenticatedRequest;
  cancelConfirmation(user!,appMode,String(req.body?.confirmationId??''));
  res.json({ok:true});
});

router.get('/voice/status', (_req, res) => {
  res.json({ ok: true, ...getVoiceEngineStatus() });
});

router.post('/voice/command', requirePermission('voice:execute'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  const text = String((req.body ?? {}).text || '');
  if (!text.trim() || text.length>600 || /[A-Za-z0-9_-]{25,}:[A-Za-z0-9_-]{12,}|\b(?:bot[_ ]?token|access[_ ]?token)\b/i.test(text)){
    res.status(400).json({error:'Nhập một câu lệnh ngắn. Chỉ dán khóa vào phần Kết nối Zalo.'});return;
  }
  const mic=req.body?.source==='MIC';
  const requestId=req.body?.requestId;
  if(mic){
    if(!req.get('authorization')?.startsWith('Bearer ') || !req.is('application/json')){
      res.status(403).json({error:'Hãy đăng nhập để dùng mic.'});return;
    }
    if(typeof requestId!=='string'|| !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestId)){
      res.status(400).json({error:'Thiếu mã lệnh mic hợp lệ.'});return;
    }
  }
  const result = mic?await spokenCommand(authed.db,authed.appMode,authed.user!,text,requestId.toLowerCase()):
    await processVoiceCommand(authed.db, authed.appMode, authed.user!, text);
  writeAuditLog(authed.db, req, 'VOICE_COMMAND', 'VOICE', result.intent, `Voice: ${result.intent} -> ${result.ok ? 'OK' : 'FAILED'}`);
  res.status(result.intent === 'FORBIDDEN' ? 403 : 200).json(result);
});

router.post('/voice/confirm', requirePermission('voice:execute'), async (req, res) => {
  const authed = req as AuthenticatedRequest;
  const confirmationId = String((req.body ?? {}).confirmationId || '');
  const result = await confirmVoiceAction(authed.db, authed.appMode, authed.user!, confirmationId);
  writeAuditLog(authed.db, req, 'VOICE_CONFIRM', 'VOICE', confirmationId, result.replyText);
  res.status(result.ok ? 200 : 400).json(result);
});

export default router;
