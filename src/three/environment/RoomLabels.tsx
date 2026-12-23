import { Html } from '@react-three/drei';
import { ROOM_SPECS } from '../config/officeLayout';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

export function RoomLabels() {
  const showLabels = useOffice3DStore((s) => s.showLabels);
  const targetDepartment = useOffice3DStore((s) => s.targetDepartment);
  const setCameraPreset = useOffice3DStore((s) => s.setCameraPreset);

  const mode = useOffice3DStore(s => s.cameraMode);
  const roofVisible=useOffice3DStore(s=>s.roofVisible);
  if (roofVisible || !showLabels || !['ROOM','TOP_DOWN','OVERVIEW','RECEPTION','SHOWROOM','FREE_CAM','CITY_OVERVIEW','FOLLOW','FOLLOW_CUSTOMER'].includes(mode)) return null;

  return (
    <group>
      {ROOM_SPECS.map((room) => {
        const isActive = targetDepartment === room.id;
        if (mode==='ROOM' && targetDepartment && !isActive) return null;
        const isShowroom = room.id === 'ROOM_SHOWROOM';
        const y = isActive ? 3.3 : 2.75;
        const z = isActive ? room.zMin + 0.6 : room.labelPos[2];
        return (
          <Html
            key={room.id}
            position={[room.labelPos[0], y, z]}
            center
            zIndexRange={[15, 0]}
            style={{ pointerEvents: 'auto' }}
          >
            <button
              data-office-caption="3"
              type="button"
              onClick={() => setCameraPreset('ROOM', room.id)}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight shadow-lg backdrop-blur-md transition-transform hover:scale-105 ${
                isActive
                  ? 'border-[#38BDF8] bg-[#2563EB]/95 text-white'
                  : isShowroom
                    ? 'border-[#38BDF8]/80 bg-[#141C2B]/90 text-white hover:bg-[#1E324D]'
                    : 'border-amber-200/30 bg-[#141C2B]/90 text-white hover:bg-[#262E3D]'
              }`}
            >
              <span>{room.shortLabel}</span>
              {isShowroom ? <span className="text-[9px] text-[#38BDF8]">›</span> : null}
            </button>
          </Html>
        );
      })}
    </group>
  );
}
