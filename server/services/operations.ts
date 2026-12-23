import type {DatabaseSync} from 'node:sqlite';
import {getStageLabel} from '../../shared/workflow.js';

export function workQueue(db:DatabaseSync,iso:string){
  const rows=db.prepare(`SELECT c.code,c.stage,c.priority,c.is_overdue,c.qa_passed,c.assigned_employee_code,c.created_at,
     c.handover_history_json,e.full_name FROM cases c LEFT JOIN employees e ON c.assigned_employee_code=e.code
     WHERE c.stage NOT IN ('CANCELLED','HANDOVER_COMPLETED')`).all();
  return rows.map(r=>{
    const history=JSON.parse(String(r.handover_history_json||'[]')) as {toStage:string;timestamp:string}[];
    const start=history.find(h=>h.toStage===r.stage)?.timestamp??String(r.created_at);
    const minutes=Math.max(0,Math.floor((Date.parse(iso)-Date.parse(start))/60000)||0);
    const waiting=['RECEPTION_CHECKIN','CUSTOMER_ARRIVED','PENDING_APPROVAL'].includes(String(r.stage))||
      (r.stage==='QA_TESTING' && !!r.qa_passed);
    return {code:String(r.code),label:getStageLabel(String(r.stage),!!r.qa_passed),owner:String(r.full_name??r.assigned_employee_code??'Chưa phân công'),
      minutes,waiting,late:!!r.is_overdue,priority:String(r.priority)};
  }).sort((a,b)=>b.minutes-a.minutes||a.code.localeCompare(b.code));
}

export function workMonth(db:DatabaseSync,month:string){
  const people=new Map(db.prepare('SELECT code,full_name FROM employees').all().map(e=>[String(e.code),
    {code:String(e.code),name:String(e.full_name),handled:0,open:0,late:0}]));
  for(const c of db.prepare("SELECT stage,is_overdue,assigned_employee_code,handover_history_json FROM cases WHERE stage!='CANCELLED'").all()){
    const owner=people.get(String(c.assigned_employee_code));
    if(owner && c.stage!=='HANDOVER_COMPLETED'){owner.open++;if(c.is_overdue)owner.late++;}
    const history=JSON.parse(String(c.handover_history_json||'[]')) as {fromEmployeeCode?:string;timestamp:string}[];
    const counted=new Set<string>();
    for(const h of history){
      const code=h.fromEmployeeCode;
      const t=Date.parse(h.timestamp);
      if(!code||counted.has(code)||!Number.isFinite(t)||new Date(t+7*3600000).toISOString().slice(0,7)!==month)continue;
      counted.add(code);
      const person=people.get(code);
      if(person)person.handled++;
    }
  }
  return [...people.values()].sort((a,b)=>b.late-a.late||b.open-a.open||b.handled-a.handled||a.code.localeCompare(b.code));
}
