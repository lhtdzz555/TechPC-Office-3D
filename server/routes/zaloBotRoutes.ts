import {Router} from 'express';
import {requireAuth,requirePermission} from '../middleware/auth.js';
import {dbManager} from '../db/connection.js';
import {BotError,getBot} from '../services/zaloBot.js';

const router=Router();
router.use(requireAuth,requirePermission('zalo:manage'));
router.use((req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  const origin=req.get('origin');
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??'') ||
     !['localhost','127.0.0.1','[::1]'].includes(req.hostname) ||
     (origin && origin!=='http://'+req.get('host') && origin!=='https://'+req.get('host'))){
    res.status(403).json({error:'Vui lòng cấu hình trên máy chạy TechPC qua địa chỉ 127.0.0.1.'});return;
  }
  next();
});
router.get('/',(_req,res)=>{res.json({...getBot(dbManager.getDb('LIVE')).status(),localOnly:!!_req.app.locals.localOnly});});
router.get('/history',(_req,res)=>{res.json({events:getBot(dbManager.getDb('LIVE')).history()});});
router.post('/:action',async(req,res)=>{
  const bot=getBot(dbManager.getDb('LIVE'));
  if(bot.isFollowing()){
    res.status(409).json({error:'Phiên trước đang quản lý kết nối ở cổng 5371. Hãy thay đổi cấu hình tại đó.'});return;
  }
  try{
    switch(req.params.action){
      case 'connect':
        await bot.connect(String(req.body?.token??'').trim(),req.body?.remember===true);break;
      case 'verify':await bot.verify();break;
      case 'options':bot.options(req.body?.reply===true,req.body?.daily===true);break;
      case 'disconnect':bot.disconnect();break;
      default:res.status(404).json({error:'Không có thao tác này.'});return;
    }
    res.json(bot.status());
  }catch(e){
    res.status(400).json({error:e instanceof BotError?e.message:'Kết nối chưa hoàn tất.'});
  }
});
export default router;
