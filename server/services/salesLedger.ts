import type {DatabaseSync} from 'node:sqlite';

// Older orders did not record a receipt date. Never put their opening balance in today's cash flow.
export function salesLedger(db:DatabaseSync,date:string){
  const days=Array.from({length:7},(_,i)=>{
    const day=new Date(Date.parse(date+'T00:00:00Z')-(6-i)*86400000).toISOString().slice(0,10);
    return {day,orders_count:0,customers_count:0,date_label:day.slice(8)+'/'+day.slice(5,7),revenue:0,cost:0,profit:0};
  });
  for(const r of db.prepare(`SELECT date(created_at,'+7 hours') AS day,COUNT(*) AS orders_count,COUNT(DISTINCT customer_id) AS customers_count
    FROM orders WHERE fulfillment_status!='CANCELLED' GROUP BY day`).all()){
    const d=days.find(day=>day.day===r.day);
    if(d){d.orders_count=Number(r.orders_count);d.customers_count=Number(r.customers_count);}
  }
  const rows=db.prepare(`SELECT o.id,o.total_amount,o.paid_amount,q.tax_amount,q.items_snapshot_json
    FROM orders o JOIN quotations q ON q.id=o.quotation_id
    WHERE o.fulfillment_status!='CANCELLED' AND o.payment_status!='CANCELLED'`).all();
  const receipts=db.prepare(`SELECT order_id,paid_before,amount,date(received_at,'+7 hours') as day
    FROM order_receipts ORDER BY id`).all();
  const byOrder=new Map<number,typeof receipts>();
  for(const r of receipts){
    const id=Number(r.order_id);
    if(!byOrder.has(id))byOrder.set(id,[]);
    byOrder.get(id)!.push(r);
  }
  let cost=0,profit=0,undated=0,outstanding=0;
  for(const o of rows){
    const items=JSON.parse(String(o.items_snapshot_json)) as {qty:number;snapshotCostPrice:number}[];
    const parts=items.reduce((s,i)=>s+i.qty*i.snapshotCostPrice,0);
    const total=Number(o.total_amount),paid=Number(o.paid_amount);
    outstanding+=Math.max(0,total-paid);
    if(total<=0||!paid)continue;
    const costAt=(n:number)=>Math.round(parts*(n/total));
    const marginAt=(n:number)=>n-costAt(n)-Math.round(Number(o.tax_amount)*(n/total));
    cost+=costAt(paid);
    profit+=marginAt(paid);
    undated+=paid;
    for(const r of byOrder.get(Number(o.id))??[]){
      const amount=Number(r.amount),before=Number(r.paid_before);
      undated-=amount;
      const d=days.find(x=>x.day===r.day);
      if(!d)continue;
      d.revenue+=amount;
      d.cost+=costAt(before+amount)-costAt(before);
      d.profit+=marginAt(before+amount)-marginAt(before);
    }
  }
  return {days,cost,profit,outstanding,undated,today:days[6]};
}

// Only the salesperson recorded at confirmation can receive sales credit.
// Legacy rows may have an assignment in the case history but no frozen owner column.
export function commissionByEmployee(db:DatabaseSync,month:string){
  const totals=new Map<string,number>();
  const rows=db.prepare(`SELECT o.sales_owner,c.handover_history_json,o.paid_amount,
    strftime('%Y-%m',o.created_at,'+7 hours') as created_month,
    COALESCE(SUM(r.amount),0) AS recorded,
    COALESCE(SUM(CASE WHEN strftime('%Y-%m',r.received_at,'+7 hours')=? THEN r.amount ELSE 0 END),0) AS in_period
    FROM orders o JOIN cases c ON c.id=o.case_id LEFT JOIN order_receipts r ON r.order_id=o.id
    WHERE o.fulfillment_status!='CANCELLED' AND o.paid_amount>0 GROUP BY o.id`).all(month);
  for(const row of rows){
    const history=JSON.parse(String(row.handover_history_json||'[]')) as {toStage:string;assignedEmployeeCode?:string}[];
    const owner=String(row.sales_owner||history.find(h=>h.toStage==='ORDER_CONFIRMED')?.assignedEmployeeCode||'');
    if(!owner)continue;
    const legacy=row.created_month===month?Math.max(0,Number(row.paid_amount)-Number(row.recorded)):0;
    const amount=Number(row.in_period)+legacy;
    if(amount>0)totals.set(owner,(totals.get(owner)??0)+amount);
  }
  return totals;
}
