import {afterEach,expect,it,vi} from 'vitest';
import {apiRequest,bindApiGetters} from '../src/api/client';
import type {AppMode} from '../shared/types';

afterEach(()=>{
  vi.unstubAllGlobals();
  bindApiGetters(()=>null,()=>'SIMULATION');
});
const write=()=>apiRequest('/api/cases/12/advance',{method:'POST',body:'{"expectedStage":"RECEPTION_CHECKIN"}'});
it('collapses concurrent double clicks and releases the lock when the request completes',async()=>{
  const call=vi.fn(async()=>Response.json({ok:true}));
  vi.stubGlobal('fetch',call);
  const [a,b]=await Promise.all([write(),write()]);
  expect(a).toEqual({ok:true});
  expect(a).toEqual(b);
  expect(call).toHaveBeenCalledTimes(1);
  await write();
  expect(call).toHaveBeenCalledTimes(2);
});
it('releases the lock on a failed write so the next attempt works',async()=>{
  const call=vi.fn(async()=>Response.json({ok:true})).mockResolvedValueOnce(Response.json({error:'error'},{status:409}));
  vi.stubGlobal('fetch',call);
  await expect(write()).rejects.toMatchObject({status:409});
  await expect(write()).resolves.toEqual({ok:true});
});
it('isolates in-flight requests by mode and rejects a stale response after switching',async()=>{
  let mode:AppMode='SIMULATION';
  bindApiGetters(()=>'test',()=>mode);
  const call=vi.fn(async()=>Response.json({ok:true}));
  vi.stubGlobal('fetch',call);
  const simulation=write();
  mode='LIVE';
  const live=write();
  await expect(simulation).rejects.toMatchObject({status:409});
  await expect(live).resolves.toEqual({ok:true});
  expect(call).toHaveBeenCalledTimes(2);
});
