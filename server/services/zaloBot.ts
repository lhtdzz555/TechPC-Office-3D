import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {officeReport} from './officeReports.js';
import {topic,words} from '../../shared/zaloReports.js';

type Link = {
  token:string; id:string; name:string; chat:string; sender:string; label:string;
  reply:boolean; daily:boolean; remember:boolean; pairedAt:number;
};
type Update = {
  event_name?:string;
  message?:{ message_id?:string; date?:number; text?:string;
    chat?:{id?:string; chat_type?:string};
    from?:{id?:string; display_name?:string; is_bot?:boolean} };
};
type Result = Update & {id?:string; account_name?:string; message_id?:string};
type Pair = {code:string; until:number};

// The secret travels over stdin only. Never use command arguments, logs or browser storage.
export function protectBotData(input:string, reverse=false) {
  const operation=reverse?'Unprotect':'Protect';
  const script="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; "+
    "$bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd()); "+
    "$result=[Security.Cryptography.ProtectedData]::"+operation+"($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); "+
    "[Console]::Out.Write([Convert]::ToBase64String($result))";
  const exe=join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const out=spawnSync(exe,['-NoProfile','-NonInteractive','-Command',script],{
    windowsHide:true,timeout:8000,encoding:'utf8',input:reverse?input:Buffer.from(input).toString('base64')
  });
  if(out.status!==0 || !out.stdout?.trim()) throw new BotError('Không mở được kho khóa Windows. Hãy thử dùng riêng phiên này.');
  return reverse?Buffer.from(out.stdout.trim(),'base64').toString('utf8'):out.stdout.trim();
}

export class BotError extends Error {}
export async function callBot(token:string, method:'getMe'|'getUpdates'|'sendMessage', body:Record<string,string>, signal?:AbortSignal):Promise<Result|null> {
  if (!/^[A-Za-z0-9_.:-]{12,512}$/.test(token)) throw new BotError('Kiểm tra lại Bot Token do Zalo Bot Manager cấp.');
  try {
    const timeout=AbortSignal.timeout(method==='getUpdates'?29000:10000);
    const response=await fetch('https://bot-api.zaloplatforms.com/bot'+token+'/'+method,{
      method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
      signal:signal?AbortSignal.any([timeout,signal]):timeout,body:JSON.stringify(body)
    });
    const json=await response.json().catch(()=>null) as {ok?:boolean;result?:Result;error_code?:number;code?:number;description?:string}|null;
    const code=Number(json?.error_code ?? json?.code ?? response.status);
    if (method==='getUpdates' && (code===408 || (json?.ok===true && !json.result))) return null;
    if (!response.ok || json?.ok!==true || !json.result) {
      if(code===401) throw new BotError('Token hết hạn hoặc không hợp lệ. Hãy lấy lại từ Zalo Bot Manager.');
      if(code===429) throw new BotError('Bot đã chạm hạn mức Zalo. Hãy kiểm tra gói dịch vụ.');
      if(code===422 || code===410) throw new BotError('Bot chưa được phép gửi tới cuộc trò chuyện này.');
      if(method==='getUpdates' && (code===409 || /webhook/i.test(json?.description??''))) throw new BotError('Bot đang dùng webhook. TechPC không tự gỡ webhook hiện có.');
      throw new BotError('Zalo không chấp nhận yêu cầu '+method+' ('+code+').');
    }
    return json.result;
  } catch(e) {
    if(e instanceof BotError) throw e;
    throw new BotError('Không kết nối được Zalo. Kiểm tra mạng và thử lại.');
  }
}
function errorText(e:unknown){return e instanceof BotError?e.message:'Không thể hoàn tất kết nối. Kiểm tra cấu hình trên máy.';}

export function botReport(db:DatabaseSync,query='bao cao') {
  const q=words(query);
  const type=topic(q);
  if(!type || !['DAY','OFFICE','SALES','STOCK','CASES'].includes(type) || /\b(?:thang|tuan|hom qua|loi nhuan)\b/.test(q))
    return 'TechPC · LIVE\nNhắn “Tổng kết cuối ngày”, “Doanh thu”, “Nhân sự”, “Tồn kho” hoặc “Quá hạn”. Xem và xác nhận gửi lương trong TechPC.';
  // Scheduled and inbound messages stay aggregate-only, with no payroll or personal details.
  return officeReport(db,'LIVE',type,undefined,undefined,true).parts[0];
}

export class ZaloBot {
  private link?: Link;
  private pair?: Pair;
  private loop?: AbortController;
  private error='';
  private saving=false;
  private verified=false;
  private lastSent='';
  private deliveryError='';
  constructor(private db:DatabaseSync){
    db.exec(`CREATE TABLE IF NOT EXISTS bot_manager_config (id INTEGER PRIMARY KEY CHECK(id=1), protected_data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS bot_manager_events (event_key TEXT PRIMARY KEY, status TEXT NOT NULL, created_at TEXT NOT NULL)`);
  }
  // During an in-place upgrade the previous process still owns getUpdates and scheduling.
  private following=false;
  private savedConfig?:string;
  isFollowing(){return this.following;}
  private config(){
    return this.db.prepare('SELECT protected_data FROM bot_manager_config WHERE id=1').get()?.protected_data as string|undefined;
  }
  async restore(following=false){
    if(this.saving)return;
    const protected_data=this.config();
    if(following && this.following && this.savedConfig===protected_data && this.verified)return;
    this.following=following;
    this.savedConfig=protected_data;
    this.resetLoop();this.verified=false;this.link=undefined;this.pair=undefined;this.error='';
    if(!protected_data)return;
    try{
      const saved=JSON.parse(protectBotData(protected_data,true)) as Link;
      this.link=saved;
      await this.verify();
    }catch(e){this.error=errorText(e);}
  }
  private persist(link?:Link){
    if(link?.remember){
      const sealed=protectBotData(JSON.stringify(link));
      this.db.prepare('INSERT OR REPLACE INTO bot_manager_config VALUES (1,?)').run(sealed);
    }else this.db.prepare('DELETE FROM bot_manager_config WHERE id=1').run();
    this.link=link;
  }
  status(){
    const l=this.link;
    return {following:this.following,verified:this.verified,linked:!!l?.chat && this.verified,botName:l?.name??'',label:l?.label??'',
      reply:!!l?.reply,daily:!!l?.daily,remember:!!l?.remember,code:this.pair && this.pair.until>Date.now()?this.pair.code:'',
      expiresAt:this.pair?.until??0,error:this.error,deliveryError:this.deliveryError,lastSent:this.lastSent,
      canRemember:process.platform==='win32'};
  }
  private resetLoop(){this.loop?.abort();this.loop=undefined;}
  private beginPair(){
    this.pair={code:'TECHPC-'+randomBytes(5).toString('hex').toUpperCase(),until:Date.now()+300000};
    this.startLoop();
  }
  async connect(token:string,remember:boolean){
    if(this.saving || this.link?.chat) throw new BotError('Hãy ngắt kết nối cũ trước khi đổi bot.');
    this.saving=true;
    try{
      const me=await callBot(token,'getMe',{});
      if(!me?.id || !me.account_name)throw new BotError('Zalo chưa xác nhận danh tính bot.');
      this.persist({token,id:String(me.id),name:me.account_name,chat:'',sender:'',label:'',reply:false,daily:false,remember,pairedAt:0});
      this.verified=true;this.error='';this.deliveryError='';this.beginPair();
    }finally{this.saving=false;}
  }
  async verify(){
    const l=this.link;
    if(!l || this.saving)throw new BotError('Chưa có token hoặc đang kết nối.');
    this.saving=true;
    try{
      const me=await callBot(l.token,'getMe',{});
      if(!me?.id || String(me.id)!==l.id)throw new BotError('Zalo chưa xác nhận đúng bot.');
      this.verified=true;this.error='';
      if(!this.following){if(!l.chat)this.beginPair();else this.startLoop();}
    }catch(e){this.verified=false;this.resetLoop();this.error=errorText(e);throw e;}
    finally{this.saving=false;}
  }
  disconnect(){
    if(this.saving)throw new BotError('Đang xác minh, hãy thử lại sau.');
    this.resetLoop();this.persist();this.pair=undefined;this.error='';this.deliveryError='';this.verified=false;this.lastSent='';
  }
  options(reply:boolean,daily:boolean){
    const l=this.link;
    if(!l?.chat || !this.verified || this.saving)throw new BotError('Hãy ghép tài khoản Zalo trước.');
    this.persist({...l,reply,daily});this.error='';
    this.startLoop();
  }
  private startLoop(){
    this.resetLoop();
    const current=this.link;
    if(!current || !this.verified || (!this.pair && !current.reply))return;
    const controller=new AbortController();this.loop=controller;
    const tick=async()=>{
      if(controller.signal.aborted || this.link!==current)return;
      if(this.pair && Date.now()>=this.pair.until){this.pair=undefined;this.error='Mã ghép đã hết hạn. Chọn Xác minh lại để nhận mã mới.';return;}
      let delay=350;
      try{
        const event=await callBot(current.token,'getUpdates',{timeout:'20'},controller.signal);
        if(controller.signal.aborted || this.link!==current)return;
        this.error='';
        if(event)await this.handle(event);
      }catch(e){
        if(controller.signal.aborted)return;
        this.error=errorText(e);delay=12000;
        if(this.error.includes('Token hết hạn')){this.verified=false;return;}
      }
      if(!controller.signal.aborted)setTimeout(tick,delay).unref();
    };
    void tick();
  }
  async handle(event:Update){
    const l=this.link,m=event.message;
    if(!l || !this.verified || event.event_name!=='message.text.received' || !m?.text || !m.message_id ||
      m.from?.is_bot!==false || !m.from.id || m.chat?.chat_type!=='PRIVATE' || !m.chat.id)return;
    if(this.pair && !l.chat && Date.now()<this.pair.until && m.text.trim()===this.pair.code){
      this.persist({...l,chat:String(m.chat.id),sender:String(m.from.id),label:m.from.display_name||'Tài khoản đã ghép',pairedAt:Date.now()});
      this.pair=undefined;this.resetLoop();return;
    }
    if(!l.reply || !l.chat || !Number.isFinite(m.date) || l.chat!==String(m.chat.id) || l.sender!==String(m.from.id) || Number(m.date)<l.pairedAt)return;
    await this.send(botReport(this.db,m.text),'reply:'+m.message_id);
  }
  recipient(){
    if(this.following && this.config()!==this.savedConfig)return null;
    const l=this.link;
    return l?.chat && this.verified ? {label:l.label,key:l.id+':'+l.chat+':'+l.pairedAt}:null;
  }
  async send(text:string,key:string){
    const l=this.link;
    if(!l?.chat || !this.verified)throw new BotError('Chưa ghép tài khoản Zalo.');
    const eventKey=l.id+':'+l.chat+':'+key;
    const added=this.db.prepare("INSERT OR IGNORE INTO bot_manager_events VALUES (?, 'SENDING', ?)").run(eventKey,new Date().toISOString());
    if(!added.changes)return false;
    try{
      const sent=await callBot(l.token,'sendMessage',{chat_id:l.chat,text});
      if(!sent?.message_id)throw new BotError('Zalo chưa xác nhận mã tin nhắn.');
      this.db.prepare("UPDATE bot_manager_events SET status='SENT' WHERE event_key=?").run(eventKey);
      this.lastSent=new Date().toISOString();this.deliveryError='';return true;
    }catch(e){
      this.db.prepare("UPDATE bot_manager_events SET status='UNCONFIRMED' WHERE event_key=?").run(eventKey);
      this.deliveryError=errorText(e);throw new Error(this.deliveryError);
    }
  }
  history(){
    const l=this.link;
    if(!l?.chat || !this.verified)return [];
    const prefix=l.id+':'+l.chat+':';
    const rows=this.db.prepare('SELECT substr(event_key,?) AS tag,status,created_at FROM bot_manager_events WHERE substr(event_key,1,?)=? AND created_at>=? ORDER BY created_at DESC LIMIT 50')
      .all(prefix.length+1,prefix.length,prefix,new Date(l.pairedAt).toISOString());
    return rows.map(row=>{
      const [kind,source,type,,part]=String(row.tag).split(':');
      const manual=kind==='report';
      return {mode:manual?source:kind==='office3d'?'SIMULATION':'LIVE',type:manual?type:kind==='reply'?'REPLY':kind==='daily'?'DAILY':'OTHER',
        part:manual?Number(part):null,status:row.status,at:row.created_at};
    });
  }
  async daily(date:string){
    if(this.link?.daily && this.recipient())await this.send(botReport(this.db),'daily:'+date);
  }
}
const bots=new WeakMap<DatabaseSync,ZaloBot>();
export function getBot(db:DatabaseSync){
  let bot=bots.get(db);
  if(!bot){bot=new ZaloBot(db);bots.set(db,bot);}
  return bot;
}
