import { describe, expect, it } from 'vitest';
import { ParkingManager } from '../src/office/simulation/parkingManager';
import { TrafficManager } from '../src/office/simulation/trafficManager';
import { computeGroundHeight } from '../src/office/simulation/customerJourney';

describe('TechPC Smart City Simulation Engine', () => {
  it('prevents two vehicles from reserving or occupying the same parking spot', () => {
    const pm = new ParkingManager();
    const initial = pm.getSummary();
    expect(initial.totalCarSpots).toBe(12);
    expect(initial.totalMotoSpots).toBe(18);

    const claimedIds = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const spot = pm.reserveSpot('CAR', `TEST-CAR-${i}`, `KH-00${i}`);
      expect(spot).not.toBeNull();
      if (spot) {
        expect(claimedIds.has(spot.id)).toBe(false);
        claimedIds.add(spot.id);
        pm.markOccupied(spot.id, `TEST-CAR-${i}`);
      }
    }

    const after = pm.getSummary();
    expect(after.freeCarSpots).toBe(initial.freeCarSpots - 6);
  });

  it('cycles traffic signals and handles customer vehicle parking & departure', () => {
    const tm = new TrafficManager(18);
    expect(tm.signalEW).toBe('GREEN');
    expect(tm.signalNS).toBe('RED');

    // Step 17 seconds into EW YELLOW
    tm.step(17, {
      enabled: true,
      targetCount: 10,
      rainSlowdown: false,
      crosswalkOccupiedWest: false,
      crosswalkOccupiedEast: false,
    });
    expect(tm.signalEW).toBe('YELLOW');

    // Spawn dedicated customer car and verify reservation
    const res = tm.spawnCustomerVehicle('KH-VIP', 'CAR', true);
    expect(res).not.toBeNull();
    expect(res?.vehicle.lifecycle).toBe('ENTERING_PARKING');
    expect(res?.spot).not.toBeNull();
  });

  it('computes smooth ground height transition from street/plaza up entrance steps into office', () => {
    expect(computeGroundHeight(0, 5)).toBeCloseTo(0.015, 3); // Inside office lobby
    expect(computeGroundHeight(0, 20)).toBeLessThan(-0.1); // Front granite plaza
    expect(computeGroundHeight(0, 32)).toBeLessThan(-0.2); // Front asphalt boulevard
    const midStep = computeGroundHeight(0, 15.2);
    expect(midStep).toBeLessThan(0.015);
    expect(midStep).toBeGreaterThan(-0.14);
  });
});
