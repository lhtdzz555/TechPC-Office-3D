import {useErpStore} from '@/stores/useErpStore';
import {useAppStore} from '@/stores/useAppStore';
import {useOffice3DStore} from '@/stores/useOffice3DStore';
import {dayStops} from './dayStops';
// Demo controls only the simulation clock. Each write must still own the previous revision.
export async function playWorkday(signal:AbortSignal,show:(message:string)=>void){
  const state=useErpStore.getState();
  const initial=state.workingTime;
  const simulation=()=>useAppStore.getState().mode==='SIMULATION';
  if(!simulation()||state.activeMeeting||!initial?.clock.isWorkDay)return;
  const camera=useOffice3DStore.getState();
  const steps=dayStops(initial.config.scheduleSlots);
  let revision=initial.config.updatedAt;
  for(const [index,step] of steps.entries()){
    if(signal.aborted)break;
    if(!simulation()||useErpStore.getState().activeMeeting)return;
    const result=await state.updateWorkingTime({clockMode:'SIMULATED',expectedClock:revision,
      jumpToIsoOrHm:step.hm,paused:false,speedMultiplier:10});
    if(!result||!simulation())return;
    revision=result.config.updatedAt;
    if(signal.aborted)break;
    camera.setCameraPreset(step.camera,step.dept);
    show((index+1)+'/'+steps.length+' · '+step.hm+' · '+step.label);
    await new Promise<void>(resolve=>{
      const done=()=>{window.clearTimeout(timer);signal.removeEventListener('abort',done);resolve();};
      const timer=window.setTimeout(done,step.seconds*1000);
      signal.addEventListener('abort',done,{once:true});
    });
  }
  if(!simulation()||useErpStore.getState().activeMeeting)return;
  const restored=await state.updateWorkingTime({clockMode:initial.config.clockMode,expectedClock:revision,
    jumpToIsoOrHm:initial.clock.isoString,speedMultiplier:initial.config.speedMultiplier,paused:initial.config.isPaused});
  if(restored)camera.setCameraPreset(camera.cameraMode,camera.targetDepartment);
}
