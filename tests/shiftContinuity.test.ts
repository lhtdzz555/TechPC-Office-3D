import {afterAll,beforeAll,describe,it,expect} from 'vitest';
import request from 'supertest';
import {createApp} from '../server/app';
import {dbManager} from '../server/db/connection';
import {selectMeetingAttendees} from '../server/services/meetingEventService';
import {acceptsGuests,guestLocation,VisitQueue} from '../src/office/simulation/visits';
import {createInitialCustomerJourney,discardJourney,stepCustomerJourney} from '../src/office/simulation/customerJourney';
import {DEFAULT_HOLIDAYS,DEFAULT_SCHEDULE_SLOTS,evaluateIctClock} from '../shared/workingTime';
import type {CustomerProfile} from '../shared/types';
import {useOffice3DStore} from '../src/stores/useOffice3DStore';

const profiles=Array.from({length:8},(_,id)=>({id,code:'KH-'+id,budget:15e6,status:'ACTIVE'} as CustomerProfile));
const clock=(hm:string,date='2026-12-18')=>evaluateIctClock(new Date(date+'T'+hm+':00+07:00'),
  {workDaysOfWeek:[1,2,3,4,5,6],holidays:DEFAULT_HOLIDAYS,scheduleSlots:DEFAULT_SCHEDULE_SLOTS});

describe('Guest admission and continuity',()=>{
  for(const [hm,open] of [['07:15',false],['07:40',false],['08:05',false],['08:14',false],
    ['08:15',true],['10:05',true],['12:15',false],['13:00',true],['17:14',true],
    ['17:15',false],['17:40',false],['20:00',false]] as const)it('reception at '+hm,()=>{
      const slot=clock(hm).activeSlot.code;
      expect(acceptsGuests(slot,true)).toBe(open);
      expect(acceptsGuests(slot,false)).toBe(false);
    });
  it('closes on holidays and Sundays',()=>{
    for(const date of ['2026-09-02','2026-12-20'])expect(acceptsGuests(clock('09:30',date).activeSlot.code,true)).toBe(false);
  });
  it('does not reset the scene on a clock refresh during a meeting and clears it on rewind to arrival',()=>{
    const update=(hm:string)=>{
      const c=clock(hm);
      useOffice3DStore.getState().setLiveClock({...c,slotCode:c.activeSlot.code,slotLabel:c.activeSlot.label,
        clockMode:'SIMULATED',isWorkingHours:true,isWorkday:true});
    };
    update('09:15');
    const key=useOffice3DStore.getState().timeJumpNonce;
    useOffice3DStore.setState(s=>({cityStats:{...s.cityStats,insideCustomers:5}}));
    update('09:16');
    expect(useOffice3DStore.getState().timeJumpNonce).toBe(key);
    expect(useOffice3DStore.getState().cityStats.insideCustomers).toBe(5);
    update('07:40');
    expect(useOffice3DStore.getState().timeJumpNonce).toBeGreaterThan(key);
    expect(useOffice3DStore.getState().cityStats.insideCustomers).toBe(0);
  });
  it('preserves ordinary departures and clears old positions on a jump to night',()=>{
    const update=(hm:string)=>{
      const c=clock(hm);
      useOffice3DStore.getState().setLiveClock({...c,slotCode:c.activeSlot.code,slotLabel:c.activeSlot.label,
        clockMode:'SIMULATED',isWorkingHours:true,isWorkday:true});
      return useOffice3DStore.getState().timeJumpNonce;
    };
    const key=update('17:45');
    expect(update('17:59')).toBe(key);
    expect(update('18:00')).toBe(key);
    expect(update('20:00')).toBeGreaterThan(key);
    const again=update('17:45');
    expect(update('20:00')).toBeGreaterThan(again);
  });
  it('admits one at a time and never replaces current guests on case updates',()=>{
    const q=new VisitQueue(), tickets=new Map([[1,{code:'PC-A',stage:'SALES_CONSULTING'}]]);
    const a=createInitialCustomerJourney(profiles[1],1);
    const people=new Map([[profiles[1].code,a]]);
    expect(q.next(1,profiles,new Map(),tickets,2,true)).toEqual(profiles[1]);
    expect(q.next(.1,profiles,people,tickets,2,true)).toBeUndefined();
    tickets.set(2,{code:'PC-B',stage:'QA_TESTING'});
    expect(q.next(6,profiles,people,tickets,1,true)).toBeUndefined();
    expect(q.next(1,profiles,people,tickets,2,true)).toEqual(profiles[2]);
    expect(people.get(profiles[1].code)).toBe(a);
    expect(q.next(8,profiles,new Map(),tickets,8,false)).toBeUndefined();
  });
  it('does not immediately respawn a walk-in at the end of a visit',()=>{
    const queue=new VisitQueue();
    const walkIn=profiles[1];
    const next=(dt:number)=>queue.next(dt,[walkIn],new Map(),new Map(),2,true);
    expect(next(1)).toBe(walkIn);
    queue.departed(walkIn.code);
    expect(next(60)).toBeUndefined();
    expect(next(31)).toBe(walkIn);
  });
  it('starts every transport outside and keeps people who are leaving out of the arrivals count',()=>{
    profiles.forEach((c,i)=>{
      const j=createInitialCustomerJourney(c,i);
      try{expect(guestLocation(j)).toBe('incoming');expect(j.z).toBeGreaterThan(14);}
      finally{discardJourney(j);}
    });
    const guest=profiles[1], j=createInitialCustomerJourney(guest,1);
    for(let i=0;i<1600;i++){
      stepCustomerJourney(j,guest,.05,undefined,new Map(),undefined,false,true);
      expect(guestLocation(j)).not.toBe('inside');
    }
    expect(guestLocation(j)).toBe('away');
    stepCustomerJourney(j,guest,30);
    expect(j.state).toBe('COMPLETED');
  });
  it('walks a guest out at wrap-up even if the dossier stays open',()=>{
    const guest=profiles[1], j=createInitialCustomerJourney(guest,1);
    const tick=(close:boolean)=>stepCustomerJourney(j,guest,.05,undefined,new Map(),'SALES_CONSULTING',false,close);
    for(let i=0;i<1000;i++)tick(false);
    expect(j.serviceStop).toBe('ROOM_SALES');
    const states=new Set<string>();
    for(let i=0;i<1400;i++){tick(true);states.add(guestLocation(j));}
    expect([...states]).toEqual(['inside','outgoing','away']);
  });
});

describe('Emergency meetings on an isolated database',()=>{
  const app=createApp();
  let token='';
  beforeAll(async()=>{
    dbManager.configure({inMemory:true});
    token=(await request(app).post('/api/auth/login').send({username:'admin',password:'Admin@123'})).body.token;
  });
  afterAll(()=>dbManager.closeAll());
  const auth=()=>({Authorization:'Bearer '+token,'X-TechPC-Mode':'SIMULATION'});
  const time=(hm:string)=>request(app).put('/api/autonomous/time').set(auth())
    .send({clockMode:'SIMULATED',paused:true,jumpToIsoOrHm:'2026-12-18T'+hm+':00+07:00'}).expect(200);
  const start=()=>request(app).post('/api/autonomous/meetings').set(auth()).send({type:'EMERGENCY',
    departments:['ROOM_TECH','ROOM_WAREHOUSE','ROOM_SALES','ROOM_SALES'],durationMinutes:15});
  const state=async()=>(await request(app).get('/api/office-state').set(auth()).expect(200)).body;
  it('rejects pre-shift meetings, prevents double booking and preserves tasks, cases and customers',async()=>{
    await time('07:40');
    await start().expect(409);
    await time('09:15');
    const before=await state();
    const meeting=(await start().expect(201)).body.meeting;
    expect(new Set(meeting.attendeeCodes).size).toBe(5);
    expect(meeting.attendeeCodes).not.toContain('NV-007');
    await start().expect(409);
    const during=await state();
    expect(during.activeMeeting.code).toBe(meeting.code);
    expect(during.meetings).toHaveLength(before.meetings.length+1);
    await time('09:29');
    expect((await state()).activeMeeting.id).toBe(meeting.id);
    await time('09:30');
    const after=await state();
    expect(after.activeMeeting).toBeNull();
    for(const snapshot of [during,after]){
      expect(snapshot.employees).toEqual(before.employees);
      expect(snapshot.customers).toEqual(before.customers);
      expect(snapshot.cases).toEqual(before.cases);
    }
  });
  it('does not invite an absent chair or the last receptionist',()=>{
    const db=dbManager.getDb();
    db.exec("UPDATE employees SET status='ON_LEAVE' WHERE code IN ('NV-001','NV-004')");
    expect(selectMeetingAttendees(db,['ROOM_RECEPTION'])).toEqual(['NV-002']);
  });
});
