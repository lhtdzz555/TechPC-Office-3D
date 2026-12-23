import { Compass, Minimize2 } from 'lucide-react';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

// Maps world X [-95..+95], Z [-55..+65] into a 176x118 SVG radar
function toMapX(x: number): number {
  return Math.max(4, Math.min(172, ((x + 95) / 190) * 176));
}
function toMapY(z: number): number {
  return Math.max(4, Math.min(114, ((z + 55) / 120) * 118));
}

export function CityMiniMap() {
  const showMiniMap = useOffice3DStore((s) => s.showMiniMap);
  const setShowMiniMap = useOffice3DStore((s) => s.setShowMiniMap);
  const uiCollapsed = useOffice3DStore((s) => s.uiCollapsed);
  const presentationMode = useOffice3DStore((s) => s.presentationMode);
  const miniMap = useOffice3DStore((s) => s.miniMap);
  const cityStats = useOffice3DStore((s) => s.cityStats);
  const setCameraPreset = useOffice3DStore((s) => s.setCameraPreset);

  if (!showMiniMap || uiCollapsed || presentationMode) return null;

  const camMx = toMapX(miniMap.cameraX);
  const camMy = toMapY(miniMap.cameraZ);

  return (
    <div data-covers-scene className="mini-radar pointer-events-auto absolute bottom-28 right-4 z-20 w-48 overflow-hidden rounded-2xl border border-white/15 bg-[#0B1628]/90 text-[10px] text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1.5">
        <span className="inline-flex items-center gap-1 font-bold text-[#38BDF8]">
          <Compass className="h-3 w-3" /> Smart City Radar
        </span>
        <button
          onClick={() => setShowMiniMap(false)}
          className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
          title="Ẩn MiniMap"
        >
          <Minimize2 className="h-3 w-3" />
        </button>
      </div>

      <svg viewBox="0 0 176 118" className="block h-[118px] w-full bg-[#08101E]">
        {/* 4 Road Network Corridors */}
        <rect x="0" y={toMapY(26.5)} width="176" height="14" fill="#1E293B" />
        <rect x="0" y={toMapY(-29.5)} width="176" height="10" fill="#1E293B" />
        <rect x={toMapX(-49.5)} y="0" width="9" height="118" fill="#1E293B" />
        <rect x={toMapX(46.5)} y="0" width="9" height="118" fill="#1E293B" />

        {/* TechPC Headquarters Footprint */}
        <rect
          x={toMapX(-22)}
          y={toMapY(-14)}
          width={toMapX(22) - toMapX(-22)}
          height={toMapY(14) - toMapY(-14)}
          rx="3"
          fill="#1D4ED8"
          fillOpacity="0.45"
          stroke="#38BDF8"
          strokeWidth="1.2"
          className="cursor-pointer"
          onClick={() => setCameraPreset('OVERVIEW')}
        />
        <text
          x={toMapX(0)}
          y={toMapY(1)}
          textAnchor="middle"
          fill="#E0F2FE"
          fontSize="7"
          fontWeight="bold"
        >
          TECHPC
        </text>

        {/* Smart Parking Zone */}
        <rect
          x={toMapX(23.5)}
          y={toMapY(-15)}
          width={toMapX(42.5) - toMapX(23.5)}
          height={toMapY(22.8) - toMapY(-15)}
          rx="2"
          fill="#0F766E"
          fillOpacity="0.4"
          stroke="#2DD4BF"
          strokeWidth="0.9"
          className="cursor-pointer"
          onClick={() => setCameraPreset('PARKING')}
        />
        <text x={toMapX(33)} y={toMapY(4)} textAnchor="middle" fill="#99F6E4" fontSize="6.5" fontWeight="bold">
          P
        </text>

        {/* Live Moving Vehicles */}
        {miniMap.vehicles.map((v) => (
          <circle
            key={v.id}
            cx={toMapX(v.x)}
            cy={toMapY(v.z)}
            r="2"
            fill="#38BDF8"
          />
        ))}

        {/* Live Customers */}
        {miniMap.customers.map((c) => (
          <circle
            key={c.code}
            cx={toMapX(c.x)}
            cy={toMapY(c.z)}
            r="2.4"
            fill="#FBBF24"
          />
        ))}

        {/* Active Camera Beacon */}
        <circle cx={camMx} cy={camMy} r="3.4" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1" />
      </svg>

      <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1 text-[9.5px] text-slate-300">
        <span>Xe: <b className="text-cyan-300">{cityStats.activeVehicles}</b></span>
        <span>Trong VP: <b className="text-amber-300">{cityStats.insideCustomers}</b></span>
        <span>Đỗ trống: <b className="text-emerald-400">{cityStats.freeCarSpots}</b></span>
      </div>
    </div>
  );
}
