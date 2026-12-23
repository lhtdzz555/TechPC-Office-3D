import type {DepartmentId, Employee, CustomerProfile} from '@shared/types';
import type {CustomerJourneyRuntime} from './customerJourney';
import type {LiveActorSnapshot} from '@/three/characters/HumanoidActor';
import type {Body} from '@/three/navigation/crowd';
import {getRoomSpec} from '@/three/config/officeLayout';

type Partner = LiveActorSnapshot & Body & {goalKind?:string};
type Exchange = [string,string];
type ServiceCase={stage:string;code?:string;assigned_employee_code?:string|null;customer_budget?:number;
  short_sku?:string|null;quote_total?:number|null;balance_due?:number|null};
export function caseDialogue(dept:DepartmentId,c:ServiceCase,budget:number,warranty:boolean,followUp:boolean):Exchange{
  const money=(n:number)=>n.toLocaleString('vi-VN')+' đồng';
  const ticket=c.code?' '+c.code:'';
  if(!followUp && dept==='ROOM_ACCOUNTING' && c.balance_due!=null && c.balance_due>0)
    return ['Đơn'+ticket+' còn phải trả bao nhiêu?','Mình còn '+money(c.balance_due)+'. Anh chị kiểm tra lại giúp em nhé.'];
  if(dept==='ROOM_QUOTATION' && c.stage==='PENDING_APPROVAL' && c.quote_total!=null)
    return followUp?['Nếu đồng ý thì tôi làm gì tiếp?','Mình xác nhận cấu hình để bên em tạo đơn nhé.']:
      ['Báo giá'+ticket+' đã duyệt chưa?','Đã duyệt rồi ạ. Tổng cộng là '+money(c.quote_total)+'.'];
  if(!followUp && dept==='ROOM_RECEPTION' && c.stage==='WAREHOUSE_STOCK_CHECK' && c.short_sku)
    return ['Kho đủ hàng cho cấu hình của tôi không?','Mã '+c.short_sku+' đang thiếu. Em sẽ kiểm tra phương án thay thế.'];
  if(!followUp && dept==='ROOM_CSKH' && c.stage==='PAYMENT_COMPLETED')
    return ['Tôi đã thanh toán đơn'+ticket+'.','Dạ, em mời mình kiểm tra máy và phụ kiện trước khi nhận.'];
  return dialogue(dept,c.customer_budget??budget,warranty,c.stage,followUp);
}
const locations:Partial<Record<CustomerJourneyRuntime['state'],DepartmentId>> = {
  RECEPTION:'ROOM_RECEPTION', BROWSING:'ROOM_SHOWROOM', CONSULTING:'ROOM_SALES',
  WAITING:'ROOM_QUOTATION', PURCHASING:'ROOM_QUOTATION', PAYMENT:'ROOM_ACCOUNTING',
  HANDOVER:'ROOM_CSKH', WARRANTY:'ROOM_WARRANTY'
};

export function dialogue(dept:DepartmentId, budget:number, warranty:boolean, stage?:string, followUp=false):Exchange {
  const price = budget>0 ? 'khoảng '+(budget/1e6).toLocaleString('vi-VN')+' triệu' : 'vừa túi tiền';
  switch (dept) {
    case 'ROOM_SALES': return stage==='ORDER_CONFIRMED'
      ? ['Khi nào bên mình bắt đầu lắp máy?','Em sẽ báo ngay khi kho xuất đủ linh kiện ạ.']
      : followUp ? ['Sau này tôi nâng thêm RAM được chứ?','Em sẽ chọn bo mạch còn khe RAM trống ạ.']
      : ['Tôi muốn lắp một bộ PC '+price+'.','Anh chị dùng máy cho công việc hay chơi game ạ?'];
    case 'ROOM_SHOWROOM': return followUp
      ? ['Tôi nghe thử tiếng quạt được không?','Dạ, để em bật máy mẫu cho mình nghe thử.']
      : ['Tôi có thể xem máy chạy thử không?','Dạ được, mời mình xem mẫu bên này ạ.'];
    case 'ROOM_QUOTATION': return stage==='PENDING_APPROVAL'
      ? ['Báo giá đã được duyệt chưa bạn?','Dạ, em sẽ gửi ngay khi có phê duyệt.']
      : followUp ? ['Giá này gồm cả màn hình chưa?','Để em kiểm tra lại từng mục cho mình nhé.']
      : ['Cho tôi xem giá từng linh kiện nhé.','Dạ, em sẽ tách giá từng món trong báo giá.'];
    case 'ROOM_ACCOUNTING': return followUp
      ? ['Tôi cần xuất hóa đơn công ty.','Dạ, mình cho em xin thông tin xuất hóa đơn nhé.']
      : ['Tôi chuyển khoản được không?','Dạ được. Mời mình kiểm tra số tiền trên đơn trước ạ.'];
    case 'ROOM_CSKH': return followUp
      ? ['Phiếu bảo hành của tôi ở đâu nhỉ?','Em sẽ đối chiếu số máy trên phiếu cùng mình.']
      : ['Tôi muốn kiểm tra máy trước khi nhận.','Dạ, mình cùng kiểm tra cấu hình và phụ kiện nhé.'];
    case 'ROOM_WARRANTY': return followUp
      ? ['Khi nào có kết quả kiểm tra vậy?','Em sẽ liên hệ ngay khi kỹ thuật có kết quả.']
      : ['Máy của tôi gặp lỗi, nhờ bạn xem giúp.','Dạ, máy gặp lỗi lúc khởi động hay khi đang dùng ạ?'];
    default:
      if(warranty) return ['Tôi mang máy đến bảo hành.','Dạ, mình cho em xin mã đơn để tra cứu nhé.'];
      if(stage==='QA_TESTING') return ['Máy của tôi kiểm tra xong chưa?','Kỹ thuật đang chạy thử máy. Em sẽ báo khi có kết quả.'];
      if(stage==='WAREHOUSE_STOCK_CHECK') return ['Linh kiện có sẵn không bạn?','Kho đang kiểm tra số lượng cho mình ạ.'];
      if(stage==='TECH_COMPAT_CHECK') return ['Các linh kiện này dùng chung được chứ?','Bộ phận kỹ thuật đang kiểm tra độ tương thích ạ.'];
      if(stage==='ASSEMBLY_IN_PROGRESS'||stage==='STOCK_DISPATCHED')
        return ['Tôi chờ lấy máy ở đâu nhỉ?','Mình ngồi ở sảnh nhé. Em sẽ báo khi máy sẵn sàng.'];
      return followUp ? ['Tôi muốn xem vài mẫu trước.','Dạ, khu trưng bày nằm bên phải sảnh ạ.']
        : ['Chào bạn, tôi cần tư vấn máy tính.','Chào mừng đến TechPC! Mình dự tính chi bao nhiêu ạ?'];
  }
}

// Pair only people at the same counter. Keep the same listener for both turns.
export class Conversations {
  private turns=new Map<string,{key:string; elapsed:number}>();
  step(dt:number, staff:Employee[], guests:CustomerProfile[], people:Map<string,Partner>,
    trips:Map<string,CustomerJourneyRuntime>, dossiers:Map<number,ServiceCase>) {
    const busy=new Set<string>();
    for(const a of people.values()){a.speech=null;a.lookAtYaw=undefined;}
    const next=new Map<string,{key:string; elapsed:number}>();
    for(const customer of guests){
      const g=people.get(customer.code), j=trips.get(customer.code);
      if(!j || !g?.visible || g.waypoints.length) continue;
      const dept=j.serviceStop??locations[j.state];
      if(!dept) continue;
      const room=getRoomSpec(dept), dossier=dossiers.get(customer.id);
      const inside=(a:Partner)=>a.x>=room.xMin && a.x<=room.xMax && a.z>=room.zMin && a.z<=room.zMax;
      if(!inside(g))continue;
      let partner:Partner|undefined;
      let best=Infinity;
      for(const person of staff){
        if(person.departmentId!==dept || busy.has(person.code))continue;
        const a=people.get(person.code);
        if(!a?.visible || a.waypoints.length || a.goalKind!=='DESK' || !inside(a))continue;
        const distance=Math.hypot(a.x-g.x,a.z-g.z);
        const score=distance-(dossier?.assigned_employee_code===a.code?0.6:0);
        if(distance<=3.5 && score<best){best=score;partner=a;}
      }
      if(!partner)continue;
      const key=[partner.code,dept,dossier?.code,dossier?.stage,dossier?.quote_total,dossier?.balance_due,dossier?.short_sku].join('/');
      const prev=this.turns.get(customer.code);
      const elapsed=prev?.key===key?prev.elapsed+dt:0;
      next.set(customer.code,{key,elapsed});
      const time=elapsed%23;
      if(time>=5.95)continue;
      busy.add(partner.code);
      g.rotY=Math.atan2(partner.x-g.x,partner.z-g.z);
      partner.lookAtYaw=Math.atan2(g.x-partner.x,g.z-partner.z);
      if(partner.anim!=='Work')partner.rotY=partner.lookAtYaw;
      const speaker=time<2.72?g:partner;
      const followUp=Math.floor(elapsed/23)%2===1;
      const lines=dossier?caseDialogue(dept,dossier,customer.budget,j.isWarrantyVisit,followUp):
        dialogue(dept,customer.budget,j.isWarrantyVisit,undefined,followUp);
      speaker.speech=lines[speaker===g?0:1];
      if(speaker.anim!=='Work' && speaker.anim!=='Carry')speaker.anim='Talk';
      if(speaker!==g && g.anim==='Talk')g.anim='Idle';
    }
    this.turns=next;
  }
}
