import type { DepartmentId } from './types.js';

export interface Station {
  departmentId: DepartmentId;
  seatX: number;
  seatZ: number;
  seatRotY: number;
}

function place(departmentId: DepartmentId, seatX: number, seatZ: number, seatRotY: number): Station {
  return { departmentId, seatX, seatZ, seatRotY };
}

// Seat origin is the pelvis projection. Local +Z always faces the work surface.
export const stations: Record<string, Station> = {
  'NV-001': place('ROOM_DIRECTOR', -7.0, -12.15, 0),
  'NV-002': place('ROOM_VICE_DIRECTOR', -0.75, -12.0, 0),
  'NV-003': place('ROOM_RECEPTION', -0.9, 1.0, 0),
  'NV-004': place('ROOM_RECEPTION', 0.9, 1.0, 0),
  'NV-005': place('ROOM_SHOWROOM', 13.9, 5.55, -0.85),
  'NV-006': place('ROOM_SHOWROOM', 16.65, 9.6, -1.4),
  'NV-007': place('ROOM_SALES', -14, 0.7, 0),
  'NV-008': place('ROOM_SALES', -14, 5.55, Math.PI),
  'NV-009': place('ROOM_SALES', -11.65, 0.7, 0),
  'NV-010': place('ROOM_SALES', -11.65, 5.55, Math.PI),
  'NV-011': place('ROOM_SALES', -9.3, 0.7, 0),
  'NV-012': place('ROOM_CSKH', -18.5, 11.4, Math.PI),
  'NV-013': place('ROOM_CSKH', -15.2, 11.4, Math.PI),
  'NV-014': place('ROOM_CSKH', -12.0, 11.4, Math.PI),
  'NV-015': place('ROOM_QUOTATION', -20.45, -3.2, 0),
  'NV-016': place('ROOM_QUOTATION', -17.1, -3.2, 0),
  'NV-017': place('ROOM_ACCOUNTING', -20.0, -11.5, 0),
  'NV-018': place('ROOM_ACCOUNTING', -17.6, -11.5, 0),
  'NV-019': place('ROOM_HR', -13.2, -11.5, 0),
  'NV-020': place('ROOM_TECH', 11.0, -12.0, 0),
  'NV-021': place('ROOM_TECH', 13.0, -12.0, 0),
  'NV-022': place('ROOM_TECH', 14.8, -9.9, -Math.PI / 2),
  'NV-023': place('ROOM_WAREHOUSE', 17.15, -8.5, Math.PI / 2),
  'NV-024': place('ROOM_WAREHOUSE', 18.8, -10.5, 0),
  'NV-025': place('ROOM_WAREHOUSE', 20.05, -11.9, -Math.PI / 2),
  'NV-026': place('ROOM_ASSEMBLY', 10.6, -3.1, 0),
  'NV-027': place('ROOM_ASSEMBLY', 12.6, -3.1, 0),
  'NV-028': place('ROOM_ASSEMBLY', 14.6, -3.1, 0),
  'NV-029': place('ROOM_WARRANTY', 17.8, -2.5, 0),
  'NV-030': place('ROOM_WARRANTY', 20.2, -2.5, 0),
};

export const deskCodes = Object.keys(stations).filter(code =>
  !['ROOM_DIRECTOR','ROOM_VICE_DIRECTOR','ROOM_RECEPTION','ROOM_SHOWROOM','ROOM_WAREHOUSE']
    .includes(stations[code].departmentId));

export function deskFor(code: string) {
  const { seatX, seatZ, seatRotY: yaw, departmentId } = stations[code];
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  return {
    x: seatX + 0.64 * dx, z: seatZ + 0.64 * dz, yaw: yaw + Math.PI,
    guest: ['ROOM_HR', 'ROOM_CSKH', 'ROOM_WARRANTY'].includes(departmentId),
    dual: ['NV-015','NV-016','NV-017'].includes(code),
    white: departmentId === 'ROOM_TECH' || departmentId === 'ROOM_ASSEMBLY',
  };
}

export const meetingChairs = [-12.3, -11.52, -10.75, -9.98, -9.2].flatMap(z => [
  { x: 4.28, z, rotY: Math.PI / 2 }, { x: 7.22, z, rotY: -Math.PI / 2 },
]);
