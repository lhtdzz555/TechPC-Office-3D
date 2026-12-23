import {payday} from '@/office/simulation/payday';
import { ZaloBotPage } from '@/pages/ZaloBotPage';
import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { DepartmentId } from '@shared/types';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppStore } from '@/stores/useAppStore';
import { resetSimulationView, useErpStore } from '@/stores/useErpStore';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ConfirmDialog, ToastContainer } from '@/components/ui';
import { VoiceAssistantDrawer } from '@/components/assistant/VoiceAssistantDrawer';

// Lazy-load 3D page so Dashboard never downloads Three.js/R3F bundles
const Office3DPage = React.lazy(() => import('@/pages/Office3DPage'));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const { pathname } = useLocation();
  if (!token) return <Navigate to="/login" state={{ from: pathname }} replace />;
  return <>{children}</>;
}

function RealtimeSseBridge() {
  const token = useAuthStore((s) => s.token);
  const mode = useAppStore((s) => s.mode);
  const bumpRefresh = useErpStore((s) => s.bumpRefresh);
  React.useEffect(()=>{
    function syncMode(event:StorageEvent){
      if(event.key==='techpc_mode' && (event.newValue==='LIVE'||event.newValue==='SIMULATION') &&
        event.newValue===localStorage.getItem(event.key) && event.newValue!==useAppStore.getState().mode){
        useAppStore.getState().setMode(event.newValue);
      }
      if(event.key==='techpc_auth_v1' && !event.newValue && !localStorage.getItem(event.key)){
        useAuthStore.getState().logout();
      }
    }
    window.addEventListener('storage',syncMode);
    return ()=>window.removeEventListener('storage',syncMode);
  },[]);

  React.useEffect(() => {
    if (!token) return;
    const url = `/api/events?token=${encodeURIComponent(token)}&mode=${mode}`;
    const es = new EventSource(url);
    let timer:number | undefined;
    const onAnyEvent = () => {
      if(timer!==undefined)return;
      timer=window.setTimeout(()=>{timer=undefined;bumpRefresh();},100);
    };
    const resume=()=>{if(!document.hidden)onAnyEvent();};
    const fallback=window.setInterval(()=>{
      if(es.readyState!==EventSource.OPEN)resume();
    },8000);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',resume);
    es.addEventListener('open',onAnyEvent);
    es.addEventListener('OFFICE_FRAME',()=>{
      // Only refresh the dashboard. Never feed a new scene frame back into the scene.
      if(mode===useAppStore.getState().mode && !document.hidden && location.pathname==='/dashboard'
        && !useErpStore.getState().overviewLoading && useAppStore.getState().activeGroup==='overview'){
        void useErpStore.getState().fetchOverview();
      }
    });
    es.addEventListener('PAYROLL_UPDATED',(ev:MessageEvent)=>{
      if(mode!=='SIMULATION'||mode!==useAppStore.getState().mode)return;
      const event=JSON.parse(ev.data) as {month?:string;status?:string;stage?:string};
      if(event.month)payday.announce(event.month,event.status??event.stage??'');
    });
    es.addEventListener('SIM_RESET',()=>{
      payday.reset();
      if(mode==='SIMULATION' && mode===useAppStore.getState().mode){
        resetSimulationView();
        useAppStore.getState().closeConfirm();
      }
    });
    const types = [
      'SYNC_ALL',
      'CASE_UPDATED',
      'EMPLOYEE_UPDATED',
      'INVENTORY_UPDATED',
      'QUOTATION_UPDATED',
      'ORDER_UPDATED',
      'PAYROLL_UPDATED',
      'ZALO_EVENT',
      'SIM_RESET',
      'WORK_TIME_UPDATED',
      'WORKING_TIME_UPDATED',
      'MEETING_UPDATED',
      'MEETING_CONVENED',
      'MEETING_COMPLETED',
      'EVENTS_UPDATED',
      'ENTERPRISE_EVENT',
      'ATTENDANCE_UPDATED',
    ];
    for (const t of types) {
      es.addEventListener(t, onAnyEvent);
    }

    es.addEventListener('CAMERA_FOCUS', (ev: MessageEvent) => {
      try {
        const payload = JSON.parse(ev.data) as { departmentId?: DepartmentId };
        if (payload.departmentId) {
          useOffice3DStore.getState().setCameraPreset('ROOM', payload.departmentId);
        }
      } catch {
        // Ignore malformed SSE camera payload
      }
    });

    es.addEventListener('CAMERA_PRESET', (ev: MessageEvent) => {
      try {
        const payload = JSON.parse(ev.data) as { preset?: string };
        if (payload.preset) {
          useOffice3DStore.getState().applyExternalCameraPreset(payload.preset);
        }
      } catch {
        // Ignore malformed SSE camera payload
      }
    });

    return () => {
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('online',resume);
      window.clearInterval(fallback);
      window.clearTimeout(timer);
      payday.reset();
      es.close();
    };
  }, [token, mode, bumpRefresh]);

  return null;
}

// Preserve visits, seats and routes on a round trip to the dashboard. Do not
// start WebGL on dashboard-only sessions or render frames behind the dashboard.
function Workspace(){
  const {pathname}=useLocation();
  const token=useAuthStore(s=>s.token);
  const mode=useAppStore(s=>s.mode);
  const reset=useErpStore(s=>s.resetId);
  return <React.Fragment key={JSON.stringify([mode,reset,token])}>
    <VoiceAssistantDrawer />
    <OfficeSession visible={pathname==='/office-3d' && !!token}/>
    <Routes>
      <Route path="/bang-luong" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/bao-cao" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/zalo" element={<ProtectedRoute><ZaloBotPage /></ProtectedRoute>} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/office-3d" element={<ProtectedRoute><></></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  </React.Fragment>;
}

function OfficeSession({visible}:{visible:boolean}){
  const [visited,setVisited]=React.useState(false);
  React.useEffect(()=>{if(visible)setVisited(true);},[visible]);
  if(!visible && !visited)return null;
  return <div hidden={!visible}>
    <Suspense fallback={<div className="grid h-screen place-items-center bg-[#0B1524] text-white">Đang tải Văn phòng 3D…</div>}>
      <Office3DPage active={visible}/>
    </Suspense>
  </div>;
}

export function App() {
  const restore = useAuthStore((s) => s.restore);

  React.useEffect(() => {
    void restore();
  }, [restore]);

  return (
    <BrowserRouter>
      <RealtimeSseBridge />
      <ToastContainer />
      <ConfirmDialog />
      <Workspace />
    </BrowserRouter>
  );
}

export default App;
