import { WALL_TOP } from '../config/roof';
import React from 'react';
import { ROOM_SPECS, type RoomSpec } from '../config/officeLayout';
import type { OfficeMaterialLibrary } from '../materials/sharedAssets';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

const WALL_H = 2.86;

const DOOR_H = 2.22;
const FRAME_THICK = 0.085;
const GLASS_THICK = 0.022;

function FloorPatch({
  room,
  materials,
}: {
  room: RoomSpec;
  materials: OfficeMaterialLibrary;
}) {
  const width = room.xMax - room.xMin;
  const depth = room.zMax - room.zMin;
  const cx = (room.xMin + room.xMax) / 2;
  const cz = (room.zMin + room.zMax) / 2;

  const mat =
    room.floorType === 'marble_cream'
      ? materials.marbleCream
      : room.floorType === 'slate_dark'
        ? materials.slateDark
        : room.floorType === 'wood_walnut'
          ? materials.woodWalnut
          : room.floorType === 'wood_oak'
            ? materials.woodOak
            : room.floorType === 'warehouse'
              ? materials.warehouseFloor
              : materials.esdLight;

  return (
    <mesh position={[cx, 0.012, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[width - 0.03, depth - 0.03]} />
      <primitive object={mat} attach="material" />
    </mesh>
  );
}

interface DoorSpec {
  center: number;
  width: number;
  swingDir?: 1 | -1;
}

interface GlassWallDef {
  axis: 'H' | 'V';
  fixedCoord: number;
  start: number;
  end: number;
  doors?: DoorSpec[];
  lowParapet?: boolean;
  height?:number;
}

/**
 * Uniform Architectural Tempered-Glass Partition & Double-Leaf Glass Door System.
 * Uses a separate height for exterior glass, a continuous top header and a transom over
 * doorways, zero corner gaps, zero Z-fighting, and uniform open glass door leaves with handles.
 */
function ArchitecturalGlassWall({
  def,
  materials,
}: {
  def: GlassWallDef;
  materials: OfficeMaterialLibrary;
}) {
  const { axis, fixedCoord, start, end, doors = [], lowParapet = false } = def;
  const height=def.height??WALL_H;
  const totalLen = end - start;
  const midTotal = (start + end) / 2;

  const sortedDoors = [...doors].sort((a, b) => a.center - b.center);
  const solidSpans: Array<{ s: number; e: number }> = [];
  let cursor = start;

  for (const d of sortedDoors) {
    const ds = Math.max(start, d.center - d.width / 2);
    const de = Math.min(end, d.center + d.width / 2);
    if (ds - cursor > 0.12) {
      solidSpans.push({ s: cursor, e: ds });
    }
    cursor = Math.max(cursor, de);
  }
  if (end - cursor > 0.12) {
    solidSpans.push({ s: cursor, e: end });
  }

  const sillHeight = lowParapet ? 0.34 : 0.07;
  const paneBottom = sillHeight;
  const paneTop = height - 0.07;
  const paneHeight = paneTop - paneBottom;
  const paneCenterY = (paneBottom + paneTop) / 2;

  return (
    <group>
      {/* Continuous Top Anodized-Aluminum Header Beam across entire wall & doorways */}
      <mesh
        position={
          axis === 'H'
            ? [midTotal, height - 0.035, fixedCoord]
            : [fixedCoord, height - 0.035, midTotal]
        }
        castShadow
      >
        <boxGeometry
          args={
            axis === 'H'
              ? [totalLen + FRAME_THICK, 0.07, FRAME_THICK]
              : [FRAME_THICK, 0.07, totalLen + FRAME_THICK]
          }
        />
        <primitive object={materials.glassMullionBlack} attach="material" />
      </mesh>

      {/* Glazed Wall Spans between Doorways */}
      {solidSpans.map((span, sIdx) => {
        const len = span.e - span.s;
        const mid = (span.s + span.e) / 2;
        const bays = Math.max(1, Math.round(len / 1.65));
        const mullionCoords = Array.from({ length: bays + 1 }, (_, i) => span.s + (i / bays) * len);

        return (
          <group key={`span-${sIdx}`}>
            {/* Bottom Sill / Architectural Plinth Rail */}
            <mesh
              position={
                axis === 'H'
                  ? [mid, sillHeight / 2, fixedCoord]
                  : [fixedCoord, sillHeight / 2, mid]
              }
              castShadow
              receiveShadow
            >
              <boxGeometry
                args={
                  axis === 'H'
                    ? [len, sillHeight, lowParapet ? 0.16 : FRAME_THICK]
                    : [lowParapet ? 0.16 : FRAME_THICK, sillHeight, len]
                }
              />
              <primitive
                object={lowParapet ? materials.wallWhite : materials.glassMullionBlack}
                attach="material"
              />
            </mesh>

            {lowParapet ? (
              <mesh
                position={
                  axis === 'H'
                    ? [mid, sillHeight + 0.025, fixedCoord]
                    : [fixedCoord, sillHeight + 0.025, mid]
                }
              >
                <boxGeometry
                  args={
                    axis === 'H'
                      ? [len + 0.02, 0.05, FRAME_THICK + 0.02]
                      : [FRAME_THICK + 0.02, 0.05, len + 0.02]
                  }
                />
                <primitive object={materials.glassMullionBlack} attach="material" />
              </mesh>
            ) : null}

            {/* Evenly Spaced Slim Vertical Mullions */}
            {mullionCoords.map((mc, mIdx) => (
              <mesh
                key={`mul-${mIdx}`}
                position={
                  axis === 'H'
                    ? [mc, paneCenterY, fixedCoord]
                    : [fixedCoord, paneCenterY, mc]
                }
                castShadow
              >
                <boxGeometry
                  args={
                    axis === 'H'
                      ? [0.055, paneHeight + 0.02, FRAME_THICK]
                      : [FRAME_THICK, paneHeight + 0.02, 0.055]
                  }
                />
                <primitive object={materials.glassMullionBlack} attach="material" />
              </mesh>
            ))}

            {/* Continuous Crystal Tempered-Glass Pane (Exact Fit, Zero End Gaps, Zero Z-Fighting) */}
            <mesh
              position={
                axis === 'H'
                  ? [mid, paneCenterY, fixedCoord]
                  : [fixedCoord, paneCenterY, mid]
              }
            >
              <boxGeometry
                args={
                  axis === 'H'
                    ? [Math.max(0.05, len - 0.04), paneHeight, GLASS_THICK]
                    : [GLASS_THICK, paneHeight, Math.max(0.05, len - 0.04)]
                }
              />
              <primitive object={materials.glassPanel} attach="material" />
            </mesh>
          </group>
        );
      })}

      {/* Uniform Architectural Double-Leaf Glass Door Portals + Overhead Glass Transoms */}
      {sortedDoors.map((door, dIdx) => {
        const ds = door.center - door.width / 2;
        const de = door.center + door.width / 2;
        const transomH = height - 0.07 - DOOR_H;
        const transomY = DOOR_H + transomH / 2;
        const leafW = Math.min(0.86, door.width * 0.44);
        const swing = door.swingDir ?? 1;
        // Open 78 degrees cleanly into room so walkways stay 100% unobstructed and every door looks uniform
        const openAngle = 1.36;

        return (
          <group key={`door-${dIdx}`}>
            {/* Left & Right Door Jamb Posts */}
            {[ds, de].map((jc, jIdx) => (
              <mesh
                key={jIdx}
                position={
                  axis === 'H'
                    ? [jc, (height - 0.04) / 2, fixedCoord]
                    : [fixedCoord, (height - 0.04) / 2, jc]
                }
                castShadow
              >
                <boxGeometry args={[FRAME_THICK, height - 0.04, FRAME_THICK]} />
                <primitive object={materials.glassMullionBlack} attach="material" />
              </mesh>
            ))}

            {/* Horizontal Door Transom Bar at Y = 2.22m */}
            <mesh
              position={
                axis === 'H'
                  ? [door.center, DOOR_H, fixedCoord]
                  : [fixedCoord, DOOR_H, door.center]
              }
            >
              <boxGeometry
                args={
                  axis === 'H'
                    ? [door.width, 0.055, FRAME_THICK]
                    : [FRAME_THICK, 0.055, door.width]
                }
              />
              <primitive object={materials.glassMullionBlack} attach="material" />
            </mesh>

            {/* Overhead Tempered-Glass Transom Window (Y: 2.22m .. 2.79m) */}
            <mesh
              position={
                axis === 'H'
                  ? [door.center, transomY, fixedCoord]
                  : [fixedCoord, transomY, door.center]
              }
            >
              <boxGeometry
                args={
                  axis === 'H'
                    ? [door.width - 0.06, transomH - 0.04, GLASS_THICK]
                    : [GLASS_THICK, transomH - 0.04, door.width - 0.06]
                }
              />
              <primitive object={materials.glassPanel} attach="material" />
            </mesh>

            {/* Symmetrical Twin Tempered-Glass Door Leaves with Patch Fittings & Brushed Brass Pull Handles */}
            {[-1, 1].map((side) => {
              const hingeCoord = side === -1 ? ds + 0.04 : de - 0.04;
              const pivotPos: [number, number, number] =
                axis === 'H'
                  ? [hingeCoord, 0, fixedCoord]
                  : [fixedCoord, 0, hingeCoord];

              // Both leaves swing into the same room, including N/S partitions.
              const rotY = (axis === 'H' ? 0 : -Math.PI / 2)
                + side * swing * openAngle * (axis === 'H' ? 1 : -1);

              const leafOffsetX = side === -1 ? leafW / 2 : -leafW / 2;
              const handleOffsetX = side === -1 ? leafW - 0.12 : -(leafW - 0.12);

              return (
                <group key={side} position={pivotPos} rotation={[0, rotY, 0]}>
                  {/* Tempered Glass Door Leaf */}
                  <mesh position={[leafOffsetX, 1.09, 0]}>
                    <boxGeometry args={[leafW, 2.14, 0.024]} />
                    <primitive object={materials.glassPanel} attach="material" />
                  </mesh>
                  {/* Top & Bottom Black-Anodized Patch Clamps */}
                  <mesh position={[leafOffsetX, 2.13, 0]}>
                    <boxGeometry args={[leafW, 0.045, 0.038]} />
                    <primitive object={materials.glassMullionBlack} attach="material" />
                  </mesh>
                  <mesh position={[leafOffsetX, 0.05, 0]}>
                    <boxGeometry args={[leafW, 0.045, 0.038]} />
                    <primitive object={materials.glassMullionBlack} attach="material" />
                  </mesh>
                  {/* Brushed Champagne-Brass Vertical Pull Handle */}
                  <mesh position={[handleOffsetX, 1.05, 0]}>
                    <cylinderGeometry args={[0.014, 0.014, 0.62, 8]} />
                    <primitive object={materials.brassMetal} attach="material" />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

function ArchitecturalPlanterBox({
  position,
  rotY = 0,
  width = 1.45,
  materials,
}: {
  position: [number, number, number];
  rotY?: number;
  width?: number;
  materials: OfficeMaterialLibrary;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.44, 0.58]} />
        <primitive object={materials.marbleCream} attach="material" />
      </mesh>
      <mesh position={[0, 0.025, 0.3]}>
        <boxGeometry args={[width - 0.04, 0.035, 0.025]} />
        <primitive object={materials.goldEmissiveTrim} attach="material" />
      </mesh>
      {[-width * 0.28, 0, width * 0.28].map((x, idx) => (
        <group key={idx} position={[x, 0.44, 0]}>
          <mesh position={[0, 0.24, 0]} castShadow>
            <dodecahedronGeometry args={[0.24 + (idx === 1 ? 0.06 : 0), 1]} />
            <primitive
              object={idx % 2 === 0 ? materials.foliageGreen : materials.foliageBright}
              attach="material"
            />
          </mesh>
          <mesh position={[0.06, 0.42, 0.04]} castShadow>
            <dodecahedronGeometry args={[0.17, 1]} />
            <primitive object={materials.foliageBright} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function BuildingShell({
  materials,
}: {
  materials: OfficeMaterialLibrary;
}) {
  const showGlassWalls = useOffice3DStore((s) => s.showGlassWalls);

  // Single-source-of-truth Glass Partition & Door Portal definitions (Zero duplicate shared walls!)
  const interiorGlassWalls = React.useMemo<GlassWallDef[]>(
    () => [
      // 1. North Executive & Technical Corridor Glass Wall (Z = -7.5, X: -22.0 .. +16.0)
      {
        axis: 'H',
        fixedCoord: -7.5,
        start: -22.0,
        end: 16.0,
        doors: [
          { center: -19.0, width: 1.8, swingDir: -1 }, // Kế toán
          { center: -13.2, width: 1.8, swingDir: -1 }, // Nhân sự
          { center: -7.0, width: 2.0, swingDir: -1 },  // Giám đốc Lưu Hoàng Thái
          { center: -0.75, width: 1.8, swingDir: -1 }, // Phó giám đốc Tạ Quang Sơn
          { center: 5.75, width: 2.0, swingDir: 1 },  // Phòng họp
          { center: 12.75, width: 1.9, swingDir: -1 }, // Kỹ thuật
        ],
      },

      { axis: 'H', fixedCoord: -5, start: -22, end: -15.5,
        doors: [{ center: -18.75, width: 1.8, swingDir: 1 }] },
      // 2. West Outer Column Glass Walls (Báo giá / Khu nghỉ ngơi / CSKH)
      { axis: 'H', fixedCoord: 0.5, start: -22.0, end: -15.5 },
      { axis: 'H', fixedCoord: 6.5, start: -22.0, end: -15.5 },
      {
        axis: 'V',
        fixedCoord: -15.5,
        start: -5.0,
        end: 6.5,
        doors: [

          { center: 3.5, width: 1.8, swingDir: -1 },  // Khu nghỉ ngơi
        ],
      },

      // 3. West Inner Column Horizontal Dividers (Pantry / Kinh doanh / CSKH)
      { axis: 'H', fixedCoord: -5.0, start: -15.5, end: -7.8 },
      { axis: 'H', fixedCoord: -0.5, start: -15.5, end: -7.8 },
      { axis: 'H', fixedCoord: 6.5, start: -15.5, end: -7.8 },

      // 4. Continuous Razor-Straight West Lobby Glass Gallery (X = -7.8, Z: -5.0 .. +14.0)
      {
        axis: 'V',
        fixedCoord: -7.8,
        start: -5.0,
        end: 14.0,
        doors: [
          { center: -2.6, width: 1.8, swingDir: -1 }, // Pantry & Cà phê
          { center: 3.0, width: 1.9, swingDir: -1 },  // Kinh doanh
          { center: 9.8, width: 2.0, swingDir: -1 },  // CSKH & Bàn giao
        ],
      },

      // 5. East Wing Horizontal & Internal Dividers (Lắp ráp / Bảo hành / Showroom PC)
      { axis: 'H', fixedCoord: -5.0, start: 8.4, end: 16.0 },
      {
        axis: 'V',
        fixedCoord: 16.0,
        start: -5.0,
        end: 1.5,
        doors: [{ center: -0.6, width: 1.8, swingDir: 1 }], // Lắp ráp <-> Bảo hành
      },
      {
        axis: 'H',
        fixedCoord: 1.5,
        start: 8.4,
        end: 22.0,
        doors: [{ center: 19.0, width: 1.8, swingDir: -1 }], // Bảo hành <-> Showroom
      },

      // 6. Continuous Razor-Straight East Lobby Glass Gallery (X = +8.4, Z: -5.0 .. +14.0)
      {
        axis: 'V',
        fixedCoord: 8.4,
        start: -5.0,
        end: 14.0,
        doors: [
          { center: -1.8, width: 1.9, swingDir: 1 }, // Lắp ráp
          { center: 4.4, width: 2.0, swingDir: 1 },  // Showroom Bắc
          { center: 9.2, width: 2.0, swingDir: 1 },  // Showroom Nam
        ],
      },
    ],
    [],
  );

  // Seamless Rectangular Curtain-Wall Exterior Glass Facades closing Front-Left & Front-Right 90° Corners!
  const exteriorCurtainGlass = React.useMemo<GlassWallDef[]>(
    () => [
      // Front Facade Left Wing (X: -22.0 .. -2.15, Z = +14.0)
      { axis: 'H', fixedCoord: 14.0, start: -22.0, end: -2.15, lowParapet: true, height: WALL_TOP },
      // Front Facade Right Wing (X: +2.15 .. +22.0, Z = +14.0)
      { axis: 'H', fixedCoord: 14.0, start: 2.15, end: 22.0, lowParapet: true, height: WALL_TOP },
      // Front-Left Corner Wrap-Around Glass Showcase for CSKH (X = -22.0, Z: +6.5 .. +14.0)
      { axis: 'V', fixedCoord: -22.0, start: 6.5, end: 14.0, lowParapet: true, height: WALL_TOP },
      // Front-Right Corner Wrap-Around Glass Showcase for Showroom PC (X = +22.0, Z: +1.5 .. +14.0)
      { axis: 'V', fixedCoord: 22.0, start: 1.5, end: 14.0, lowParapet: true, height: WALL_TOP },
    ],
    [],
  );

  const solidInteriorWalls = React.useMemo(
    () => [
      // North Row Acoustic Room Dividers (uniform height 2.86m)
      ...[-16.0, -10.5, -3.5, 2.0, 9.5, 16.0].map((x) => ({
        x,
        z: -10.75,
        w: 0.14,
        d: 6.5,
        h: WALL_H,
      })),

      // Warehouse South solid wall & West solid wall flanking Warehouse portal (Z = -6.2, width 1.9)
      { x: 19.0, z: -5.0, w: 6.0, d: 0.14, h: WALL_H },
      { x: 16.0, z: -10.58, w: 0.14, d: 6.85, h: WALL_H },
      { x: 16.0, z: -5.12, w: 0.14, d: 0.25, h: WALL_H },
    ],
    [],
  );

  return (
    <group>
      {/* Flush Rectangular Architectural Shadow Plinth & Floor Slab (44.0m x 28.0m, 0 gaps at all 4 corners!) */}
      <mesh position={[0, -0.36, 0]} receiveShadow>
        <boxGeometry args={[45.0, 0.16, 29.0]} />
        <primitive object={materials.plinthDark} attach="material" />
      </mesh>
      <mesh position={[0, -0.14, 0]} receiveShadow>
        <boxGeometry args={[44.24, 0.28, 28.24]} />
        <primitive object={materials.baseSlab} attach="material" />
      </mesh>

      {/* Cream Travertine Lobby Overlay across full Rectangular Floor */}
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[43.92, 27.92]} />
        <primitive object={materials.marbleCream} attach="material" />
      </mesh>

      {/* 16 Room Floor Patches at Y = 0.012 */}
      {ROOM_SPECS.map((room) => (
        <FloorPatch key={room.id} room={room} materials={materials} />
      ))}

      {/* Back North Exterior Architectural Wall (Z = -14.07) + Executive Walnut Cladding */}
      <mesh position={[0, WALL_TOP / 2, -14.07]} castShadow receiveShadow>
        <boxGeometry args={[44.32, WALL_TOP, 0.22]} />
        <primitive object={materials.wallWhite} attach="material" />
      </mesh>
      <mesh position={[-0.5, 1.44, -13.93]} receiveShadow>
        <boxGeometry args={[20.0, 2.86, 0.06]} />
        <primitive object={materials.woodWalnut} attach="material" />
      </mesh>

      {/* West Solid Exterior Wall (-14.0 .. +6.5) */}
      <mesh position={[-22.07, WALL_TOP / 2, -3.75]} castShadow receiveShadow>
        <boxGeometry args={[0.22, WALL_TOP, 20.5]} />
        <primitive object={materials.wallWhite} attach="material" />
      </mesh>

      {/* East Solid Exterior Wall (-14.0 .. +1.5) */}
      <mesh position={[22.07, WALL_TOP / 2, -6.25]} castShadow receiveShadow>
        <boxGeometry args={[0.22, WALL_TOP, 15.5]} />
        <primitive object={materials.wallWhite} attach="material" />
      </mesh>

      {/* 4 Architectural Corner Structural Columns anchoring all 4 90° Building Corners cleanly */}
      {[
        [-22.04, 14.04],
        [22.04, 14.04],
        // Keep rear columns 3 cm proud of the render on both faces.
        [-22.09, -14.09],
        [22.09, -14.09],
      ].map(([cx, cz], idx) => (
        <mesh
          key={idx}
          position={[cx, WALL_TOP / 2, cz]}
          castShadow
        >
          <boxGeometry args={[0.24, WALL_TOP, 0.24]} />
          <primitive object={materials.glassMullionBlack} attach="material" />
        </mesh>
      ))}

      {/* Warehouse Glass Door Portal at (16.0, -6.2) */}
      {showGlassWalls ? (
        <ArchitecturalGlassWall
          def={{
            axis: 'V',
            fixedCoord: 16.0,
            start: -7.15,
            end: -5.25,
            doors: [{ center: -6.2, width: 1.9, swingDir: 1 }],
          }}
          materials={materials}
        />
      ) : null}

      {/* Exterior 90° Wrap-Around Curtain-Wall Glass Showcases (Front, Front-Left CSKH & Front-Right Showroom) */}
      {showGlassWalls
        ? exteriorCurtainGlass.map((def, idx) => (
            <ArchitecturalGlassWall key={`ext-${idx}`} def={def} materials={materials} />
          ))
        : null}

      {/* Uniform Interior Framed-Glass Partitions & Double-Leaf Glass Door Portals */}
      {showGlassWalls
        ? interiorGlassWalls.map((def, idx) => (
            <ArchitecturalGlassWall key={`int-${idx}`} def={def} materials={materials} />
          ))
        : null}

      {/* Solid Interior Room Dividers */}
      {solidInteriorWalls.map((w, idx) => (
        <mesh key={`sol-${idx}`} position={[w.x, w.h / 2, w.z]} castShadow receiveShadow>
          <boxGeometry args={[w.w, w.h, w.d]} />
          <primitive object={materials.wallWhite} attach="material" />
        </mesh>
      ))}

      {/* Symmetrical Entrance & Exterior Corner Planter Beds (Placed cleanly outside floor without clipping any furniture!) */}
      <ArchitecturalPlanterBox position={[-3.3, 0, 13.45]} width={1.45} materials={materials} />
      <ArchitecturalPlanterBox position={[3.3, 0, 13.45]} width={1.45} materials={materials} />
      <ArchitecturalPlanterBox position={[-20.4, -0.13, 14.55]} width={2.2} materials={materials} />
      <ArchitecturalPlanterBox position={[20.4, -0.13, 14.55]} width={2.2} materials={materials} />
    </group>
  );
}
