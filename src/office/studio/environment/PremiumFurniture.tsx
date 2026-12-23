import React from 'react';
import * as THREE from 'three';
import { GltfAsset } from '@/three/assets/GltfAsset';
import { useOffice3DStore } from '@/stores/useOffice3DStore';
import { useErpStore } from '@/stores/useErpStore';

function makeNameplateTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141B29';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#FDE68A';
    ctx.font = 'bold 30px "Be Vietnam Pro", Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 54);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = 'bold 20px "Be Vietnam Pro", Inter, sans-serif';
    ctx.fillText(subtitle, 256, 94);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-Resolution 3D CanvasTexture Sales KPI Display (Replaces overflowing DOM <Html> tag so
 * it stays 100% flush inside the Sales Room wall at every zoom & top-down camera angle!).
 */
function makeSalesKpiScreenTexture(
  revenueStr: string,
  ordersCount: number,
  pendingQuotes: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#071326');
    grad.addColorStop(1, '#12294D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 24px "Be Vietnam Pro", Inter, sans-serif';
    ctx.fillText('TECHPC • BẢNG KPI KINH DOANH LIVE', 26, 48);

    // 3 Metric Cards
    const boxes = [
      { label: 'DOANH THU', val: revenueStr, color: '#4ADE80', x: 24 },
      { label: 'ĐƠN HÀNG', val: String(ordersCount), color: '#FBBF24', x: 184 },
      { label: 'CHỜ DUYỆT', val: String(pendingQuotes), color: '#38BDF8', x: 344 },
    ];
    for (const b of boxes) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(b.x, 72, 144, 96);
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 15px "Be Vietnam Pro", Inter, sans-serif';
      ctx.fillText(b.label, b.x + 14, 102);
      ctx.fillStyle = b.color;
      ctx.font = 'bold 30px "Be Vietnam Pro", Inter, sans-serif';
      ctx.fillText(b.val, b.x + 14, 144);
    }

    // Mini Sparkline Bar at Bottom
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(32, 218);
    ctx.lineTo(130, 202);
    ctx.lineTo(230, 208);
    ctx.lineTo(345, 188);
    ctx.lineTo(476, 178);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function PremiumFurniture() {
  const showInterior = useOffice3DStore((s) => s.showInterior);
  const quality = useOffice3DStore((s) => s.quality);
  const overview = useErpStore((s) => s.overview);

  const revenueStr = overview
    ? `${(overview.kpis.revenue / 1_000_000).toFixed(0)} Tr`
    : '1.250 Tr';
  const ordersCount = overview?.kpis.orders ?? 12;
  const pendingQuotes = overview?.kpis.pendingQuotations ?? 2;

  const dirPlaqueTex = React.useMemo(
    () => makeNameplateTexture('LƯU HOÀNG THÁI', 'GIÁM ĐỐC ĐIỀU HÀNH • CEO'),
    [],
  );
  const vdPlaqueTex = React.useMemo(
    () => makeNameplateTexture('TẠ QUANG SƠN', 'PHÓ GIÁM ĐỐC • COO'),
    [],
  );
  const salesKpiTex = React.useMemo(
    () => makeSalesKpiScreenTexture(revenueStr, ordersCount, pendingQuotes),
    [revenueStr, ordersCount, pendingQuotes],
  );

  React.useEffect(() => {
    return () => {
      dirPlaqueTex.dispose();
      vdPlaqueTex.dispose();
    };
  }, [dirPlaqueTex, vdPlaqueTex]);

  React.useEffect(() => () => salesKpiTex.dispose(), [salesKpiTex]);

  if (!showInterior) return null;

  const stockRatio = overview
    ? Math.max(
        0.35,
        Math.min(
          1,
          (overview.kpis.componentsTotal - overview.kpis.outOfStockCount) /
            Math.max(1, overview.kpis.componentsTotal),
        ),
      )
    : 0.9;

  return (
    <group>
      {/* ========================================================================
          1. SẢNH LỄ TÂN LUXURY DETAILS (Aligned cleanly with ReceptionMonument, zero protruding rug!)
         ======================================================================== */}
      <group>
        {/* Champagne Gold Rim & Counter Devices on Reception Desk (0, 1.12, 1.85) */}
        <mesh position={[0, 1.07, 2.33]}>
          <boxGeometry args={[3.25, 0.03, 0.03]} />
          <meshStandardMaterial color="#E5C158" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[0.38, 1.14, 1.88]}>
          <boxGeometry args={[0.18, 0.07, 0.15]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} />
        </mesh>
        <mesh position={[0.74, 1.18, 2.02]}>
          <cylinderGeometry args={[0.026, 0.045, 0.16, 8]} />
          <meshStandardMaterial color="#06B6D4" metalness={0.5} />
        </mesh>
        {/* Tech Magazines neatly centered on Reception Lounge Coffee Table (-4.6, 0.43, 10.72) */}
        <mesh position={[-4.55, 0.435, 12.5]} rotation={[0, 0.28, 0]}>
          <boxGeometry args={[0.24, 0.018, 0.32]} />
          <meshStandardMaterial color="#2563EB" roughness={0.4} />
        </mesh>
        {/* Hot/Cold Water Dispenser Tower neatly tucked beside West Glass Gallery */}
        <group position={[-7.25, 0, 6.95]}>
          <mesh position={[0, 0.52, 0]} castShadow>
            <boxGeometry args={[0.34, 1.04, 0.34]} />
            <meshStandardMaterial color="#E2E8F0" metalness={0.45} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.34, 12]} />
            <meshPhysicalMaterial color="#38BDF8" transparent opacity={0.55} roughness={0.1} />
          </mesh>
        </group>
      </group>

      {/* ========================================================================
          2. PHÒNG GIÁM ĐỐC — LƯU HOÀNG THÁI (CC0 glTF Assets + Luxury Walnut Suite)
         ======================================================================== */}
      <group>
        <mesh position={[-7.0, 0.015, -10.85]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[5.2, 4.5]} />
          <meshStandardMaterial color="#283548" roughness={0.86} />
        </mesh>
        <mesh position={[-8.42, 0.75, -12.05]} castShadow receiveShadow>
          <boxGeometry args={[0.68, 0.07, 1.55]} />
          <meshStandardMaterial color="#4A2E1B" roughness={0.35} />
        </mesh>
        {[-7.35, -6.65, -0.75].map(x => (
          <mesh key={x} position={[x,0.851,x === -0.75 ? -11.46 : -11.32]}>
            <cylinderGeometry args={[0.026,0.049,0.12,10]} />
            <meshStandardMaterial color="#172033" />
          </mesh>
        ))}
        {[-7.35, -6.65].map((mx, idx) => (
          <mesh key={mx} position={[mx, 1.02, -11.32]} rotation={[0, idx === 0 ? 0.14 : -0.14, 0]} castShadow>
            <boxGeometry args={[0.6, 0.35, 0.03]} />
            <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.25} />
          </mesh>
        ))}
        <mesh position={[-7.0, 0.81, -11.65]}>
          <boxGeometry args={[0.36, 0.018, 0.12]} />
          <meshStandardMaterial color="#1E293B" roughness={0.4} />
        </mesh>
        <mesh position={[-6.18, 0.85, -10.98]} rotation={[-0.25, 0, 0]}>
          <boxGeometry args={[0.44, 0.11, 0.035]} />
          <meshBasicMaterial map={dirPlaqueTex} />
        </mesh>
        <mesh position={[-9.8, 0.42, -13.3]} castShadow>
          <boxGeometry args={[0.54, 0.84, 0.5]} />
          <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[-3.62, 1.72, -10.8]} rotation={[0, -Math.PI / 2, 0]}>
          <boxGeometry args={[1.55, 0.96, 0.04]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.6} roughness={0.3} />
        </mesh>

        {quality !== 'Low' ? (
          <React.Suspense fallback={null}>
            <GltfAsset
              url="/assets/3d/models/desk_lamp_arm_01/desk_lamp_arm_01_1k.gltf"
              position={[-7.95, 0.8, -11.55]}
              targetHeight={0.46}
            />

            <GltfAsset
              url="/assets/3d/models/potted_plant_02/potted_plant_02_1k.gltf"
              position={[-4.2, 0.016, -13.1]}
              targetHeight={1.2}
            />
            <GltfAsset
              url="/assets/3d/models/mantel_clock_01/mantel_clock_01_1k.gltf"
              position={[-8.42, 0.79, -12.4]}
              targetHeight={0.25}
            />

          </React.Suspense>
        ) : null}
      </group>

      {/* ========================================================================
          3. PHÒNG PHÓ GIÁM ĐỐC — TẠ QUANG SƠN
         ======================================================================== */}
      <group>
        <mesh position={[-0.75, 0.015, -10.85]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[4.1, 4.4]} />
          <meshStandardMaterial color="#283548" roughness={0.86} />
        </mesh>
        <mesh position={[-0.75, 1.01, -11.46]} castShadow>
          <boxGeometry args={[0.64, 0.35, 0.03]} />
          <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[-0.12, 0.85, -10.86]} rotation={[-0.25, 0, 0]}>
          <boxGeometry args={[0.42, 0.105, 0.035]} />
          <meshBasicMaterial map={vdPlaqueTex} />
        </mesh>
        <mesh position={[-2.75, 0.34, -9.6]} castShadow>
          <boxGeometry args={[0.74, 0.66, 1.45]} />
          <meshStandardMaterial color="#7C4A27" roughness={0.45} />
        </mesh>
      </group>

      {/* ========================================================================
          4. PHÒNG KINH DOANH — MÀN HÌNH 3D LED KPI DOANH SỐ (CanvasTexture, Zero Overflow!)
         ======================================================================== */}
      <group position={[-11.65, 1.88, -0.35]}>
        <mesh castShadow>
          <boxGeometry args={[2.65, 1.32, 0.07]} />
          <meshStandardMaterial color="#0F172A" metalness={0.75} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <planeGeometry args={[2.5, 1.2]} />
          <meshBasicMaterial map={salesKpiTex} />
        </mesh>
      </group>

      {/* ========================================================================
          6 & 7. PHÒNG KỸ THUẬT & LẮP RÁP (Thảm ESD, VOM, Linh kiện rời, Đóng gói)
         ======================================================================== */}
      <group>
        {[11.0, 13.0].map((tx) => (
          <group key={tx} position={[tx, 0.772, -11.3]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.88, 0.44]} />
              <meshStandardMaterial color="#0D9488" roughness={0.65} />
            </mesh>
            <mesh position={[0.3, 0.025, 0.08]}>
              <boxGeometry args={[0.1, 0.035, 0.16]} />
              <meshStandardMaterial color="#EAB308" roughness={0.4} />
            </mesh>
            <mesh position={[-0.12, 0.018, 0.05]}>
              <boxGeometry args={[0.26, 0.02, 0.22]} />
              <meshStandardMaterial color="#1E293B" metalness={0.6} />
            </mesh>
          </group>
        ))}

        {/* Assembly Packaging & Finished PC QC Bench */}
        <group position={[14.5, 0, 0.35]}>
          <mesh position={[0, 0.44, 0]} castShadow>
            <boxGeometry args={[1.35, 0.88, 0.72]} />
            <meshStandardMaterial color="#475569" roughness={0.5} />
          </mesh>
          <mesh position={[-0.26, 1.05, 0]} castShadow>
            <boxGeometry args={[0.46, 0.34, 0.42]} />
            <meshStandardMaterial color="#C69C6D" roughness={0.75} />
          </mesh>
          <mesh position={[0.3, 1.05, 0]} castShadow>
            <boxGeometry args={[0.46, 0.34, 0.42]} />
            <meshStandardMaterial color="#172E54" roughness={0.45} />
          </mesh>
        </group>
      </group>

      {/* ========================================================================
          8. KHO LINH KIỆN — PALLET GỖ & KIỆN HÀNG CO GIÃN THEO TỶ LỆ TỒN KHO THẬT
         ======================================================================== */}
      <group>
        <mesh position={[17.2, 0.44, -11.4]} castShadow>
          <boxGeometry args={[1.2, 0.88, 0.65]} />
          <meshStandardMaterial color="#334155" roughness={0.5} />
        </mesh>
        <group position={[19.3, 0, -9.5]}>
          <mesh position={[0, 0.07, 0]}>
            <boxGeometry args={[1.15, 0.14, 0.96]} />
            <meshStandardMaterial color="#A47551" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.14 + stockRatio * 0.42, 0]} scale={[1, stockRatio, 1]} castShadow>
            <boxGeometry args={[1.0, 0.84, 0.84]} />
            <meshStandardMaterial color="#C69C6D" roughness={0.78} />
          </mesh>
        </group>
      </group>

      {/* ========================================================================
          9. PHÒNG HỌP — CAMERA PTZ, MICRO ĐA HƯỚNG, LAPTOP & BẢNG TRẮNG
         ======================================================================== */}
      <group>
        <mesh position={[5.75, 0.9, -13.76]}>
          <boxGeometry args={[0.72, 0.1, 0.12]} />
          <meshStandardMaterial color="#0F172A" metalness={0.8} />
        </mesh>
        <group position={[8.42, 0, -13.34]} rotation={[0, -0.45, 0]}>
          <mesh position={[0, 1.35, 0]} castShadow>
            <boxGeometry args={[1.38, 1.0, 0.05]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.65, 0]}>
            <boxGeometry args={[1.28, 1.3, 0.04]} />
            <meshStandardMaterial color="#334155" metalness={0.6} />
          </mesh>
        </group>
        {[-11.65, -10.75, -9.85].map((mz, idx) => (
          <group key={mz} position={[5.75, 0.82, mz]}>
            <mesh>
              <cylinderGeometry args={[0.1, 0.11, 0.03, 12]} />
              <meshStandardMaterial color="#1E293B" metalness={0.7} />
            </mesh>
            {idx === 1 ? (
              <mesh position={[-0.44, 0.02, 0]}>
                <boxGeometry args={[0.3, 0.02, 0.21]} />
                <meshStandardMaterial color="#94A3B8" metalness={0.75} />
              </mesh>
            ) : null}
          </group>
        ))}
      </group>

      {/* ========================================================================
          10 & 11. PANTRY, LOUNGE, KẾ TOÁN & CSKH CHUYÊN BIỆT
         ======================================================================== */}
      <group>
        {/* Pantry Stainless Double-Door Refrigerator & Microwave */}
        <mesh position={[-14.75, 0.95, -4.45]} castShadow>
          <boxGeometry args={[0.88, 1.9, 0.72]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.65} roughness={0.25} />
        </mesh>
        <mesh position={[-10.2, 1.18, -4.45]} castShadow>
          <boxGeometry args={[0.52, 0.32, 0.4]} />
          <meshStandardMaterial color="#0F172A" metalness={0.5} roughness={0.3} />
        </mesh>
        {/* Staff Lounge Wall-Mounted 4K Entertainment TV */}
        <mesh position={[-21.86, 1.65, 3.5]} rotation={[0, Math.PI / 2, 0]}>
          <boxGeometry args={[1.85, 1.05, 0.06]} />
          <meshStandardMaterial color="#0F172A" emissive="#1E3A8A" emissiveIntensity={0.45} />
        </mesh>
        {/* Accounting Fireproof Safe */}
        <mesh position={[-21.35, 0.55, -13.2]} castShadow>
          <boxGeometry args={[0.66, 1.1, 0.56]} />
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
        </mesh>
        {/* CSKH Handover Packaging & Gift Credenza */}
        <mesh position={[-9.2, 0.42, 12.9]} castShadow>
          <boxGeometry args={[1.6, 0.84, 0.56]} />
          <meshStandardMaterial color="#172E54" roughness={0.42} />
        </mesh>
      </group>
    </group>
  );
}
