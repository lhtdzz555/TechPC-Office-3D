import {afterAll,afterEach,beforeAll,expect,it,vi} from 'vitest';
import request from 'supertest';
import {createApp} from '../server/app';
import {dbManager} from '../server/db/connection';
import {getBot,callBot,protectBotData} from '../server/services/zaloBot';
import {listenOnce,needsPreview,type Recognition} from '../src/components/assistant/speech';

class Speech implements Recognition {
  static current:Speech;
  lang='';continuous=true;interimResults=false;maxAlternatives=0;
  onresult:Recognition['onresult']=null;
  onerror:Recognition['onerror']=null;
  onstart:Recognition['onstart']=null;
  onend:Recognition['onend']=null;
  start(){Speech.current=this;this.onstart?.();}
  abort=vi.fn();
}
const handlers=()=>({ready:vi.fn(),final:vi.fn(),partial:vi.fn(),error:vi.fn()});
it('listens in Vietnamese once, keeps interim words local and ignores late duplicates',()=>{
  const h=handlers();
  const session=listenOnce({webkitSpeechRecognition:Speech},h);
  const rec=Speech.current;
  expect(rec.lang).toBe('vi-VN');expect(rec.continuous).toBe(false);
  expect(h.ready).toHaveBeenCalledOnce();
  const deliver=rec.onresult!;
  deliver({results:[{isFinal:false,0:{transcript:'Mở'}}]});
  expect(h.partial).toHaveBeenCalledWith('Mở');expect(h.final).not.toHaveBeenCalled();
  const results=[{isFinal:true,0:{transcript:'Mở'}},{isFinal:true,0:{transcript:'cổng chính'}}];
  deliver({results});deliver({results});
  expect(h.final).toHaveBeenCalledOnce();expect(h.final).toHaveBeenCalledWith('Mở cổng chính');
  expect(session.active).toBe(false);expect(rec.abort).toHaveBeenCalledOnce();
});
it('cancel and timeout release the microphone and discard late results',()=>{
  vi.useFakeTimers();
  const h=handlers();
  const session=listenOnce({SpeechRecognition:Speech},h);
  const send=Speech.current.onresult!;
  session.cancel();
  send({results:[{isFinal:true,0:{transcript:'Mở cổng chính'}}]});
  expect(h.final).not.toHaveBeenCalled();
  listenOnce({SpeechRecognition:Speech},h);
  vi.advanceTimersByTime(31000);
  expect(h.error).toHaveBeenCalledOnce();expect(Speech.current.abort).toHaveBeenCalledOnce();
});
it.each(['network','audio-capture','not-allowed','no-speech','service-not-allowed'])('releases and explains %s',error=>{
  const h=handlers();listenOnce({SpeechRecognition:Speech},h);
  Speech.current.onerror?.({error});
  expect(h.error).toHaveBeenCalledOnce();expect(Speech.current.abort).toHaveBeenCalled();
});
it('does not start without a recognition engine',()=>{
  const h=handlers();expect(listenOnce({},h).active).toBe(false);expect(h.error).toHaveBeenCalled();
});
it('previews sensitive Vietnamese commands with or without accents',()=>{
  expect(needsPreview('Triệu tập họp khẩn')).toBe(true);expect(needsPreview('Duyet bao gia')).toBe(true);
  expect(needsPreview('Xem phòng họp')).toBe(false);
});
const app=createApp();
let auth='',sales='';
beforeAll(async()=>{
  dbManager.configure({inMemory:true});
  dbManager.getDb('LIVE');dbManager.getDb('SIMULATION');
  const login=async(username:string,password:string)=>'Bearer '+(await request(app).post('/api/auth/login').send({username,password})).body.token;
  auth=await login('admin','Admin@123');sales=await login('sales','TechPC@123');
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
afterAll(()=>dbManager.closeAll());
const command=(text:string,mode='SIMULATION')=>request(app).post('/api/voice/command').set('Authorization',auth).set('X-TechPC-Mode',mode).send({text});
it.each([['Mở cổng chính','MAIN_GATE'],['Chuyển ca me ra sang bãi xe','PARKING'],['Xem phòng họp','ROOM_MEETING'],['Mở phòng kỹ thuật','ROOM_TECH'],['Kết nối Za lo','/zalo']])('routes %s without starting a meeting',async(text,target)=>{
  const res=await command(text);
  expect(res.body.ok).toBe(true);
  const a=res.body.clientAction;
  expect(a.preset??a.departmentId??a.path).toBe(target);
  expect(res.body.intent).not.toBe('CONVENE_MEETING');
});
it('does not allow guest, sales or remote origin to manage the bot',async()=>{
  expect((await request(app).get('/api/zalo-bot')).status).toBe(401);
  expect((await request(app).get('/api/zalo-bot').set('Authorization',sales)).status).toBe(403);
  expect((await request(app).get('/api/zalo-bot').set('Authorization',auth).set('Origin','https://elsewhere.invalid')).status).toBe(403);
});
it('fails closed for incorrect tokens and never exposes the token in errors',async()=>{
  const token='sample-invalid-key-12345';
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('bad '+token)));
  await expect(callBot(token,'getMe',{})).rejects.toThrow('Không kết nối');
  const res=await request(app).post('/api/zalo-bot/connect').set('Authorization',auth).send({token});
  expect(res.status).toBe(400);expect(res.text).not.toContain(token);
});
it.runIf(process.platform==='win32')('round trips a dummy token using Windows protection',()=>{
  const encrypted=protectBotData('unit-test-only');
  expect(encrypted).not.toContain('unit-test-only');
  expect(protectBotData(encrypted,true)).toBe('unit-test-only');
},15000);
it('pairs one private chat, keeps demo local and requires one-time confirmation for live sends',async()=>{
  const sent:string[]=[];
  const token='test-only-bot-token';
  vi.stubGlobal('fetch',vi.fn(async(url:string,opts:RequestInit)=>{
    expect(url.startsWith('https://bot-api.zaloplatforms.com/')).toBe(true);
    if(url.endsWith('getUpdates'))return new Promise<Response>((_,reject)=>opts.signal?.addEventListener('abort',()=>reject(new Error('cancelled'))));
    if(url.endsWith('getMe'))return Response.json({ok:true,result:{id:'123',account_name:'Bot Test'}});
    sent.push(String(opts.body));return Response.json({ok:true,result:{message_id:'id'+sent.length}});
  }));
  const db=dbManager.getDb('LIVE'),bot=getBot(db);
  const res=await request(app).post('/api/zalo-bot/connect').set('Authorization',auth).send({token});
  expect(res.status).toBe(200);expect(res.text).not.toContain(token);
  const event=(text:string,id='1',chat_type='PRIVATE',user='owner')=>({event_name:'message.text.received',message:{
    text,message_id:id,date:Date.now(),chat:{id:'chat',chat_type},from:{id:user,is_bot:false,display_name:'Tester'}}});
  await bot.handle(event(res.body.code,'a','GROUP'));await bot.handle(event('wrong','b'));
  expect(bot.status().linked).toBe(false);
  expect((await command('Gửi báo cáo qua Zalo','LIVE')).body.intent).toBe('ZALO_NOT_LINKED');
  await bot.handle(event(res.body.code));
  expect(bot.status().linked).toBe(true);expect(bot.status().code).toBe('');
  await bot.handle(event('Báo cáo','2'));await bot.daily('2026-12-20');
  expect(sent).toHaveLength(0);
  bot.options(true,true);
  await bot.handle(event('Báo cáo','3','PRIVATE','other'));
  await command('Gửi báo cáo qua Zalo');
  const pending=await command('Gửi báo cáo qua Za lo','LIVE');
  expect(pending.body.requiresConfirmation).toBe(true);expect(sent).toHaveLength(0);
  const confirm=()=>request(app).post('/api/voice/confirm').set('Authorization',auth).set('X-TechPC-Mode','LIVE').send({confirmationId:pending.body.confirmationId});
  expect((await confirm()).status).toBe(200);expect((await confirm()).status).toBe(400);
  expect(sent).toHaveLength(1);
  await bot.handle(event('Tồn kho','4'));await bot.handle(event('Tồn kho','4'));
  await bot.daily('2026-12-20');await bot.daily('2026-12-20');
  expect(sent).toHaveLength(3);
  expect(sent.every(body=>JSON.parse(body).chat_id==='chat' && body.includes('LIVE'))).toBe(true);
  bot.disconnect();expect(bot.status().verified).toBe(false);
});
