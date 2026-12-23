import {apiRequest} from '@/api/client';

import type {OfficeFrame} from '@shared/officeFrame';
import {useAppStore} from './useAppStore';
import type {AppMode} from '@shared/types';
let source:AppMode|undefined;
let latest:OfficeFrame|undefined;
export function rememberOfficeFrame(frame:OfficeFrame,mode:AppMode){source=mode;latest=frame;}
export function clearOfficeFrame(){latest=undefined;}
export async function publishOfficeFrame(){
  const snapshot=latest;
  if(source!==useAppStore.getState().mode || !snapshot || Date.now()-snapshot.updatedAt>3000)return;
  await apiRequest('/api/autonomous/snapshot',{method:'PUT',body:JSON.stringify({snapshot})});
}
