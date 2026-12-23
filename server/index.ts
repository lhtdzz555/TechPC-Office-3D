import {runPayrollClock,sendNextPayout} from './services/payrollCycle.js';
import {refreshDeadlines} from './services/workingTimeService.js';
import 'dotenv/config';
import {getBot} from './services/zaloBot.js';
import {expireMeeting} from './services/meetingEventService.js';
import { createApp } from './app.js';
import { dbManager } from './db/connection.js';
import { dispatchScheduledBrief, processZaloRetryQueue } from './services/zaloService.js';
import { isUsingDefaultJwtSecret } from './middleware/auth.js';

const PORT = Number(process.env.PORT || 3001);

if (process.env.NODE_ENV === 'production' && isUsingDefaultJwtSecret()) {
  console.error('[SECURITY BLOCK] Không được phép khởi chạy Production LIVE với JWT_SECRET mặc định!');
  process.exit(1);
}

// Pre-initialize both SIMULATION and LIVE SQLite databases on startup
dbManager.getDb('SIMULATION');
dbManager.getDb('LIVE');

const app = createApp();
const localBot=getBot(dbManager.getDb('LIVE'));
let primary=false;
async function previousServer(){
  if(PORT===5371)return false;
  try{
    const r=await fetch('http://127.0.0.1:5371/api/health',{redirect:'error',signal:AbortSignal.timeout(2500)});
    const h=await r.json() as {service?:string;version?:string};
    return h.service==='TechPC Autonomous Enterprise API' && (h.version==='3.5.0'||h.version==='3.6.0'||h.version==='3.7.0'||h.version==='3.8.0'||h.version==='3.9.0'||h.version==='3.9.1'||h.version==='4.0.0');
  }catch{return false;}
}
async function startServices(){
  if(await previousServer()){
    console.log('Previous TechPC owns the schedule and bot polling on 5371. Manual reports only until it exits.');
    let misses=0;
    while(misses<3){
      if(!misses)await localBot.restore(true);
      await new Promise(resolve=>setTimeout(resolve,10000));
      misses=await previousServer()?0:misses+1;
    }
  }
  await localBot.restore();
  primary=true;
}
setInterval(()=>{
  if(primary)void sendNextPayout(dbManager.getDb('SIMULATION'),localBot)
    .catch(()=>console.warn('Chưa xác minh được trạng thái thông báo lương.'));
},5000).unref();
setInterval(()=>{
  for(const mode of ['SIMULATION','LIVE'] as const){
    try{const db=dbManager.getDb(mode);refreshDeadlines(db,mode);expireMeeting(db,mode);runPayrollClock(db,mode);}
    catch(error){console.error('Không thể cập nhật lịch họp',error);}
  }
},1000).unref();

// Asia/Ho_Chi_Minh automated report scheduler (08:00, 08:30 Late report, 12:00, 17:30 EOD, Weekly Sun 18:00, Monthly)
function getIctParts() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return {
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
    weekday: get('weekday'),
    day: Number(get('day')),
  };
}

setInterval(() => {
  if(!primary)return;
  const { dateKey, hour, minute, weekday, day } = getIctParts();
  const simDb = dbManager.getDb('SIMULATION');
  const liveDb = dbManager.getDb('LIVE');

  const trigger = (code: string) => {
    const key = `${code}:${dateKey}`;
    void dispatchScheduledBrief(simDb, 'SIMULATION', code, key, { respectAutoToggle: true });
    void dispatchScheduledBrief(liveDb, 'LIVE', code, key, { respectAutoToggle: true });
  };

  if (hour === 8 && minute === 0) trigger('MORNING_0800');
  if (hour === 8 && minute === 30) trigger('LATE_0830');
  if (hour === 12 && minute === 0) trigger('MIDDAY_1200');
  if (hour === 17 && minute === 30) {
    trigger('DAILY_1730');
    void localBot.daily(dateKey).catch(()=>console.warn('Bot chưa xác nhận báo cáo 17:30.'));
  }
  if (hour === 17 && minute === 0) trigger('DAILY_1700');
  if (weekday === 'Sun' && hour === 18 && minute === 0) trigger('WEEKLY_SUN');
  if (day >= 28 && hour === 18 && minute === 30) trigger('MONTHLY_END');

  // Process pending retry queue for LIVE Zalo OA messages
  void processZaloRetryQueue(liveDb);
}, 60_000);

app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  void startServices();
  console.log(`[TechPC Autonomous Enterprise API] Server listening at http://localhost:${PORT}`);
});
