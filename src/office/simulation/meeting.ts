import type {DepartmentId,Employee,EnterpriseMeeting} from '@shared/types';
import {meetingChairs,stations} from '@shared/officeStations';
import {getStageLabel} from '@shared/workflow';
import type {OfficeCaseRow} from '@/stores/useErpStore';
import type {LiveActorSnapshot} from '@/three/characters/HumanoidActor';

export function meetingSeats(codes:string[]){
  // Keep the same chairs on ERP refresh. Sort by home station, never by current position.
  const sorted=[...new Set(codes)].slice(0,meetingChairs.length)
    .sort((a,b)=>(stations[a]?.seatX??0)-(stations[b]?.seatX??0));
  const left=Math.ceil(sorted.length/2);
  return new Map(sorted.map((code,index)=>[code,index<left ? index*2 : (index-left)*2+1]));
}
export function meetingDelay(index:number,leaving=false){
  if(index<0)return 0;
  return leaving?Math.floor((meetingChairs.length-1-index)/2)*0.35:Math.floor(index/2)*0.36;
}

type Participant=Pick<Employee,'code'|'departmentId'>;
type Session=Pick<EnterpriseMeeting,'code'|'chairCode'|'meetingType'|'agenda'|'title'>;
type Dossier=Pick<OfficeCaseRow,'code'|'stage'|'is_overdue'>;
type Turn={speaker:string;text:string};
type Actor=LiveActorSnapshot & {lifeState?:string;waypoints:unknown[]};

const replies:Partial<Record<DepartmentId,[string,string]>>={
  ROOM_SALES:['Tôi sẽ xác nhận hạn giao với khách. Kho kiểm tra giúp linh kiện còn sẵn nhé.','Tôi sẽ báo khách sau khi Kho và Kỹ thuật xác nhận phương án.'],
  ROOM_TECH:['Kho gửi tôi mã hàng nhé. Tôi sẽ kiểm tra nguồn, kích thước card và tản nhiệt.','Nếu đổi linh kiện, tôi sẽ kiểm tra lại tương thích trước khi chuyển lắp ráp.'],
  ROOM_WAREHOUSE:['Được, tôi sẽ kiểm tra số lượng còn lại sau khi trừ hàng đã giữ cho đơn khác.','Nếu thiếu hàng, tôi gửi mã thay thế và thời gian nhập dự kiến cho Kỹ thuật.'],
  ROOM_ASSEMBLY:['Tôi cần danh sách linh kiện đã chốt trước khi lên lịch lắp.','Tổ lắp ráp sẽ ghi kết quả chạy thử trước khi chuyển máy cho CSKH.'],
  ROOM_ACCOUNTING:['Tôi sẽ đối chiếu chứng từ và số tiền đã thu.','Kế toán sẽ xác nhận phần còn thiếu trước khi bàn giao.'],
  ROOM_QUOTATION:['Tôi sẽ rà lại đơn giá và thời hạn của báo giá.','Nếu đổi cấu hình, tôi lập phiên bản mới để trình duyệt.'],
  ROOM_HR:['Tôi sẽ đối chiếu lịch trực với những người đã xin nghỉ.','Tôi sẽ xác nhận nhân sự trực thay và gửi lại lịch cho các phòng.'],
  ROOM_CSKH:['Tôi sẽ gọi lại cho khách để xác nhận yêu cầu và giờ nhận máy.','Tôi sẽ ghi nhận phản hồi của khách vào hồ sơ để cả nhóm cùng theo dõi.'],
  ROOM_WARRANTY:['Tôi cần mã máy và mô tả lỗi để đối chiếu lịch sử sửa chữa.','Tôi sẽ cập nhật kết quả kiểm tra và hẹn khách thời điểm phản hồi.'],
  ROOM_RECEPTION:['Tôi sẽ kiểm tra lịch hẹn và nhóm khách đang chờ tại sảnh.','Tôi sẽ hướng dẫn từng khách đến đúng quầy phụ trách.'],
  ROOM_VICE_DIRECTOR:['Phòng nào còn vướng thì báo tôi ngay để điều phối người hỗ trợ.','Tôi sẽ tổng hợp tiến độ từng phòng và báo lại trước khi hết ca.']
};
const shorten=(s:string)=>s.length>84?s.slice(0,81).trimEnd()+'…':s;

export function discussion(session:Session,team:Participant[],queue:Dossier[],round:number):Turn[]{
  const chair=team.find(p=>p.code===session.chairCode)??team[0];
  if(!chair)return [];
  const type=session.meetingType;
  const personal=type==='HR_PAYROLL';
  const reference=session.agenda.match(/\b(?:PC|SCEN|CASE)-[0-9]+\b/i)?.[0].toUpperCase();
  const current=personal?undefined:reference ? queue.find(c=>c.code.toUpperCase()===reference) : queue[round%Math.max(1,queue.length)];
  const supply=/nguồn|psu/i.test(session.agenda);
  const supplyReplies:Partial<Record<DepartmentId,string>>={
    ROOM_SALES:'Nếu cần đổi nguồn, cho tôi xin giá và thời gian có hàng để hỏi lại khách nhé.',
    ROOM_WAREHOUSE:'Được, tôi sẽ kiểm tra mã nguồn còn hàng. Kỹ thuật cần loại đầu cấp điện nào?',
    ROOM_TECH:'Tôi sẽ đối chiếu đầu cấp điện của card và công suất cả bộ trước khi chốt mã nguồn.'
  };
  const topic=shorten(session.agenda.trim()||session.title);
  const lead=round===0 ? topic : type==='DAILY_STANDUP'?'Mình ưu tiên việc nào trong ca sáng?':
    type==='EOD_WRAPUP'?'Việc nào cần bàn giao cho ca sau?':'Nếu phương án đầu tiên chưa khả thi, mình xử lý thế nào?';
  const turns:Turn[]=[{speaker:chair.code,text:lead}];
  if(current)turns.push({speaker:chair.code,text:current.code+' đang ở bước '+getStageLabel(current.stage)+
    (current.is_overdue?' và đã quá hạn. Mình tháo gỡ ở đâu?':'. Các phòng cần phối hợp gì?')});
  const teamOrder=['ROOM_SALES','ROOM_WAREHOUSE','ROOM_TECH','ROOM_ASSEMBLY','ROOM_QUOTATION','ROOM_ACCOUNTING','ROOM_CSKH'];
  const rank=(person:Participant)=>person.departmentId==='ROOM_VICE_DIRECTOR'?100:
    (teamOrder.includes(person.departmentId)?teamOrder.indexOf(person.departmentId):10);
  for(const p of team.filter(p=>p!==chair).sort((a,b)=>rank(a)-rank(b))){
    const payroll:Partial<Record<DepartmentId,string>>={
      ROOM_HR:'Tôi sẽ rà lại giờ vào, giờ ra và số ngày nghỉ đã duyệt.',
      ROOM_ACCOUNTING:'Tôi sẽ đối chiếu phụ cấp và kiểm tra khoản đã thanh toán để tránh chi trùng.'
    };
    const text=(personal && (payroll[p.departmentId]||'Tôi sẽ xác nhận lại ngày công của bộ phận mình với Nhân sự.'))||
      (supply && round%2===0 && supplyReplies[p.departmentId])||replies[p.departmentId]?.[round%2]||
      'Tôi sẽ kiểm tra phần việc của phòng mình và báo lại các điểm còn vướng.';
    turns.push({speaker:p.code,text});
  }
  turns.push({speaker:chair.code,text:personal?'Chốt công sau khi hai phòng đối chiếu xong. Chỉ gửi bảng lương cho người có quyền xem.':
    type==='EOD_WRAPUP'?'Ghi rõ người phụ trách và việc còn lại để ca sau tiếp nhận nhé.':
    current?'Chốt nhé, cập nhật tiến độ vào '+current.code+' trước khi hẹn khách.':
    'Từng phòng cập nhật tiến độ, báo ngay cho tôi nếu có việc cần hỗ trợ.'});
  return turns;
}

// Called after the counter conversations, which clear speech and gaze every frame.
export class MeetingDiscussion{
  private key='';
  private turns:Turn[]=[];
  private index=0;
  private round=0;
  private elapsed=0;
  step(dt:number,session:Session|null,team:Participant[],actors:ReadonlyMap<string,Actor>,queue:Dossier[]){
    const key=session?session.code+'/'+team.map(p=>p.code).join(','):'';
    if(key!==this.key){
      this.key=key;this.index=0;this.round=0;this.elapsed=0;this.turns=[];
    }
    if(!session || !team.length)return;
    const present=team.filter(p=>{
      const a=actors.get(p.code);
      return a && a.visible!==false && a.lifeState==='IN_MEETING' && a.anim==='Sit' && !a.waypoints.length;
    });
    if(present.length!==team.length)return;
    if(!this.turns.length)this.turns=discussion(session,team,queue,this.round);
    this.elapsed+=dt;
    const turn=this.turns[this.index];
    const duration=Math.max(3.3,turn.text.length/16);
    if(this.elapsed>=duration+0.55){
      this.elapsed=0;
      if(++this.index>=this.turns.length){
        this.index=0;this.round++;this.turns=[];this.elapsed=-5;
      }
      return;
    }
    if(this.elapsed<=0.35)return;
    const speaker=actors.get(turn.speaker)!;
    speaker.speech=turn.text;
    const listener=team.find(p=>p.code!==turn.speaker && p.code===session.chairCode) ??
      team.find(p=>p.code!==turn.speaker && Math.abs(actors.get(p.code)!.x-speaker.x)>1);
    for(const p of present){
      const actor=actors.get(p.code)!;
      const target=actor===speaker ? listener && actors.get(listener.code) : speaker;
      if(target)actor.lookAtYaw=Math.atan2(target.x-actor.x,target.z-actor.z);
    }
    return turn;
  }
}
