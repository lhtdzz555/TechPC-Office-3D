import { CITY_COORDS } from '../city/CityConfig';
import type { CitizenRole, PedestrianVisualSnapshot } from '../components/scene/PedestrianModel';

interface PedestrianRuntime extends PedestrianVisualSnapshot {
  waypoints: Array<[number, number]>;
  waitTimer: number;
  waitingForCrosswalk: 'WEST' | 'EAST' | null;
}

const ROLES: CitizenRole[] = [
  'OFFICE_WORKER',
  'STUDENT',
  'SHOPPER',
  'COMMUTER',
  'COURIER',
  'PROSPECT',
  'FRIENDS',
  'BUS_RIDER',
];

const TOP_COLORS = ['#1E3A8A', '#0F766E', '#F8FAFC', '#334155', '#2563EB', '#BE123C', '#D97706', '#4F46E5'];
const BOT_COLORS = ['#0F172A', '#1E293B', '#334155', '#475569'];

export class PedestrianManager {
  public readonly pool: PedestrianRuntime[] = [];
  public crosswalkOccupiedWest = false;
  public crosswalkOccupiedEast = false;

  constructor(maxPool = 30) {
    for (let i = 0; i < maxPool; i++) {
      const role = ROLES[i % ROLES.length];
      const isBenchSitter = i === 0 || i === 1;
      const isBusRider = i === 2 || i === 3;
      const isShowroomGazer = i === 4;

      let startX = -85 + (i * 11) % 170;
      let startZ = i % 2 === 0 ? 24.1 : 42.1;
      let pose: PedestrianRuntime['pose'] = 'WALK';

      if (isBenchSitter) {
        startX = i === 0 ? -26.5 : 10.5;
        startZ = 24.45;
        pose = 'SIT';
      } else if (isBusRider) {
        startX = CITY_COORDS.busStop.x - 0.6 + (i - 2) * 1.1;
        startZ = CITY_COORDS.busStop.z - 0.25;
        pose = i === 2 ? 'PHONE' : 'TALK';
      } else if (isShowroomGazer) {
        startX = 12.5;
        startZ = 15.2;
        pose = 'IDLE';
      }

      this.pool.push({
        id: `PED-${String(i + 1).padStart(2, '0')}`,
        active: i < 16,
        role,
        x: startX,
        y: CITY_COORDS.sidewalkY,
        z: startZ,
        rotY: isShowroomGazer ? Math.PI : i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2,
        speed: 1.35 + (i % 5) * 0.14,
        pose,
        topColor: TOP_COLORS[i % TOP_COLORS.length],
        bottomColor: BOT_COLORS[i % BOT_COLORS.length],
        skinColor: i % 3 === 0 ? '#F3CFA4' : '#E8B88A',
        hairColor: '#18181B',
        hasBackpack: role === 'STUDENT' || role === 'COURIER',
        hasShoppingBag: role === 'SHOPPER',
        waypoints:
          isBenchSitter || isBusRider || isShowroomGazer
            ? []
            : this.generateSidewalkRoute(startX, startZ, i),
        waitTimer: isBenchSitter || isBusRider ? 12 + i * 3 : isShowroomGazer ? 6 : 0,
        waitingForCrosswalk: null,
      });
    }
  }

  private generateSidewalkRoute(_fromX: number, fromZ: number, seed: number): Array<[number, number]> {
    const pattern = seed % 5;
    // Pattern 0: Walk along TechPC front sidewalk & pause to admire TechPC facade
    if (pattern === 0) {
      return [
        [2.5, 23.6],
        [12.0, 16.0],
        [26.0, 23.8],
        [82.0, 24.1],
        [-82.0, 24.1],
      ];
    }
    // Pattern 1: Cross the zebra crosswalk at West Crosswalk (-17.5)
    if (pattern === 1) {
      const targetZ = fromZ < 33 ? 42.1 : 24.1;
      const curbZ = fromZ < 33 ? 25.8 : 41.2;
      return [
        [CITY_COORDS.crosswalkWestX, curbZ],
        [CITY_COORDS.crosswalkWestX, targetZ],
        [seed % 2 === 0 ? 75 : -75, targetZ],
      ];
    }
    // Pattern 2: Cross the zebra crosswalk at East Crosswalk (+17.5)
    if (pattern === 2) {
      const targetZ = fromZ < 33 ? 42.1 : 24.1;
      const curbZ = fromZ < 33 ? 25.8 : 41.2;
      return [
        [CITY_COORDS.crosswalkEastX, curbZ],
        [CITY_COORDS.crosswalkEastX, targetZ],
        [seed % 2 === 0 ? -72 : 78, targetZ],
      ];
    }
    // Pattern 3: Stroll toward Kodo Coffee / West Courtyard
    if (pattern === 3) {
      return [
        [-34.0, 23.8],
        [-34.0, -6.0],
        [-34.0, 23.8],
        [68.0, 24.1],
      ];
    }
    // Pattern 4: South Boulevard retail promenade
    return [
      [78, 42.2],
      [-78, 42.2],
    ];
  }

  public step(
    dt: number,
    options: {
      enabled: boolean;
      targetCount: number;
      signalEW: 'GREEN' | 'YELLOW' | 'RED';
      raining: boolean;
    },
  ) {
    const adjustedCount = options.raining
      ? Math.max(4, Math.round(options.targetCount * 0.72))
      : options.targetCount;

    let westCross = false;
    let eastCross = false;

    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      p.active = options.enabled && i < adjustedCount;
      if (!p.active) continue;

      // Detect if pedestrian is currently on the asphalt zebra crosswalk
      if (p.z > 26.2 && p.z < 40.8) {
        if (Math.abs(p.x - CITY_COORDS.crosswalkWestX) < 2.6) westCross = true;
        if (Math.abs(p.x - CITY_COORDS.crosswalkEastX) < 2.6) eastCross = true;
      }

      if (p.waypoints.length === 0) {
        p.waitTimer -= dt;
        if (p.waitTimer <= 0) {
          p.pose = 'WALK';
          p.waypoints = this.generateSidewalkRoute(p.x, p.z, i + Math.floor(Math.random() * 10));
        }
        continue;
      }

      const [tx, tz] = p.waypoints[0];
      // Check if about to step onto boulevard zebra crosswalk while cars have GREEN/YELLOW
      const enteringRoad =
        (p.z <= 26.2 && tz > 33) || (p.z >= 40.8 && tz < 33);

      if (enteringRoad && Math.hypot(tx - p.x, (p.z <= 26.2 ? 25.8 : 41.2) - p.z) < 0.8) {
        if (options.signalEW !== 'RED') {
          p.pose = 'PHONE';
          p.rotY = tz > p.z ? 0 : Math.PI;
          continue;
        }
      }

      const dx = tx - p.x;
      const dz = tz - p.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.25) {
        p.waypoints.shift();
        if (Math.hypot(tx - 12.0, tz - 16.0) < 0.6 || Math.hypot(tx - 2.5, tz - 23.6) < 0.6) {
          // Pause to admire TechPC facade & Showroom PCs
          p.pose = i % 2 === 0 ? 'IDLE' : 'PHONE';
          p.rotY = Math.PI;
          p.waitTimer = 3.5;
          p.waypoints.unshift([p.x + 8, 24.0]);
          continue;
        }
        if (p.waypoints.length === 0) {
          p.pose = i % 3 === 0 ? 'PHONE' : 'TALK';
          p.waitTimer = 2.8 + (i % 4);
        }
      } else if (p.waitTimer > 0 && p.pose !== 'WALK') {
        p.waitTimer -= dt;
        if (p.waitTimer <= 0) p.pose = 'WALK';
      } else {
        p.pose = 'WALK';
        const step = Math.min(dist, p.speed * dt);
        p.x += (dx / dist) * step;
        p.z += (dz / dist) * step;
        p.rotY = Math.atan2(dx, dz);
      }
    }

    this.crosswalkOccupiedWest = westCross;
    this.crosswalkOccupiedEast = eastCross;
  }
}

export const globalPedestrianManager = new PedestrianManager(30);
