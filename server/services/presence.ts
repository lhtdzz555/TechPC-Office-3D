import type {DatabaseSync} from 'node:sqlite';
import type {AppMode} from '../../shared/types.js';
import {validFrame,type OfficeFrame} from '../../shared/officeFrame.js';
import {getWorkingTimeState,loadSimulationSnapshot,saveSimulationSnapshot} from './workingTimeService.js';
import {getActiveMeeting} from './meetingEventService.js';
import {sseHub} from './sseHub.js';

// Live scene counts are transient. They must never create attendance or payroll records.
const liveFrames = new WeakMap<DatabaseSync,OfficeFrame>();
export function lastFrame(db:DatabaseSync,mode:AppMode){
  return mode==='LIVE'?liveFrames.get(db)??null:loadSimulationSnapshot(db);
}
export function currentFrame(db:DatabaseSync,mode:AppMode,time=getWorkingTimeState(db,mode),
  meeting=getActiveMeeting(db)?.code??null,frame:unknown=lastFrame(db,mode)){
  if(!frame)return null;
  const count=db.prepare('SELECT (SELECT COUNT(*) FROM employees) AS staff,(SELECT COUNT(*) FROM customers) AS customers').get()!;
  if(!validFrame(frame,Number(count.staff),Number(count.customers)))return null;
  return frame.dateKey===time.clock.dateKey && frame.slotCode===time.clock.activeSlot.code &&
    frame.meetingCode===meeting && frame.clockRevision===time.config.updatedAt &&
    Math.abs(Date.now()-frame.updatedAt)<30000 ? frame : null;
}
export function receiveFrame(db:DatabaseSync,mode:AppMode,snapshot:unknown){
  const time=getWorkingTimeState(db,mode),meeting=getActiveMeeting(db)?.code??null;
  const frame=currentFrame(db,mode,time,meeting,snapshot);
  if(!frame || frame.updatedAt>Date.now()+1000)return false;
  const prev=currentFrame(db,mode,time,meeting);
  if(prev && prev.updatedAt>=frame.updatedAt)return false;
  if(mode==='LIVE')liveFrames.set(db,frame);
  else saveSimulationSnapshot(db,frame);
  sseHub.emit(mode,'OFFICE_FRAME',{updatedAt:frame.updatedAt});
  return true;
}
