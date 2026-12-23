import { deskCodes, deskFor, meetingChairs } from '@shared/officeStations';
import React from 'react';
import * as THREE from 'three';
import type { OfficeMaterialLibrary } from '../materials/sharedAssets';
import { PottedPlant } from './ReceptionMonument';

/**
 * Refined Executive & Technical Workstation:
 * When rotY = Math.PI (the standard North-facing employee setup):
 * - Desk center is at (x, 0, z)
 * - Ergonomic chair is at (x, 0, z - 0.64), facing +Z toward the monitor at (x, 1.0, z + 0.16)
 * - Optional guest chair is at (x, 0, z + 0.78), facing -Z toward the employee.
 */
function Workstation({
  position,
  rotY = 0,
  materials,
  dualMonitor = false,
  withGuestChair = false,
  deskColor = 'oak',
}: {
  position: [number, number, number];
  rotY?: number;
  materials: OfficeMaterialLibrary;
  dualMonitor?: boolean;
  withGuestChair?: boolean;
  deskColor?: 'oak' | 'walnut' | 'white';
}) {
  const topMat =
    deskColor === 'walnut'
      ? materials.woodWalnut
      : deskColor === 'white'
        ? materials.wallWhite
        : materials.woodOak;

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Beveled Desktop Slab */}
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.52, 0.055, 0.74]} />
        <primitive object={topMat} attach="material" />
      </mesh>
      {/* Privacy Modesty Front Panel */}
      <mesh position={[0, 0.52, -0.32]} castShadow>
        <boxGeometry args={[1.38, 0.38, 0.03]} />
        <primitive object={topMat} attach="material" />
      </mesh>
      {/* Steel Loop Legs + Under-Desk Drawer Pedestal */}
      <mesh position={[-0.7, 0.365, 0]} castShadow>
        <boxGeometry args={[0.055, 0.73, 0.68]} />
        <primitive object={materials.steelDark} attach="material" />
      </mesh>
      <mesh position={[0.7, 0.365, 0]} castShadow>
        <boxGeometry args={[0.055, 0.73, 0.68]} />
        <primitive object={materials.steelDark} attach="material" />
      </mesh>
      <mesh position={[0.48, 0.38, 0.02]} castShadow>
        <boxGeometry args={[0.36, 0.66, 0.58]} />
        <primitive object={materials.wallTrimDark} attach="material" />
      </mesh>

      {/* Slim-Bezel Monitors + Keyboard & Mouse Pad */}
      {dualMonitor ? (
        <>
          <group position={[-0.31, 1.0, -0.16]} rotation={[0, 0.14, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.56, 0.33, 0.03]} />
              <primitive object={materials.glassMullionBlack} attach="material" />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <planeGeometry args={[0.51, 0.28]} />
              <primitive object={materials.monitorScreenMat} attach="material" />
            </mesh>
          </group>
          <group position={[0.31, 1.0, -0.16]} rotation={[0, -0.14, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.56, 0.33, 0.03]} />
              <primitive object={materials.glassMullionBlack} attach="material" />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <planeGeometry args={[0.51, 0.28]} />
              <primitive object={materials.monitorScreenMat} attach="material" />
            </mesh>
          </group>
        </>
      ) : (
        <group position={[0, 1.0, -0.16]}>
          <mesh castShadow>
            <boxGeometry args={[0.64, 0.36, 0.03]} />
            <primitive object={materials.glassMullionBlack} attach="material" />
          </mesh>
          <mesh position={[0, 0, 0.018]}>
            <planeGeometry args={[0.59, 0.31]} />
            <primitive object={materials.monitorScreenMat} attach="material" />
          </mesh>
        </group>
      )}
      {dualMonitor && <mesh position={[0, 0.94, -0.2]}>
        <boxGeometry args={[0.74, 0.04, 0.06]} />
        <primitive object={materials.steelDark} attach="material" />
      </mesh>}
      {/* Monitor Arm Post & Desk Mat + Keyboard */}
      <mesh position={[0, 0.84, -0.2]}>
        <cylinderGeometry args={[0.028, 0.035, 0.18, 10]} />
        <primitive object={materials.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 0.772, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.62, 0.26]} />
        <primitive object={materials.leatherDark} attach="material" />
      </mesh>
      <mesh position={[-0.05, 0.782, 0.12]}>
        <boxGeometry args={[0.34, 0.016, 0.12]} />
        <primitive object={materials.glassMullionBlack} attach="material" />
      </mesh>

      {/* Sculpted Ergonomic Swivel Chair with Armrests & 5-Star Base */}
      <group position={[0, 0, 0.64]}>
        <mesh position={[0, 0.45, 0]} castShadow>
          <boxGeometry args={[0.48, 0.07, 0.46]} />
          <primitive object={materials.leatherDark} attach="material" />
        </mesh>
        <mesh position={[0, 0.79, 0.21]} castShadow>
          <boxGeometry args={[0.45, 0.6, 0.065]} />
          <primitive object={materials.leatherDark} attach="material" />
        </mesh>
        {[-0.25, 0.25].map((ax) => (
          <mesh key={ax} position={[ax, 0.61, 0.02]}>
            <boxGeometry args={[0.04, 0.04, 0.28]} />
            <primitive object={materials.steelDark} attach="material" />
          </mesh>
        ))}
        <mesh position={[0, 0.23, 0]}>
          <cylinderGeometry args={[0.035, 0.04, 0.42, 10]} />
          <primitive object={materials.steelDark} attach="material" />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.24, 0.25, 0.035, 5]} />
          <primitive object={materials.glassMullionBlack} attach="material" />
        </mesh>
      </group>

      {/* Optional Guest Consultation Chair across Desk */}
      {withGuestChair ? (
        <group position={[0, 0, -0.78]}>
          <mesh position={[0, 0.44, 0]} castShadow>
            <boxGeometry args={[0.48, 0.07, 0.46]} />
            <primitive object={materials.fabricBeige} attach="material" />
          </mesh>
          <mesh position={[0, 0.73, -0.21]} castShadow>
            <boxGeometry args={[0.46, 0.5, 0.06]} />
            <primitive object={materials.fabricBeige} attach="material" />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.035, 0.2, 0.42, 10]} />
            <primitive object={materials.steelDark} attach="material" />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}

function GamingPcTower({
  position,
  materials,
  accentHex = '#06B6D4',
}: {
  position: [number, number, number];
  materials: OfficeMaterialLibrary;
  accentHex?: string;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.24, 0]} castShadow>
        <boxGeometry args={[0.23, 0.48, 0.45]} />
        <primitive object={materials.leatherDark} attach="material" />
      </mesh>
      <mesh position={[0.12, 0.24, 0]}>
        <boxGeometry args={[0.012, 0.42, 0.4]} />
        <primitive object={materials.glassPanel} attach="material" />
      </mesh>
      {[0.12, 0.24, 0.36].map((y, idx) => (
        <mesh key={idx} position={[0, y, 0.23]}>
          <torusGeometry args={[0.045, 0.01, 8, 16]} />
          <meshStandardMaterial color={accentHex} emissive={accentHex} emissiveIntensity={1.8} />
        </mesh>
      ))}
    </group>
  );
}

function BacklitDisplayCabinet({
  position,
  width,
  materials,
  withTrophies = false,
}: {
  position: [number, number, number];
  width: number;
  materials: OfficeMaterialLibrary;
  withTrophies?: boolean;
}) {
  const bays = Math.max(3, Math.round(width / 1.25));
  return (
    <group position={position}>
      <mesh position={[0, 1.32, 0]} castShadow>
        <boxGeometry args={[width, 2.64, 0.4]} />
        <primitive object={materials.woodWalnut} attach="material" />
      </mesh>
      {Array.from({ length: bays }).map((_, idx) => {
        const bx = -width / 2 + ((idx + 0.5) / bays) * width;
        return (
          <group key={idx} position={[bx, 1.42, 0.19]}>
            <mesh position={[0, 0.46, 0]}>
              <boxGeometry args={[width / bays - 0.16, 0.035, 0.035]} />
              <primitive object={materials.goldEmissiveTrim} attach="material" />
            </mesh>
            <mesh position={[0, -0.24, 0]}>
              <boxGeometry args={[width / bays - 0.16, 0.035, 0.035]} />
              <primitive object={materials.goldEmissiveTrim} attach="material" />
            </mesh>
            {withTrophies ? (
              <mesh position={[0, 0.12, 0.02]}>
                <cylinderGeometry args={[0.075, 0.045, 0.22, 10]} />
                <primitive object={materials.brassMetal} attach="material" />
              </mesh>
            ) : (
              <mesh position={[0, 0.1, 0.02]}>
                <boxGeometry args={[0.34, 0.24, 0.12]} />
                <primitive object={materials.fabricBeige} attach="material" />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

function ConferenceChair({
  position,
  rotY,
  materials,
}: {
  position: [number, number, number];
  rotY: number;
  materials: OfficeMaterialLibrary;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.48, 0.075, 0.46]} />
        <primitive object={materials.cognacLeather} attach="material" />
      </mesh>
      <mesh position={[0, 0.79, -0.2]} castShadow>
        <boxGeometry args={[0.45, 0.62, 0.07]} />
        <primitive object={materials.cognacLeather} attach="material" />
      </mesh>
      <mesh position={[0, 0.23, 0]}>
        <cylinderGeometry args={[0.035, 0.22, 0.42, 10]} />
        <primitive object={materials.steelDark} attach="material" />
      </mesh>
    </group>
  );
}

export function RoomInteriors({
  materials,
}: {
  materials: OfficeMaterialLibrary;
}) {
  // Warehouse InstancedMesh Cardboard Boxes (78 boxes neatly aligned on racks)
  const boxRef = React.useRef<THREE.InstancedMesh>(null);
  const boxCount = 78;

  React.useLayoutEffect(() => {
    if (!boxRef.current) return;
    const dummy = new THREE.Object3D();
    let idx = 0;

    const backX = [17.0, 18.6, 20.2];
    for (const x of backX) {
      for (let level = 0; level < 3; level++) {
        for (let slot = 0; slot < 4; slot++) {
          if (idx >= boxCount) break;
          dummy.position.set(
            x - 0.34 + (slot % 2) * 0.44,
            0.409 + level * 0.68,
            -13.25 - 0.16 + Math.floor(slot / 2) * 0.36,
          );
          dummy.scale.set(0.95, 0.9, 0.85);
          dummy.updateMatrix();
          boxRef.current.setMatrixAt(idx++, dummy.matrix);
        }
      }
    }

    const eastZ = [-11.3, -9.3, -7.3];
    for (const z of eastZ) {
      for (let level = 0; level < 3; level++) {
        for (let slot = 0; slot < 4; slot++) {
          if (idx >= boxCount) break;
          dummy.position.set(
            21.15 - 0.16 + (slot % 2) * 0.34,
            0.409 + level * 0.68,
            z - 0.34 + Math.floor(slot / 2) * 0.44,
          );
          dummy.scale.set(0.85, 0.9, 0.95);
          dummy.updateMatrix();
          boxRef.current.setMatrixAt(idx++, dummy.matrix);
        }
      }
    }

    while (idx < boxCount) {
      dummy.position.set(17.88 + (idx % 3) * 0.34, 0.413 + Math.floor((idx % 6) / 3) * 0.306, -8.5);
      dummy.scale.set(0.85, 0.85, 0.85);
      dummy.updateMatrix();
      boxRef.current.setMatrixAt(idx++, dummy.matrix);
    }

    boxRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      {deskCodes.map(code => {
        const { x, z, yaw, guest, dual, white } = deskFor(code);
        return <Workstation key={code} position={[x, 0, z]} rotY={yaw} materials={materials}
          withGuestChair={guest} dualMonitor={dual} deskColor={white ? 'white' : 'oak'} />;
      })}
      {/* 2. SHOWROOM PC ARCHITECTURAL SHELL BACKDROP (Pedestals rendered cleanly in PremiumShowroom) */}
      <group>
        {/* Giant 4K Cyber-PC LED Showcase Wall on Showroom North-East Wall */}
        <mesh position={[16.48, 1.72, 1.66]}>
          <boxGeometry args={[2.55, 1.55, 0.12]} />
          <primitive object={materials.glassMullionBlack} attach="material" />
        </mesh>
        <mesh position={[16.48, 1.74, 1.74]}>
          <planeGeometry args={[2.4, 1.35]} />
          <primitive object={materials.cyberScreenMat} attach="material" />
        </mesh>

        {/* 4-Station Hands-On Gaming Experience Bar on Showroom North-West Wall */}
        <mesh position={[12.2, 0.48, 2.15]} castShadow receiveShadow>
          <boxGeometry args={[5.4, 0.94, 0.68]} />
          <primitive object={materials.woodOak} attach="material" />
        </mesh>
        {[-1.85, -0.62, 0.62, 1.85].map((dx, i) => (
          <group key={i} position={[12.2 + dx, 1.22, 2.15]}>
            <mesh castShadow>
              <boxGeometry args={[0.86, 0.48, 0.035]} />
              <primitive object={materials.glassMullionBlack} attach="material" />
            </mesh>
            <mesh position={[0, 0, 0.022]}>
              <planeGeometry args={[0.8, 0.43]} />
              <primitive
                object={i % 2 === 0 ? materials.cyberScreenMat : materials.monitorScreenMat}
                attach="material"
              />
            </mesh>
          </group>
        ))}

        {/* VIP consultation area */}
        <group position={[11.8, 0, 5.15]}>
          <mesh position={[0, 0.74, 0]} castShadow>
            <cylinderGeometry args={[0.92, 0.92, 0.055, 24]} />
            <primitive object={materials.woodOak} attach="material" />
          </mesh>
          <mesh position={[0, 0.37, 0]}>
            <cylinderGeometry args={[0.12, 0.34, 0.74, 14]} />
            <primitive object={materials.steelDark} attach="material" />
          </mesh>
          {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((ang, i) => (
            <ConferenceChair
              key={i}
              position={[Math.cos(ang) * 1.16, 0, Math.sin(ang) * 1.16]}
              rotY={-ang - Math.PI / 2}
              materials={materials}
            />
          ))}
        </group>

        <PottedPlant position={[9.3, 0, 12.8]} scale={1.0} materials={materials} />
      </group>

      {/* 3. PHÒNG KINH DOANH (Aligned 1:1 with NV-007..NV-011 seats + Clean Wall Accent) */}
      <group>
        <mesh position={[-11.65, 1.35, -0.42]} castShadow>
          <boxGeometry args={[6.2, 2.7, 0.08]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
        <PottedPlant position={[-8.65, 0, 5.7]} scale={0.92} materials={materials} />
      </group>

      {/* 4. PHÒNG CSKH & BÀN GIAO (Front-Left 90° Glass Corner Suite — 3 Handover Counters + Lounge) */}
      <group>
        {/* Customer Waiting Sofa & Coffee Table in Front-Left Glass Corner */}
        <group position={[-20.6, 0, 8.6]}>
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[0.85, 0.54, 2.4]} />
            <primitive object={materials.fabricBeige} attach="material" />
          </mesh>
          <mesh position={[-0.34, 0.64, 0]} castShadow>
            <boxGeometry args={[0.18, 0.42, 2.4]} />
            <primitive object={materials.fabricBeige} attach="material" />
          </mesh>
          <mesh position={[0.92, 0.36, 0]} castShadow>
            <cylinderGeometry args={[0.42, 0.42, 0.05, 18]} />
            <primitive object={materials.marbleCream} attach="material" />
          </mesh>
        </group>
        <PottedPlant position={[-20.9, 0, 12.8]} scale={1.0} materials={materials} />
      </group>

      {/* 5. PHÒNG BÁO GIÁ (2 Dual-Monitor Pricing Desks + Backlit Cabinet + Multifunction Copier) */}
      <group>
        <BacklitDisplayCabinet position={[-20.55, 0, -4.72]} width={2.25} materials={materials} />
        <mesh position={[-21.2, 0.48, -0.5]} castShadow>
          <boxGeometry args={[0.68, 0.96, 0.56]} />
          <primitive object={materials.wallWhite} attach="material" />
        </mesh>
      </group>

      {/* 6. PHÒNG KẾ TOÁN (2 Accounting Desks + Full-Wall Walnut Archive Cabinet) */}
      <group>
        <BacklitDisplayCabinet position={[-19.0, 0, -13.7]} width={4.8} materials={materials} />
      </group>

      {/* 7. PHÒNG NHÂN SỰ (Executive HR Desk + Guest Chair + Filing Vitrine) */}
      <group>
        <BacklitDisplayCabinet position={[-13.2, 0, -13.7]} width={4.0} materials={materials} />
        <PottedPlant position={[-15.2, 0, -13.1]} scale={0.95} materials={materials} />
      </group>

      {/* 8. PHÒNG GIÁM ĐỐC (Lưu Hoàng Thái — Grand Walnut Executive Suite) */}
      <group>
        <BacklitDisplayCabinet position={[-7.0, 0, -13.7]} width={5.4} materials={materials} withTrophies />
        {/* Sculpted Grand Walnut Executive Desk */}
        <mesh position={[-7.0, 0.76, -11.4]} castShadow receiveShadow>
          <boxGeometry args={[2.55, 0.075, 1.05]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
        <mesh position={[-7.0, 0.38, -11.13]} castShadow>
          <boxGeometry args={[2.15, 0.74, 0.42]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
        <mesh position={[-7.0, 0.52, -10.89]}>
          <boxGeometry args={[2.1, 0.04, 0.02]} />
          <primitive object={materials.goldEmissiveTrim} attach="material" />
        </mesh>
        {/* High-Back Quilted Leather CEO Chair */}
        <mesh position={[-7.0, 0.435, -12.15]} castShadow>
          <boxGeometry args={[0.62, 0.1, 0.58]} />
          <primitive object={materials.leatherDark} attach="material" />
        </mesh>
        <mesh position={[-7.0, 0.96, -12.44]} castShadow>
          <boxGeometry args={[0.58, 0.9, 0.1]} />
          <primitive object={materials.leatherDark} attach="material" />
        </mesh>
        {[-7, -0.75].map(x => (
          <group key={x} position={[x,0,x === -7 ? -12.15 : -12]}>
            <mesh position={[0,0.205,0]}>
              <cylinderGeometry args={[0.045,0.055,0.39,12]} />
              <primitive object={materials.steelDark} attach="material" />
            </mesh>
            <mesh position={[0,0.035,0]}>
              <cylinderGeometry args={[0.25,0.27,0.045,12]} />
              <primitive object={materials.steelDark} attach="material" />
            </mesh>
          </group>
        ))}
        {/* Symmetrical Cognac Leather VIP Guest Armchairs */}
        <ConferenceChair position={[-7.82, 0, -10.15]} rotY={Math.PI} materials={materials} />
        <ConferenceChair position={[-6.18, 0, -10.15]} rotY={Math.PI} materials={materials} />
        <PottedPlant position={[-9.6, 0, -13.1]} scale={1.1} materials={materials} />
      </group>

      {/* 9. PHÒNG PHÓ GIÁM ĐỐC (Tạ Quang Sơn — Executive Walnut Suite) */}
      <group>
        <BacklitDisplayCabinet position={[-0.75, 0, -13.7]} width={3.9} materials={materials} withTrophies />
        <mesh position={[-0.75, 0.76, -11.25]} castShadow receiveShadow>
          <boxGeometry args={[2.15, 0.075, 0.95]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
        <mesh position={[-0.75, 0.38, -11.01]} castShadow>
          <boxGeometry args={[1.75, 0.74, 0.4]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
        <mesh position={[-0.75, 0.435, -12.0]} castShadow>
          <boxGeometry args={[0.58, 0.1, 0.54]} />
          <primitive object={materials.leatherDark} attach="material" />
        </mesh>
        <mesh position={[-0.75, 0.92, -12.26]} castShadow>
          <boxGeometry args={[0.54, 0.82, 0.09]} />
          <primitive object={materials.leatherDark} attach="material" />
        </mesh>
        <ConferenceChair position={[-1.35, 0, -10.05]} rotY={Math.PI} materials={materials} />
        <ConferenceChair position={[-0.15, 0, -10.05]} rotY={Math.PI} materials={materials} />
        <PottedPlant position={[1.2, 0, -13.1]} scale={1.0} materials={materials} />
      </group>

      {/* 10. PHÒNG HỌP (85" 4K Presentation Display + Walnut Boardroom Table + 10 Inward-Facing Leather Chairs) */}
      <group>
        <mesh position={[5.75, 0.015, -10.75]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[4.8, 5.4]} />
          <meshStandardMaterial color="#283548" roughness={0.86} />
        </mesh>
        <mesh position={[5.75, 0.76, -10.75]} castShadow receiveShadow>
          <boxGeometry args={[2.15, 0.08, 4.45]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
        {/* Brushed Brass Center Cable & Mic Channel */}
        <mesh position={[5.75, 0.805, -10.75]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.22, 3.2]} />
          <primitive object={materials.brassMetal} attach="material" />
        </mesh>
        <mesh position={[5.75, 0.38, -10.75]}>
          <boxGeometry args={[1.1, 0.74, 3.2]} />
          <primitive object={materials.steelDark} attach="material" />
        </mesh>
        <mesh position={[5.75, 1.86, -13.84]}>
          <boxGeometry args={[3.7, 1.85, 0.08]} />
          <primitive object={materials.glassMullionBlack} attach="material" />
        </mesh>
        <mesh position={[5.75, 1.86, -13.78]}>
          <planeGeometry args={[3.5, 1.66]} />
          <primitive object={materials.cyberScreenMat} attach="material" />
        </mesh>
        {/* 10 Cognac Leather Conference Chairs Facing Inward */}
        {meetingChairs.map(({ x, z, rotY }) => (
          <ConferenceChair key={x+'_'+z} position={[x, 0, z]} rotY={rotY} materials={materials} />
        ))}
        <PottedPlant position={[2.8, 0, -13.1]} scale={0.95} materials={materials} />
      </group>

      {/* 11. PHÒNG KỸ THUẬT (3 Aligned ESD Diagnostic Benches matching NV-020, NV-021, NV-022) */}
      <group>
        <GamingPcTower position={[10.38, 0.77, -11.36]} materials={materials} accentHex="#10B981" />
        <GamingPcTower position={[12.38, 0.77, -11.36]} materials={materials} accentHex="#A855F7" />
        <GamingPcTower position={[14.16, 0.77, -10.48]} materials={materials} accentHex="#06B6D4" />
      </group>

      {/* 12. KHO LINH KIỆN (Heavy-Duty Blue Steel Racks + Instanced Boxes + Hand Truck + Safety Line) */}
      <group>
        {[17.0, 18.6, 20.2].map((x) => (
          <group key={`back-${x}`} position={[x, 0, -13.25]}>
            {[0.24, 0.92, 1.6, 2.28].map((y) => (
              <mesh key={y} position={[0, y, 0]} castShadow>
                <boxGeometry args={[1.38, 0.05, 0.84]} />
                <primitive object={materials.warehouseBlue} attach="material" />
              </mesh>
            ))}
            {[-0.65, 0.65].map((px) =>
              [-0.38, 0.38].map((pz) => (
                <mesh key={`${px}-${pz}`} position={[px, 1.15, pz]}>
                  <boxGeometry args={[0.06, 2.3, 0.06]} />
                  <primitive object={materials.warehouseBlue} attach="material" />
                </mesh>
              )),
            )}
          </group>
        ))}
        {[-11.3, -9.3, -7.3].map((z) => (
          <group key={`east-${z}`} position={[21.15, 0, z]}>
            {[0.24, 0.92, 1.6, 2.28].map((y) => (
              <mesh key={y} position={[0, y, 0]} castShadow>
                <boxGeometry args={[0.84, 0.05, 1.56]} />
                <primitive object={materials.warehouseBlue} attach="material" />
              </mesh>
            ))}
            {[-0.38, 0.38].map((px) =>
              [-0.74, 0.74].map((pz) => (
                <mesh key={`${px}-${pz}`} position={[px, 1.15, pz]}>
                  <boxGeometry args={[0.06, 2.3, 0.06]} />
                  <primitive object={materials.warehouseBlue} attach="material" />
                </mesh>
              )),
            )}
          </group>
        ))}
        <instancedMesh ref={boxRef} args={[undefined, undefined, boxCount]} castShadow>
          <boxGeometry args={[0.36, 0.32, 0.36]} />
          <primitive object={materials.cardboardBox} attach="material" />
        </instancedMesh>
        <group position={[18.2, 0, -8.5]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <boxGeometry args={[1.15, 0.08, 0.68]} />
            <primitive object={materials.steelDark} attach="material" />
          </mesh>
          <mesh position={[-0.54, 0.65, 0]}>
            <boxGeometry args={[0.05, 0.86, 0.66]} />
            <primitive object={materials.steelDark} attach="material" />
          </mesh>
        </group>
        <mesh position={[17.5, 0.02, -9.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.12, 7.6]} />
          <primitive object={materials.goldEmissiveTrim} attach="material" />
        </mesh>
      </group>

      {/* 13. PHÒNG LẮP RÁP VÀ KIỂM THỬ (3 Aligned ESD Benches matching NV-026, NV-027, NV-028 + Tool Wall) */}
      <group>
        <mesh position={[12.4, 1.75, -4.88]}>
          <planeGeometry args={[5.8, 1.38]} />
          <primitive object={materials.pegboardMat} attach="material" />
        </mesh>
        <GamingPcTower position={[10.0, 0.77, -2.46]} materials={materials} accentHex="#06B6D4" />
        <GamingPcTower position={[12.0, 0.77, -2.46]} materials={materials} accentHex="#22C55E" />
        <GamingPcTower position={[14.0, 0.77, -2.46]} materials={materials} accentHex="#3B82F6" />
      </group>

      {/* 14. PHÒNG BẢO HÀNH (2 RMA Counters matching NV-029, NV-030 + Walnut Upper Storage) */}
      <group>
        <mesh position={[19.0, 2.0, -4.74]} castShadow>
          <boxGeometry args={[5.2, 1.05, 0.38]} />
          <primitive object={materials.woodWalnut} attach="material" />
        </mesh>
      </group>

      {/* 15. KHU NGHỈ NGƠI NHÂN VIÊN (Tailored L-Sofa + Rug + Oak Coffee Table + Plant) */}
      <group position={[-18.8, 0, 3.5]}>
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[4.4, 4.2]} />
          <meshStandardMaterial color="#334155" roughness={0.88} />
        </mesh>
        <mesh position={[0.2, 0.28, -1.65]} castShadow>
          <boxGeometry args={[3.2, 0.54, 0.86]} />
          <primitive object={materials.fabricBeige} attach="material" />
        </mesh>
        <mesh position={[0.2, 0.64, -1.98]} castShadow>
          <boxGeometry args={[3.2, 0.42, 0.18]} />
          <primitive object={materials.fabricBeige} attach="material" />
        </mesh>
        <mesh position={[0.2, 0.36, -0.35]} castShadow>
          <cylinderGeometry args={[0.58, 0.58, 0.055, 20]} />
          <primitive object={materials.woodOak} attach="material" />
        </mesh>
        <PottedPlant position={[-2.2, 0, 2.0]} scale={0.95} materials={materials} />
      </group>

      {/* 16. PANTRY VÀ KHU CÀ PHÊ (Marble Espresso Bar + 2 Symmetrical Bistro Tables & Chairs) */}
      <group position={[-11.65, 0, -2.75]}>
        <mesh position={[0, 0.5, -1.72]} castShadow>
          <boxGeometry args={[5.2, 1.0, 0.72]} />
          <primitive object={materials.marbleCream} attach="material" />
        </mesh>
        <mesh position={[-1.4, 1.2, -1.72]} castShadow>
          <boxGeometry args={[0.56, 0.42, 0.44]} />
          <primitive object={materials.steelDark} attach="material" />
        </mesh>
        {[-1.35, 1.35].map((bx) => (
          <group key={bx} position={[bx, 0, 1.2]}>
            <mesh position={[0, 0.74, 0]} castShadow>
              <cylinderGeometry args={[0.52, 0.52, 0.05, 18]} />
              <primitive object={materials.woodOak} attach="material" />
            </mesh>
            <mesh position={[0, 0.37, 0]}>
              <cylinderGeometry args={[0.06, 0.24, 0.74, 12]} />
              <primitive object={materials.steelDark} attach="material" />
            </mesh>
            {[-0.72, 0.72].map((cx, ci) => (
              <group key={ci} position={[cx,0,0]}>
              <mesh position={[0,0.21,0]}>
                <cylinderGeometry args={[0.04,0.15,0.42,10]} />
                <primitive object={materials.steelDark} attach="material" />
              </mesh>
              <mesh position={[0, 0.44, 0]} castShadow>
                <cylinderGeometry args={[0.2, 0.18, 0.06, 14]} />
                <primitive object={materials.cognacLeather} attach="material" />
              </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}
