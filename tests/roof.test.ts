import {expect,it} from 'vitest';
import {ROOM_SPECS} from '../src/three/config/officeLayout';
import {DOOR_TRACK_BASE,HALF_WIDTH,HALF_DEPTH,LOBBY_CROWN,PANEL,panelY,ROOF_DEPTH,ROOF_TOP,ROOF_WIDTH,SOFFIT,WALL_TOP,showRoof} from '../src/three/config/roof';

it('covers the full perimeter, including 22 cm ceiling edges and entrance track',()=>{
  expect(ROOF_WIDTH/2).toBeGreaterThan(HALF_WIDTH+0.22);
  expect(ROOF_DEPTH/2).toBeGreaterThan(HALF_DEPTH+0.22);
  expect(DOOR_TRACK_BASE).toBeLessThan(WALL_TOP);
  expect(SOFFIT).toBeGreaterThan(WALL_TOP);
  expect(LOBBY_CROWN).toBeLessThan(WALL_TOP);
  expect(ROOF_TOP).toBeGreaterThan(SOFFIT);
});
it('keeps all four corners of each tilted panel above the deck',()=>{
  for(const z of [-1,1])for(const y of [-1,1]){
    const bottom=panelY+y*PANEL.thickness/2*Math.cos(PANEL.tilt)-z*PANEL.depth/2*Math.sin(PANEL.tilt);
    expect(bottom).toBeGreaterThanOrEqual(ROOF_TOP+0.0799);
  }
});
it.each([[-32,5,-18],[-32,5,18],[32,5,-18],[32,5,18],[23,2,0],[0,1.7,-16],[0,2,16]])('keeps the roof seated at exterior view %i/%i/%i',(x,y,z)=>{
  expect(showRoof('AUTO','FREE_CAM',{x,y,z})).toBe(true);
  expect(showRoof('HIDE','FACADE',{x,y,z})).toBe(false);
});
it.each(ROOM_SPECS)('leaves a clear view of $shortLabel from its default camera',spec=>{
  const [x,y,z]=spec.cameraPos;
  expect(showRoof('AUTO','ROOM',{x,y,z},true)).toBe(false);
  expect(showRoof('SHOW','ROOM',{x,y,z})).toBe(true);
});
it('works on both sides of a camera transition without oscillating',()=>{
  expect(showRoof('AUTO','PARKING',{x:33.5,y:16.5,z:35.5})).toBe(true);
  expect(showRoof('AUTO','OVERVIEW',{x:0,y:33,z:29},true)).toBe(false);
  expect(showRoof('AUTO','FREE_CAM',{x:30,y:6.75,z:0},true)).toBe(true);
  expect(showRoof('AUTO','FREE_CAM',{x:30,y:6.75,z:0},false)).toBe(false);
  expect(showRoof('AUTO','CINEMATIC',{x:11.5,y:5.2,z:15.5},true)).toBe(false);
});
