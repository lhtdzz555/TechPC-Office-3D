import { CITY_COORDS } from '../city/CityConfig';
import type { VehicleKind } from '../components/scene/VehicleModel';
import { globalParkingManager, type ParkingSpot } from './parkingManager';
import {
  VEHICLE_LENGTHS,
  VEHICLE_MAX_SPEEDS,
  VEHICLE_PALETTE,
  randomPlate,
  stepVehicleKinematics,
  type VehicleInstance,
} from './vehicleController';

export interface LaneTemplate {
  id: string;
  axis: 'EW_WEST' | 'EW_EAST' | 'NS_NORTH' | 'NS_SOUTH';
  waypoints: Array<[number, number]>;
  turnBlinker?: 'NONE' | 'LEFT' | 'RIGHT';
}

const LANE_TEMPLATES: LaneTemplate[] = [
  // Front 4-lane Boulevard Westbound Outer (closest to TechPC, Z = 28.5)
  {
    id: 'BLVD_W_OUTER',
    axis: 'EW_WEST',
    waypoints: [
      [172, 28.5],
      [-172, 28.5],
    ],
  },
  // Front Boulevard Westbound Inner (Z = 31.6)
  {
    id: 'BLVD_W_INNER',
    axis: 'EW_WEST',
    waypoints: [
      [172, 31.6],
      [-172, 31.6],
    ],
  },
  // Front Boulevard Westbound turning right onto West Avenue Northbound
  {
    id: 'BLVD_W_TURN_NORTH',
    axis: 'EW_WEST',
    turnBlinker: 'RIGHT',
    waypoints: [
      [172, 28.5],
      [-39.5, 28.5],
      [-42.2, 24.5],
      [-42.2, -142],
    ],
  },
  // Front Boulevard Eastbound Inner (Z = 35.4)
  {
    id: 'BLVD_E_INNER',
    axis: 'EW_EAST',
    waypoints: [
      [-172, 35.4],
      [172, 35.4],
    ],
  },
  // Front Boulevard Eastbound Outer (Z = 38.5)
  {
    id: 'BLVD_E_OUTER',
    axis: 'EW_EAST',
    waypoints: [
      [-172, 38.5],
      [172, 38.5],
    ],
  },
  // Front Boulevard Eastbound turning right onto East Avenue Southbound
  {
    id: 'BLVD_E_TURN_SOUTH',
    axis: 'EW_EAST',
    turnBlinker: 'RIGHT',
    waypoints: [
      [-172, 38.5],
      [46.8, 38.5],
      [53.8, 42.5],
      [53.8, 142],
    ],
  },
  // West Avenue Southbound & Northbound
  {
    id: 'WEST_AVE_S',
    axis: 'NS_SOUTH',
    waypoints: [
      [-46.8, -142],
      [-46.8, 142],
    ],
  },
  {
    id: 'WEST_AVE_N',
    axis: 'NS_NORTH',
    waypoints: [
      [-42.2, 142],
      [-42.2, -142],
    ],
  },
  // East Avenue Northbound & Southbound
  {
    id: 'EAST_AVE_N',
    axis: 'NS_NORTH',
    waypoints: [
      [49.2, 142],
      [49.2, -142],
    ],
  },
  {
    id: 'EAST_AVE_S',
    axis: 'NS_SOUTH',
    waypoints: [
      [53.8, -142],
      [53.8, 142],
    ],
  },
  // Rear North Street
  {
    id: 'NORTH_ST_W',
    axis: 'EW_WEST',
    waypoints: [
      [168, -26.8],
      [-168, -26.8],
    ],
  },
  {
    id: 'NORTH_ST_E',
    axis: 'EW_EAST',
    waypoints: [
      [-168, -22.2],
      [168, -22.2],
    ],
  },
];

const TRAFFIC_KINDS: VehicleKind[] = [
  'SEDAN',
  'SUV',
  'HATCHBACK',
  'EV',
  'TAXI',
  'MOTORBIKE',
  'MOTORBIKE',
  'DELIVERY_TRUCK',
  'BUS',
  'TECHPC_VAN',
];

export class TrafficManager {
  public readonly pool: VehicleInstance[] = [];
  public signalEW: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
  public signalNS: 'GREEN' | 'YELLOW' | 'RED' = 'RED';
  private signalTimer = 0;
  private spawnCooldown = 0;
  private serial = 1;

  constructor(poolSize = 30) {
    for (let i = 0; i < poolSize; i++) {
      this.pool.push({
        id: `VEH-${String(i + 1).padStart(2, '0')}`,
        active: false,
        kind: 'SEDAN',
        color: '#F8FAFC',
        plate: randomPlate(i),
        x: 220,
        z: 28.5,
        rotY: -Math.PI / 2,
        speed: 0,
        maxSpeed: 11,
        length: 4.5,
        wheelSpin: 0,
        braking: false,
        blinker: 'NONE',
        lifecycle: 'INACTIVE',
        laneId: 'BLVD_W_OUTER',
        waypoints: [],
        parkingSpotId: null,
        linkedCustomerCode: null,
        dwellTimer: 0,
      });
    }

    // Pre-seed 8 cruising vehicles along roads so the city is immediately alive on load
    const initialOffsets = [-95, -45, 12, 68, -72, 28, -25, 84];
    for (let i = 0; i < initialOffsets.length; i++) {
      const lane = LANE_TEMPLATES[i % 6];
      const slot = this.pool[i];
      const kind = TRAFFIC_KINDS[i % TRAFFIC_KINDS.length];
      const colors = VEHICLE_PALETTE[kind];
      slot.active = true;
      slot.lifecycle = 'CRUISING';
      slot.kind = kind;
      slot.color = colors[i % colors.length];
      slot.plate = randomPlate(i + 3);
      slot.length = VEHICLE_LENGTHS[kind];
      slot.maxSpeed = VEHICLE_MAX_SPEEDS[kind];
      slot.speed = slot.maxSpeed * 0.75;
      slot.laneId = lane.id;
      slot.x = initialOffsets[i];
      slot.z = lane.waypoints[0][1];
      slot.waypoints = lane.waypoints.slice(1).map(([wx, wz]) => [wx, wz]);
      slot.rotY = lane.axis === 'EW_WEST' ? -Math.PI / 2 : Math.PI / 2;
      slot.blinker = 'NONE';
    }
  }

  private acquireSlot(): VehicleInstance | null {
    for (const v of this.pool) {
      if (!v.active) return v;
    }
    return null;
  }

  /**
   * Spawns a dedicated vehicle bringing a specific TechPC customer into the Smart Parking Lot or Front Drop-Off.
   */
  public spawnCustomerVehicle(
    customerCode: string,
    mode: 'CAR' | 'MOTORBIKE' | 'TAXI',
    isVip = false,
    staffBay?:string,
    alreadyParked=false,
    approachX = 90,
  ): { vehicle: VehicleInstance; spot: ParkingSpot | null } | null {
    const slot = this.acquireSlot();
    if (!slot) return null;

    if (mode === 'TAXI') {
      slot.active = true;
      slot.kind = 'TAXI';
      slot.color = '#FACC15';
      slot.plate = randomPlate(this.serial++);
      slot.length = VEHICLE_LENGTHS.TAXI;
      slot.maxSpeed = VEHICLE_MAX_SPEEDS.TAXI;
      slot.speed = 9.5;
      slot.lifecycle = 'DROPPING_OFF';
      slot.laneId = 'BLVD_W_OUTER';
      slot.linkedCustomerCode = customerCode;
      slot.parkingSpotId = null;
      slot.x = this.freeApproach(84);
      slot.z = 28.5;
      slot.rotY = -Math.PI / 2;
      slot.blinker = 'RIGHT';
      slot.dwellTimer = 2.4;
      slot.waypoints = [
        [2.5, 28.5],
        [0.0, 27.6],
      ];
      return { vehicle: slot, spot: null };
    }

    const reserveType = mode === 'MOTORBIKE' ? 'MOTORBIKE' : isVip ? 'VIP' : 'CAR';
    const spot = staffBay?globalParkingManager.reserveStaff(staffBay,slot.id,customerCode):globalParkingManager.reserveSpot(reserveType, slot.id, customerCode);
    if(!spot && staffBay)return null;
    if (!spot) {
      // Fallback to Taxi drop-off if parking lot is temporarily 100% full
      return this.spawnCustomerVehicle(customerCode, 'TAXI', isVip);
    }

    const kind: VehicleKind =
      mode === 'MOTORBIKE'
        ? 'MOTORBIKE'
        : isVip
          ? 'SUV'
          : (['SEDAN', 'EV', 'SUV', 'HATCHBACK'] as VehicleKind[])[this.serial % 4];
    const palette = VEHICLE_PALETTE[kind];

    slot.active = true;
    slot.kind = kind;
    slot.color = palette[this.serial % palette.length];
    slot.plate = randomPlate(this.serial++);
    slot.length = VEHICLE_LENGTHS[kind];
    slot.maxSpeed = VEHICLE_MAX_SPEEDS[kind];
    slot.speed = 9.2;
    slot.lifecycle = 'ENTERING_PARKING';
    slot.laneId = 'PARKING_IN';
    slot.linkedCustomerCode = customerCode;
    slot.parkingSpotId = spot.id;
    slot.x = this.freeApproach(approachX);
    slot.z = 28.5;
    slot.rotY = -Math.PI / 2;
    slot.blinker = 'NONE';
    slot.dwellTimer=0;
    const aisle=spot.x<26;
    slot.waypoints = [
      [42.0, 28.5],
      [35,28.5], [32.25,26.2], [32.25,21.5],
      ...(aisle?[[32.25,6.55],[26.6,6.55]] as Array<[number,number]>:[]),
      [aisle?26.6:32.25,spot.z],[spot.x,spot.z]
    ];
    if(alreadyParked){
      Object.assign(slot,{x:spot.x,z:spot.z,speed:0,rotY:spot.rotY,lifecycle:'PARKED_WAITING',waypoints:[]});
      globalParkingManager.markOccupied(spot.id,slot.id);
    }
    return { vehicle: slot, spot };
  }

  /**
   * Commands a parked customer vehicle to depart once the customer boards it again.
   */
  public departCustomerVehicle(vehicleId: string) {
    const v = this.pool.find((item) => item.id === vehicleId && item.active);
    if (!v) return;
    if(v.lifecycle!=='PARKED_WAITING' || !v.parkingSpotId)return false;
    // Only one vehicle manoeuvres out of a bay at a time.
    if(this.pool.some(o=>o!==v && o.active && ((o.lifecycle==='EXITING_PARKING' && o.z<26.5)
      || (o.lifecycle==='ENTERING_PARKING' && o.z<27))))return false;
    globalParkingManager.markLeaving(v.parkingSpotId,v.id);
    v.lifecycle='EXITING_PARKING';
    v.blinker='RIGHT';
    const aisle=v.x<26;
    v.waypoints=[
      ...(aisle ? [[26.6,v.z],[26.6,6.55]] as Array<[number,number]> : []),
      [34.35,aisle?6.55:v.z],[34.35,22.4],[34.35,25.4],[31.5,28.5],[-174,28.5]
    ];
    return true;
  }

  private freeApproach(x:number){
    while(this.pool.some(v=>v.active && v.z>27 && v.z<30 && Math.abs(v.x-x)<13))x+=14;
    return x;
  }

  // One physical bus can serve multiple riders. Taxis are private.
  public requestStop(code:string,kind:'BUS'|'TAXI'){
    if(kind==='TAXI')return this.spawnCustomerVehicle(code,'TAXI')?.vehicle;
    const bus=this.pool.find(v=>v.active && v.kind==='BUS' && v.lifecycle==='DROPPING_OFF' && v.waypoints.length>0);
    if(bus)return bus;
    const slot=this.acquireSlot();
    if(!slot)return;
    Object.assign(slot,{active:true,kind:'BUS',speed:8,maxSpeed:8.2,length:8.8,plate:'BUS 24',
      color:'#0284C7',lifecycle:'DROPPING_OFF',laneId:'BLVD_W_OUTER',linkedCustomerCode:'BUS-24',
      parkingSpotId:null,x:this.freeApproach(80),z:28.5,rotY:-Math.PI/2,blinker:'RIGHT',dwellTimer:6,
      waypoints:[[CITY_COORDS.busStop.x+5,28.5],[CITY_COORDS.busStop.x,27.95]]});
    return slot;
  }

  public discardCustomerVehicle(id:string,owner:string) {
    const v=this.getVehicleById(id);
    if(!v || v.linkedCustomerCode!==owner) return;
    if(v.parkingSpotId)globalParkingManager.releaseSpot(v.parkingSpotId,v.id);
    Object.assign(v,{active:false,parkingSpotId:null,linkedCustomerCode:null,lifecycle:'INACTIVE',waypoints:[],speed:0});
  }

  public getVehicleById(id: string | null): VehicleInstance | undefined {
    if (!id) return undefined;
    return this.pool.find((v) => v.id === id && v.active);
  }

  public step(
    dt: number,
    options: {
      enabled: boolean;
      targetCount: number;
      rainSlowdown: boolean;
      crosswalkOccupiedWest: boolean;
      crosswalkOccupiedEast: boolean;
    },
  ) {
    // 1. Update 4-phase Traffic Signal Controller
    this.signalTimer = (this.signalTimer + dt) % 33;
    if (this.signalTimer < 16) {
      this.signalEW = 'GREEN';
      this.signalNS = 'RED';
    } else if (this.signalTimer < 19) {
      this.signalEW = 'YELLOW';
      this.signalNS = 'RED';
    } else if (this.signalTimer < 30) {
      this.signalEW = 'RED';
      this.signalNS = 'GREEN';
    } else {
      this.signalEW = 'RED';
      this.signalNS = 'YELLOW';
    }

    // Hiding traffic suppresses decorative vehicles only. Customer trips and
    // parking reservations still have to finish when the city layer is hidden.
    if (!options.enabled && !this.pool.some(v=>v.active && (v.linkedCustomerCode || v.laneId==='SERVICE_OUT'))) return;

    // 2. Spawn ambient background vehicles outside camera frustum up to targetCount
    const activeCount = this.pool.filter((v) => v.active && !v.linkedCustomerCode).length;
    this.spawnCooldown -= dt;
    if (options.enabled && activeCount < options.targetCount && this.spawnCooldown <= 0) {
      const slot = this.acquireSlot();
      if (slot) {
        const lane = LANE_TEMPLATES[this.serial % LANE_TEMPLATES.length];
        const kind = TRAFFIC_KINDS[this.serial % TRAFFIC_KINDS.length];
        const [sx, sz] = lane.waypoints[0];

        // Ensure spawn point has clearance
        const blocked = this.pool.some(
          (other) => other.active && Math.hypot(other.x - sx, other.z - sz) < 13,
        );
        if (!blocked) {
          const colors = VEHICLE_PALETTE[kind];
          slot.active = true;
          slot.dwellTimer=0;
          slot.kind = kind;
          slot.color = colors[this.serial % colors.length];
          slot.plate = randomPlate(this.serial++);
          slot.length = VEHICLE_LENGTHS[kind];
          slot.maxSpeed = VEHICLE_MAX_SPEEDS[kind];
          slot.speed = slot.maxSpeed * 0.8;
          slot.lifecycle = 'CRUISING';
          slot.laneId = lane.id;
          slot.parkingSpotId = null;
          slot.linkedCustomerCode = null;
          slot.x = sx;
          slot.z = sz;
          slot.waypoints = lane.waypoints.slice(1).map(([wx, wz]) => [wx, wz]);
          slot.rotY = Math.atan2(
            lane.waypoints[1][0] - sx,
            lane.waypoints[1][1] - sz,
          );
          slot.blinker = lane.turnBlinker ?? 'NONE';
          this.spawnCooldown = 0.85;
        }
      }
    }

    // 3. Evaluate Entry / Exit Barrier proximity sensors
    let entryNear = false;
    let exitNear = false;
    const weatherMult = options.rainSlowdown ? 0.76 : 1.0;

    for (const v of this.pool) {
      if (!v.active) continue;

      if (
        v.lifecycle === 'ENTERING_PARKING' &&
        Math.abs(v.x - 32.2) < 2.8 &&
        Math.abs(v.z - 22.6) < 4.2
      ) {
        entryNear = true;
      }
      if (
        v.lifecycle === 'EXITING_PARKING' &&
        Math.abs(v.x - 35.2) < 2.8 &&
        Math.abs(v.z - 22.6) < 4.2
      ) {
        exitNear = true;
      }

      if (v.lifecycle === 'PARKED_WAITING') {
        v.speed = 0;
        v.braking = false;
        v.blinker = 'NONE';
        continue;
      }

      // Compute desired speed based on lifecycle, traffic signals, crosswalks & vehicle ahead
      let desiredSpeed = v.maxSpeed * weatherMult;

      if (v.lifecycle === 'ENTERING_PARKING') {
        if (v.z > 24 && v.x < 52) {
          v.blinker = 'RIGHT';
          desiredSpeed = Math.min(desiredSpeed, 5.2);
        } else {
          v.blinker = 'NONE';
          desiredSpeed = Math.min(desiredSpeed, 4.2);
        }
      } else if (v.lifecycle === 'EXITING_PARKING') {
        if (v.z < 27.5) {
          desiredSpeed = Math.min(desiredSpeed, 4.4);
          if (v.z > 23.2 && v.parkingSpotId) {
            globalParkingManager.releaseSpot(v.parkingSpotId, v.id);
            v.parkingSpotId = null;
          }
        } else {
          v.blinker = 'NONE';
        }
      } else if (v.lifecycle === 'DROPPING_OFF') {
        desiredSpeed = Math.min(desiredSpeed, 5.5);
      }

      // Red/Yellow Traffic Signal Stop Lines on Front Boulevard & Avenues
      const fwdX = Math.sin(v.rotY);
      const fwdZ = Math.cos(v.rotY);

      if (v.z > 26.5 && v.z < 40.5 && Math.abs(fwdX) > 0.7) {
        // Travelling Westbound (fwdX < 0) approaching East Crosswalk stop line X = 20.5
        if (fwdX < -0.7) {
          if (
            (this.signalEW !== 'GREEN' || options.crosswalkOccupiedEast) &&
            v.x > 20.2 &&
            v.x < 30.5 &&
            v.lifecycle !== 'ENTERING_PARKING'
          ) {
            desiredSpeed = 0;
          }
          if (options.crosswalkOccupiedWest && v.x > -15.2 && v.x < -8.5) {
            desiredSpeed = 0;
          }
        }
        // Travelling Eastbound (fwdX > 0) approaching West Crosswalk stop line X = -20.5
        if (fwdX > 0.7) {
          if (
            (this.signalEW !== 'GREEN' || options.crosswalkOccupiedWest) &&
            v.x < -20.2 &&
            v.x > -30.5
          ) {
            desiredSpeed = 0;
          }
          if (options.crosswalkOccupiedEast && v.x < 15.2 && v.x > 8.5) {
            desiredSpeed = 0;
          }
        }
      } else if (Math.abs(fwdZ) > 0.7 && Math.abs(v.x)>39) {
        // North/South Avenue Traffic Signals before Boulevard intersection
        if (this.signalNS !== 'GREEN') {
          if (fwdZ > 0.7 && v.z > 16.5 && v.z < 24.8) desiredSpeed = 0;
          if (fwdZ < -0.7 && v.z < 50.5 && v.z > 42.2) desiredSpeed = 0;
        }
      }

      if(v.lifecycle==='DROPPING_OFF' && v.waypoints.length===1){
        desiredSpeed=Math.min(desiredSpeed,Math.max(0.65,Math.hypot(v.x-v.waypoints[0][0],v.z-v.waypoints[0][1])*1.6));
      }
      if(v.lifecycle==='ENTERING_PARKING' && v.z>26.5 && v.x<45 &&
         this.pool.some(o=>o.active && o.lifecycle==='EXITING_PARKING' && o.z<26.5))desiredSpeed=0;

      // Safe Following Distance Check against any active vehicle ahead
      for (const other of this.pool) {
        if (!other.active || other.id === v.id || other.lifecycle==='PARKED_WAITING') continue;
        if(v.z<26.5 && other.z<26.5 && v.lifecycle==='EXITING_PARKING' && other.lifecycle==='ENTERING_PARKING')continue;
        const dx = other.x - v.x;
        const dz = other.z - v.z;
        const dist = Math.hypot(dx, dz);
        const minSafe = (v.length + other.length) * 0.5 + 2.8;
        if (dist < minSafe + 5.5) {
          const along = dx * fwdX + dz * fwdZ;
          const lateral = Math.abs(dx * -fwdZ + dz * fwdX);
          // At a crossing, avoid two cars treating one another as the lead car.
          // The car closer to clearing the intersection has priority.
          const otherAlong=-dx*Math.sin(other.rotY)-dz*Math.cos(other.rotY);
          if(otherAlong>0 && along>0 && Math.cos(v.rotY-other.rotY)<0.65){
            const otherLateral=Math.abs(dx*Math.cos(other.rotY)-dz*Math.sin(other.rotY));
            if(otherLateral<1.55 && (along<otherAlong || (along===otherAlong && v.id<other.id)))continue;
          }
          if (along > 0 && lateral < 1.55 && (v.z>=26.5 || along>0.4)) {
            if (dist <= minSafe) {
              desiredSpeed = 0;
            } else {
              desiredSpeed = Math.min(desiredSpeed, other.speed * 0.85);
            }
          }
        }
      }

      if(v.waypoints.length) stepVehicleKinematics(v, desiredSpeed, dt);

      // Handle Lifecycle Transitions when reaching end of waypoint queue
      if (v.waypoints.length === 0) {
        if (v.lifecycle === 'ENTERING_PARKING') {
          v.lifecycle = 'PARKED_WAITING';
          v.speed = 0;
          v.blinker = 'NONE';
          if (v.parkingSpotId) {
            const spot = globalParkingManager.getSpot(v.parkingSpotId);
            if (spot) {
              v.rotY = spot.rotY;
              globalParkingManager.markOccupied(spot.id, v.id);
            }
          }
        } else if (v.lifecycle === 'DROPPING_OFF') {
          v.speed = 0;
          v.dwellTimer -= dt;
          if (v.dwellTimer <= 0) {
            v.lifecycle = 'CRUISING';
            v.blinker = 'LEFT';
            v.laneId='SERVICE_OUT';
            v.linkedCustomerCode = null;
            v.waypoints = [
              [v.x-6, 28.5],
              [-174, 28.5],
            ];
          }
        } else {
          // Despawn cleanly outside the city boundary (Object Pool recycle!)
          v.active = false;
          v.lifecycle = 'INACTIVE';
          v.linkedCustomerCode = null;
        }
      }
    }

    globalParkingManager.entryBarrierOpen = entryNear;
    globalParkingManager.exitBarrierOpen = exitNear;
  }
}

export const globalTrafficManager = new TrafficManager(48);
