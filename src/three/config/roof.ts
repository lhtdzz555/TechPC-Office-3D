import type {CameraMode,RoofDisplayMode} from '../../stores/useOffice3DStore';

// All structural heights are measured from the finished office floor (metres).
export const WALL_TOP=3.06;
export const DOOR_TRACK_BASE=2.68;
export const HALF_WIDTH=22;
export const HALF_DEPTH=14;
export const EAVES=0.42;
export const ROOF_WIDTH=2*(HALF_WIDTH+EAVES);
export const ROOF_DEPTH=2*(HALF_DEPTH+EAVES);
export const SOFFIT=WALL_TOP+0.12;
export const ROOF_TOP=SOFFIT+0.32;
export const LOBBY_CROWN=WALL_TOP-0.04;
export const PANEL={tilt:0.20,depth:2.1,thickness:0.08,clearance:0.08};
export const panelY=ROOF_TOP+PANEL.clearance+
  (Math.sin(PANEL.tilt)*PANEL.depth+Math.cos(PANEL.tilt)*PANEL.thickness)/2;

const exteriorPresets=new Set<CameraMode>(['FACADE','MAIN_GATE','STREET','BUS_STOP','PARKING','PEDESTRIAN_VIEW']);
type Point={x:number;y:number;z:number};

export function showRoof(mode:RoofDisplayMode,view:CameraMode,p:Point,wasVisible=false){
  if(mode!=='AUTO')return mode==='SHOW';
  const distance=Math.max(Math.abs(p.x)-HALF_WIDTH,Math.abs(p.z)-HALF_DEPTH);
  if(distance<=EAVES)return false;
  if(exteriorPresets.has(view))return true;
  // A rectangular footprint keeps the near side walls covered at street level.
  // Leave high inspection views open, even at the corners of the building.
  const threshold=Math.min(8.5,ROOF_TOP+distance*0.4);
  return p.y<threshold+(wasVisible?0.2:0);
}
