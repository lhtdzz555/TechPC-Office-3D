import type {CustomerProfile, WorkSlotCode} from '@shared/types';
import {thresholdZ} from '../city/entranceLayout';
import type {CustomerJourneyRuntime} from './customerJourney';

export function acceptsGuests(slot:WorkSlotCode, staffed:boolean) {
  return staffed && (slot.startsWith('WORK_') || slot==='BREAK_MORNING' || slot==='BREAK_AFTERNOON');
}

export function guestLocation(j:CustomerJourneyRuntime) {
  if (j.state==='COMPLETED') return 'away';
  if (j.visible && Math.abs(j.x)<=22 && j.z<=thresholdZ && j.z>=-14) return 'inside';
  if (['EXITING_BUILDING','RETURNING_TO_VEHICLE','WAITING_RIDE','LEAVING_CITY'].includes(j.state)) return 'outgoing';
  return 'incoming';
}

// A change of dossier priority must never replace a person currently on the premises.
export class VisitQueue {
  private delay=0;
  private served=new Map<string,string>();
  private cursor=0;
  private elapsed=0;
  private availableAfter=new Map<string,number>();

  departed(code:string){
    this.availableAfter.set(code,this.elapsed+90);
  }

  next(dt:number, profiles:CustomerProfile[], active:ReadonlyMap<string,CustomerJourneyRuntime>,
    tickets:ReadonlyMap<number,{code:string;stage:string}>, capacity:number, demo:boolean) {
    this.elapsed+=dt;
    this.delay=Math.max(0,this.delay-dt);
    if(this.delay>0 || active.size>=capacity)return;
    const available=profiles.filter(c=>!active.has(c.code));
    const ticketKey=(c:CustomerProfile)=>{
      const t=tickets.get(c.id);
      return t ? t.code+'/'+t.stage : '';
    };
    // Respect the shared priority queue, including when the customer list was fetched in ID order.
    let assigned:CustomerProfile|undefined;
    for(const id of tickets.keys()){
      const c=available.find(person=>person.id===id);
      if(c && this.served.get(c.code)!==ticketKey(c) && this.elapsed>=(this.availableAfter.get(c.code)??0)){assigned=c;break;}
    }
    const visitors=available.filter(c=>!tickets.has(c.id) && c.status!=='COMPLETED' &&
      this.elapsed>=(this.availableAfter.get(c.code)??0));
    const guest=assigned ?? (demo && visitors.length ? visitors[this.cursor%visitors.length] : undefined);
    if(!guest)return;
    if(!assigned)this.cursor++;
    this.delay=assigned ? 4.5 : 24;
    this.served.set(guest.code,ticketKey(guest));
    return guest;
  }

  record(guest:CustomerProfile,ticket?:{code:string;stage:string}) {
    if(ticket)this.served.set(guest.code,ticket.code+'/'+ticket.stage);
  }
}
