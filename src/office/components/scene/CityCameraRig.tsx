import React from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ROOM_SPECS, getRoomSpec } from '@/three/config/officeLayout';
import { globalTrafficManager } from '../../simulation/trafficManager';
import { useOffice3DStore, type CameraMode } from '@/stores/useOffice3DStore';

interface CinematicShot {
  duration: number;
  caption: string;
  pos: [number, number, number];
  target: [number, number, number];
}

// 17-Scene Automated Cinematic Director Sequence matching Section XI verbatim
const CINEMATIC_SEQUENCE: CinematicShot[] = [
  { duration: 4.0, caption: 'Cảnh 1/17: Toàn cảnh TechPC Smart City từ trên cao', pos: [0, 52, 88], target: [0, 2, 4] },
  { duration: 3.6, caption: 'Cảnh 2/17: Hạ thấp xuống Đại lộ 4 làn trước trụ sở TechPC', pos: [36, 7.5, 44], target: [-6, 1.5, 29] },
  { duration: 3.5, caption: 'Cảnh 3/17: Theo dõi xe khách hàng tiến về trụ sở TechPC', pos: [54, 5.2, 34], target: [34, 1.0, 28.5] },
  { duration: 3.4, caption: 'Cảnh 4/17: Xe bật xi nhan rẽ vào khuôn viên TechPC', pos: [38, 6.0, 33], target: [31.5, 1.0, 24.5] },
  { duration: 3.4, caption: 'Cảnh 5/17: Thanh chắn Barrier thông minh tự động mở', pos: [34.5, 3.4, 27.5], target: [31.5, 1.0, 22.0] },
  { duration: 3.5, caption: 'Cảnh 6/17: Xe di chuyển vào đúng ô đỗ xe đã đặt chỗ', pos: [33.0, 6.5, 23.0], target: [35.5, 0.8, 12.0] },
  { duration: 3.2, caption: 'Cảnh 7/17: Khách hàng bước xuống xe tại bãi đỗ thông minh', pos: [28.5, 3.6, 20.5], target: [34.5, 1.1, 14.5] },
  { duration: 3.5, caption: 'Cảnh 8/17: Khách đi bộ qua sân đá Granite về phía cổng chính', pos: [12.0, 4.2, 24.5], target: [1.0, 1.1, 17.5] },
  { duration: 3.2, caption: 'Cảnh 9/17: Cảm biến phát hiện khách — Cửa kính trượt tự động mở', pos: [0, 2.8, 19.5], target: [0, 1.3, 13.8] },
  { duration: 3.4, caption: 'Cảnh 10/17: Khách bước vào Sảnh chính TechPC sang trọng', pos: [0, 3.8, 13.2], target: [0, 1.3, 3.0] },
  { duration: 3.5, caption: 'Cảnh 11/17: Lễ tân TechPC tiếp đón & ghi nhận nhu cầu', pos: [-3.5, 3.4, 7.2], target: [0, 1.2, 1.8] },
  { duration: 4.0, caption: 'Cảnh 12/17: Khách tham quan dàn PC Gaming quạt RGB tại Showroom', pos: [11.5, 5.2, 15.5], target: [15.2, 1.1, 8.2] },
  { duration: 3.8, caption: 'Cảnh 13/17: Chuyên viên Phòng Kinh doanh tư vấn tối ưu cấu hình', pos: [-11.5, 6.4, 10.5], target: [-11.5, 1.0, 2.8] },
  { duration: 4.0, caption: 'Cảnh 14/17: Phòng Kỹ thuật, Kho & Báo giá phối hợp kiểm tra linh kiện', pos: [13.5, 7.4, -1.5], target: [15.5, 1.0, -9.8] },
  { duration: 4.0, caption: 'Cảnh 15/17: Lắp ráp, Stress Test & Bàn giao máy tại quầy CSKH', pos: [-15.2, 6.8, 17.5], target: [-15.2, 1.0, 10.2] },
  { duration: 3.6, caption: 'Cảnh 16/17: Khách mang máy tính mới ra xe tại bãi đỗ rời đi', pos: [20.0, 6.5, 26.0], target: [32.5, 1.0, 18.0] },
  { duration: 4.5, caption: 'Cảnh 17/17: Bay lên toàn cảnh Trụ sở TechPC giữa trung tâm Smart City', pos: [-26, 42, 74], target: [2, 1.5, 4] },
];

const STATIC_PRESETS: Partial<Record<CameraMode, { pos: [number, number, number]; target: [number, number, number] }>> = {
  CITY_OVERVIEW: { pos: [-18, 36, 68], target: [4, 1.2, 6] },
  OVERVIEW: { pos: [0, 33, 29], target: [0, 0.3, 2.1] },
  FACADE: { pos: [2.8, 5.7, 40.1], target: [2.8, 1.9, 18] },
  MAIN_GATE: { pos: [4.4, 3.65, 34.8], target: [4.4, 1.45, 18.5] },
  PARKING: { pos: [33.5, 16.5, 35.5], target: [33.0, 0.5, 6.5] },
  BUS_STOP:{pos:[-21,8.5,35],target:[-12.2,1.2,25.6]},
  STREET: { pos: [-32, 7.5, 37.5], target: [16, 1.2, 32.0] },
  SHOWROOM: { pos: [14.5, 7.4, 17.0], target: [14.8, 1.1, 7.0] },
  RECEPTION: { pos: [0, 7.5, 18.5], target: [0, 1.2, 2.2] },
  TOP_DOWN: { pos: [0, 66.0, 6.0], target: [0, 0, 2.0] },
  PEDESTRIAN_VIEW: { pos: [-11.5, 1.72, 24.3], target: [2.0, 1.8, 16.5] },
  FIRST_PERSON: { pos: [0, 1.72, 11.8], target: [0, 1.55, 1.8] },
  EYE_LEVEL: { pos: [0, 1.75, 11.5], target: [0, 1.5, -2.0] },
  FREE_CAM: { pos: [26, 22, 48], target: [0, 1.0, 4] },
};

export function CityCameraRig({
  characterPositionsRef,
}: {
  characterPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
}) {
  const controlsRef = React.useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  const desiredPos = React.useRef(new THREE.Vector3(-18, 36, 68));
  const desiredTarget = React.useRef(new THREE.Vector3(4, 1.2, 6));
  const transitioning = React.useRef(true);
  const userDragging = React.useRef(false);

  const tourIndexRef = React.useRef(0);
  const tourTimerRef = React.useRef(0);
  const flyAngleRef = React.useRef(0.3);
  const cineIdxRef = React.useRef(0);
  const cineTimerRef = React.useRef(0);

  const cameraMode = useOffice3DStore((s) => s.cameraMode);
  const targetDepartment = useOffice3DStore((s) => s.targetDepartment);
  const cameraNonce = useOffice3DStore((s) => s.cameraNonce);
  const tourActive = useOffice3DStore((s) => s.tourActive);
  const followedEmployeeCode = useOffice3DStore((s) => s.followedEmployeeCode);
  const followedCustomerCode = useOffice3DStore((s) => s.followedCustomerCode);
  const selectedCustomerCode = useOffice3DStore((s) => s.selectedCustomerCode);
  const followedVehicleId = useOffice3DStore((s) => s.followedVehicleId);
  const zoomDelta = useOffice3DStore((s) => s.zoomDelta);
  const panDelta = useOffice3DStore((s) => s.panDelta);
  const setCinematicCaption = useOffice3DStore((s) => s.setCinematicCaption);

  React.useEffect(() => {
    const preset = STATIC_PRESETS[cameraMode];
    if (preset) {
      desiredPos.current.set(...preset.pos);
      desiredTarget.current.set(...preset.target);
      transitioning.current = true;
    } else if (cameraMode === 'ROOM' && targetDepartment) {
      const room = getRoomSpec(targetDepartment);
      desiredPos.current.set(...room.cameraPos);
      desiredTarget.current.set(...room.cameraTarget);
      transitioning.current = true;
    } else if (cameraMode === 'CLOSE_UP' && followedEmployeeCode) {
      const charPos = characterPositionsRef.current.get(followedEmployeeCode);
      if (charPos) {
        desiredTarget.current.set(charPos.x, 1.2, charPos.z);
        desiredPos.current.set(charPos.x + 2.2, 2.1, charPos.z + 2.8);
        transitioning.current = true;
      }
    } else if (cameraMode === 'CINEMATIC') {
      cineIdxRef.current = 0;
      cineTimerRef.current = 0;
      const first = CINEMATIC_SEQUENCE[0];
      desiredPos.current.set(...first.pos);
      desiredTarget.current.set(...first.target);
      setCinematicCaption(0, first.caption);
      transitioning.current = true;
    }

    if (zoomDelta !== 0 && controlsRef.current) {
      const dir = new THREE.Vector3().subVectors(camera.position, controlsRef.current.target);
      const factor = zoomDelta > 0 ? 0.82 : 1.22;
      const newLen = THREE.MathUtils.clamp(dir.length() * factor, 3.0, 185);
      dir.setLength(newLen);
      desiredPos.current.copy(controlsRef.current.target).add(dir);
      desiredTarget.current.copy(controlsRef.current.target);
      transitioning.current = true;
    }
  }, [
    cameraMode,
    targetDepartment,
    cameraNonce,
    followedEmployeeCode,
    zoomDelta,
    camera,
    characterPositionsRef,
    setCinematicCaption,
  ]);

  React.useEffect(() => {
    if (panDelta.nonce === 0 || !controlsRef.current) return;
    desiredTarget.current.copy(controlsRef.current.target).add(new THREE.Vector3(panDelta.x, 0, panDelta.z));
    desiredPos.current.copy(camera.position).add(new THREE.Vector3(panDelta.x, 0, panDelta.z));
    transitioning.current = true;
  }, [panDelta, camera]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.05);

    // Never wrest camera control away while the user is actively dragging/rotating!
    if (userDragging.current) {
      controls.update();
      return;
    }

    if (tourActive) {
      tourTimerRef.current += dt;
      if (tourTimerRef.current > 4.2) {
        tourTimerRef.current = 0;
        tourIndexRef.current = (tourIndexRef.current + 1) % ROOM_SPECS.length;
        const room = ROOM_SPECS[tourIndexRef.current];
        desiredPos.current.set(...room.cameraPos);
        desiredTarget.current.set(...room.cameraTarget);
        transitioning.current = true;
      }
    }

    if (cameraMode === 'FLYCAM') {
      flyAngleRef.current += dt * 0.16;
      const r = 64;
      const tx = Math.sin(flyAngleRef.current) * r;
      const tz = Math.cos(flyAngleRef.current) * r + 6;
      const ty = 26 + Math.sin(flyAngleRef.current * 2) * 7;
      camera.position.lerp(new THREE.Vector3(tx, ty, tz), 1 - Math.exp(-3 * dt));
      controls.target.lerp(new THREE.Vector3(0, 1.5, 4), 1 - Math.exp(-4 * dt));
    } else if (cameraMode === 'CINEMATIC') {
      cineTimerRef.current += dt;
      const shot = CINEMATIC_SEQUENCE[cineIdxRef.current];
      if (cineTimerRef.current >= shot.duration) {
        cineTimerRef.current = 0;
        cineIdxRef.current = (cineIdxRef.current + 1) % CINEMATIC_SEQUENCE.length;
        const nextShot = CINEMATIC_SEQUENCE[cineIdxRef.current];
        desiredPos.current.set(...nextShot.pos);
        desiredTarget.current.set(...nextShot.target);
        setCinematicCaption(cineIdxRef.current, nextShot.caption);
      }
      camera.position.lerp(desiredPos.current, 1 - Math.exp(-2.6 * dt));
      controls.target.lerp(desiredTarget.current, 1 - Math.exp(-3.2 * dt));
    } else if (cameraMode === 'FOLLOW' && followedEmployeeCode) {
      const charPos = characterPositionsRef.current.get(followedEmployeeCode);
      if (charPos) {
        controls.target.lerp(new THREE.Vector3(charPos.x, 1.15, charPos.z), 1 - Math.exp(-6 * dt));
        camera.position.lerp(new THREE.Vector3(charPos.x + 4.5, 5.2, charPos.z + 5.8), 1 - Math.exp(-4.5 * dt));
      }
    } else if (cameraMode === 'FOLLOW_CUSTOMER') {
      const code = followedCustomerCode ?? selectedCustomerCode ?? 'KH-001';
      const charPos = characterPositionsRef.current.get(code);
      if (charPos) {
        controls.target.lerp(new THREE.Vector3(charPos.x, 1.2, charPos.z), 1 - Math.exp(-6 * dt));
        camera.position.lerp(new THREE.Vector3(charPos.x + 5.0, 5.8, charPos.z + 6.8), 1 - Math.exp(-4.5 * dt));
      }
    } else if (cameraMode === 'FOLLOW_VEHICLE') {
      const veh =
        globalTrafficManager.getVehicleById(followedVehicleId) ??
        globalTrafficManager.pool.find((v) => v.active);
      if (veh) {
        controls.target.lerp(new THREE.Vector3(veh.x, 1.1, veh.z), 1 - Math.exp(-7 * dt));
        camera.position.lerp(
          new THREE.Vector3(veh.x - Math.sin(veh.rotY) * 11, 5.5, veh.z - Math.cos(veh.rotY) * 11 + 4),
          1 - Math.exp(-5 * dt),
        );
      }
    } else if (transitioning.current) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(desiredPos.current, alpha);
      controls.target.lerp(desiredTarget.current, alpha);
      if (
        camera.position.distanceTo(desiredPos.current) < 0.08 &&
        controls.target.distanceTo(desiredTarget.current) < 0.08
      ) {
        transitioning.current = false;
      }
    }

    // Clamp camera above ground pavement so it never dips under roads
    if (camera.position.y < 1.1) {
      camera.position.y = 1.1;
    }

    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={2.8}
      maxDistance={195}
      minPolarAngle={0.08}
      maxPolarAngle={Math.PI / 2.04}
      onStart={() => {
        userDragging.current = true;
        transitioning.current = false;
      }}
      onEnd={() => {
        userDragging.current = false;
      }}
    />
  );
}
