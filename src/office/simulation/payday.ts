import type {Employee} from '@shared/types';

type Actor={visible?:boolean;goalKind?:string;waypoints:unknown[];speech?:string|null;lookAtYaw?:number};
type Speaker=Pick<Employee,'code'|'departmentId'>;
type Turn={code:string;text:string;until:number};

// An announcement never changes anyone's destination, seat, or current customer.
export class PaydayDialogue {
  private pending=new Set<string>();
  private active:Turn[]=[];
  private month='';
  private stage='';
  private expires=0;
  private next=0;
  private staffed=false;
  reset(){
    this.active=[];
    this.pending.clear();
    this.month=this.stage='';
    this.next=this.expires=0;
    this.staffed=false;
  }
  announce(month:string,stage:string,now=Date.now()){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!['CALCULATED','APPROVED','PAID'].includes(stage))return;
    if(this.month===month&&this.stage===stage)return;
    this.reset();
    this.month=month;
    this.stage=stage;
    this.expires=now+180000;
  }
  step(staff:Speaker[],actors:Map<string,Actor>,now=Date.now()){
    if(!this.month)return;
    if(now>=this.expires){this.reset();return;}
    if(!this.staffed&&staff.length){
      const finance=staff.filter(e=>e.departmentId==='ROOM_ACCOUNTING');
      const others=staff.filter(e=>e.departmentId!=='ROOM_ACCOUNTING');
      this.pending=new Set((this.stage==='PAID'?[...finance,...others]:finance).map(e=>e.code));
      this.staffed=true;
    }
    const free=(code:string)=>{
      const a=actors.get(code);
      return a?.visible&&a.goalKind==='DESK'&&!a.waypoints.length&&!a.speech&&a.lookAtYaw===undefined;
    };
    this.active=this.active.filter(t=>t.until>now&&free(t.code));
    if(this.active.length<2&&now>=this.next){
      const code=Array.from(this.pending).find(free);
      if(code){
        const emp=staff.find(e=>e.code===code);
        const finance=emp?.departmentId==='ROOM_ACCOUNTING';
        const period=this.month.slice(5)+'/'+this.month.slice(0,4);
        const text=this.stage==='CALCULATED'?'Đã lập bảng lương tháng '+period+', chờ duyệt.':
          this.stage==='APPROVED'?'Bảng lương tháng '+period+' đã duyệt. Đang đối chiếu.':
          finance?'Đã chi lương tháng '+period+' và cập nhật sổ chi.':'Mình đã nhận lương tháng '+period+'.';
        this.active.push({code,text,until:now+3600});
        this.pending.delete(code);
        this.next=now+2100;
      }
    }
    for(const turn of this.active)actors.get(turn.code)!.speech=turn.text;
    if(this.staffed&&!this.active.length&&!this.pending.size)this.reset();
  }
}
export const payday=new PaydayDialogue();
