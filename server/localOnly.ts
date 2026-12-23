import {suppressPayoutDelivery} from './services/hrPayrollService.js';
import {runPayrollClock} from './services/payrollCycle.js';
// Offline development and verification. No bot restoration, external requests or delivery scheduler.
import {createApp} from './app.js';
import {dbManager} from './db/connection.js';
import {expireMeeting} from './services/meetingEventService.js';
import {refreshDeadlines} from './services/workingTimeService.js';

globalThis.fetch=async()=>{throw new Error('Phiên nội bộ đang tắt kết nối ngoài.');};
const port=Number(process.env.PORT||5373);
const modes=['SIMULATION','LIVE'] as const;
for(const mode of modes)suppressPayoutDelivery(dbManager.getDb(mode));
const app=createApp({localOnly:true});
app.listen(port,'127.0.0.1',()=>{
  console.log('TechPC 4.1.0 local only · no outbound requests · http://127.0.0.1:'+port);
});
setInterval(()=>{
  for(const mode of modes){
    try{
      const db=dbManager.getDb(mode);
      suppressPayoutDelivery(db);
      refreshDeadlines(db,mode);
      expireMeeting(db,mode);runPayrollClock(db,mode);
    }catch{ console.error('Không thể cập nhật đồng hồ văn phòng.'); }
  }
},1000).unref();
