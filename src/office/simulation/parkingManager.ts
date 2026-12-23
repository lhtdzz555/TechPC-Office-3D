export type ParkingSpotStatus =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'OCCUPIED'
  | 'LEAVING'
  | 'MAINTENANCE';

export type ParkingSpotKind =
  | 'DIRECTOR'
  | 'VIP'
  | 'EV'
  | 'CUSTOMER_CAR'
  | 'STAFF_CAR'
  | 'MOTORBIKE'
  | 'DELIVERY';

export interface ParkingSpot {
  id: string;
  label: string;
  kind: ParkingSpotKind;
  x: number;
  z: number;
  rotY: number;
  width: number;
  length: number;
  status: ParkingSpotStatus;
  vehicleId: string | null;
  ownerCustomerCode: string | null;
}

export class ParkingManager {
  private spots: Map<string, ParkingSpot> = new Map();
  public entryBarrierOpen = false;
  public exitBarrierOpen = false;

  constructor() {
    this.initDefaultSpots();
  }

  public reset(): void {
    this.entryBarrierOpen = false;
    this.exitBarrierOpen = false;
    this.initDefaultSpots();
  }

  private initDefaultSpots() {
    this.spots.clear();

    // West Row along Parking Spine (X = 28.0, facing East toward driveway X = 33.0)
    const westCarDefs: Array<{ id: string; kind: ParkingSpotKind; z: number; initStatus: ParkingSpotStatus; initVeh: string | null }> = [
      { id: 'GD-01', kind: 'DIRECTOR', z: 18.4, initStatus: 'AVAILABLE', initVeh: null },
      { id: 'VIP-01', kind: 'VIP', z: 15.2, initStatus: 'AVAILABLE', initVeh: null },
      { id: 'EV-01', kind: 'EV', z: 12.0, initStatus: 'OCCUPIED', initVeh: 'STATIC-EV-CAR' },
      { id: 'EV-02', kind: 'EV', z: 8.8, initStatus: 'AVAILABLE', initVeh: null },
    ];

    for (const d of westCarDefs) {
      this.spots.set(d.id, {
        id: d.id,
        label: d.id,
        kind: d.kind,
        x: 28.0,
        z: d.z,
        rotY: Math.PI / 2,
        width: 2.6,
        length: 4.8,
        status: d.initStatus,
        vehicleId: d.initVeh,
        ownerCustomerCode: null,
      });
    }

    // East Row along Parking Spine (X = 38.2, facing West toward driveway X = 33.0): 8 Car Spots (C-01 .. C-08)
    for (let i = 0; i < 8; i++) {
      const id = `C-0${i + 1}`;
      const z = 18.4 - i * 3.15;
      
      const isMaint = i === 5;
      this.spots.set(id, {
        id,
        label: id,
        kind: i >= 6 ? 'STAFF_CAR' : 'CUSTOMER_CAR',
        x: 38.2,
        z,
        rotY: -Math.PI / 2,
        width: 2.55,
        length: 4.8,
        status: isMaint ? 'MAINTENANCE' : 'AVAILABLE',
        vehicleId: null,
        ownerCustomerCode: null,
      });
    }

    // Covered Motorbike Zone (18 spots: M-01 .. M-18, X = 25.5 & 28.4, Z = 4.6 down to -5.8)
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 9; col++) {
        const idx = row * 9 + col + 1;
        const id = `M-${String(idx).padStart(2, '0')}`;
        
        this.spots.set(id, {
          id,
          label: id,
          kind: 'MOTORBIKE',
          x: 24.85 + row * 3.65,
          z: 4.6 - col * 1.25,
          rotY: Math.PI / 2,
          width: 1.05,
          length: 2.1,
          status: 'AVAILABLE',
          vehicleId: null,
          ownerCustomerCode: null,
        });
      }
    }

    // 2 Warehouse Delivery Truck Bays (DLV-01, DLV-02 behind Warehouse)
    for (let i = 0; i < 2; i++) {
      const id = `DLV-0${i + 1}`;
      this.spots.set(id, {
        id,
        label: id,
        kind: 'DELIVERY',
        x: 27.2,
        z: -9.2 - i * 3.8,
        rotY: Math.PI / 2,
        width: 3.1,
        length: 6.2,
        status: i === 0 ? 'OCCUPIED' : 'AVAILABLE',
        vehicleId: i === 0 ? 'STATIC-TECHPC-VAN' : null,
        ownerCustomerCode: null,
      });
    }
  }

  public getAllSpots(): ParkingSpot[] {
    return Array.from(this.spots.values());
  }

  public getSpot(id: string): ParkingSpot | undefined {
    return this.spots.get(id);
  }

  /**
   * Atomically reserves an available parking spot so two vehicles NEVER claim the same bay.
   */
  public reserveSpot(
    vehicleType: 'CAR' | 'EV' | 'VIP' | 'MOTORBIKE' | 'DELIVERY',
    vehicleId: string,
    customerCode: string | null = null,
  ): ParkingSpot | null {
    for (const spot of this.spots.values()) {
      if (spot.status !== 'AVAILABLE' || spot.vehicleId !== null) continue;

      const matches =
        vehicleType === 'MOTORBIKE'
          ? spot.kind === 'MOTORBIKE' && Number(spot.id.slice(2))>9
          : vehicleType === 'DELIVERY'
            ? spot.kind === 'DELIVERY'
            : vehicleType === 'EV'
              ? spot.kind === 'EV' || spot.kind === 'CUSTOMER_CAR'
              : vehicleType === 'VIP'
                ? spot.kind === 'VIP' || spot.kind === 'CUSTOMER_CAR'
                : spot.kind === 'CUSTOMER_CAR' || spot.kind === 'VIP' || spot.kind === 'EV';

      if (matches) {
        spot.status = 'RESERVED';
        spot.vehicleId = vehicleId;
        spot.ownerCustomerCode = customerCode;
        return spot;
      }
    }
    return null;
  }

  public reserveStaff(id:string, vehicleId:string, owner:string){
    const spot=this.spots.get(id);
    if(!spot || spot.status!=='AVAILABLE' || spot.vehicleId!==null) return null;
    Object.assign(spot,{status:'RESERVED',vehicleId,ownerCustomerCode:owner});
    return spot;
  }

  public markOccupied(spotId: string, vehicleId: string) {
    const spot = this.spots.get(spotId);
    if (spot && spot.vehicleId === vehicleId) {
      spot.status = 'OCCUPIED';
    }
  }

  public markLeaving(spotId: string, vehicleId: string) {
    const spot = this.spots.get(spotId);
    if (spot && spot.vehicleId === vehicleId) {
      spot.status = 'LEAVING';
    }
  }

  public releaseSpot(spotId: string, vehicleId?: string) {
    const spot = this.spots.get(spotId);
    if (!spot) return;
    if (!vehicleId || spot.vehicleId === vehicleId) {
      spot.status = 'AVAILABLE';
      spot.vehicleId = null;
      spot.ownerCustomerCode = null;
    }
  }

  public ensureCarSpotAvailable(): ParkingSpot | null {
    for (const spot of this.spots.values()) {
      if (
        spot.status === 'AVAILABLE' &&
        (spot.kind === 'VIP' || spot.kind === 'CUSTOMER_CAR' || spot.kind === 'EV')
      ) {
        return spot;
      }
    }
    const fallback =
      this.spots.get('VIP-01') ??
      [...this.spots.values()].find((s) => s.kind === 'CUSTOMER_CAR' && s.status !== 'MAINTENANCE');
    if (fallback) {
      fallback.status = 'AVAILABLE';
      fallback.vehicleId = null;
      fallback.ownerCustomerCode = null;
      return fallback;
    }
    return null;
  }

  public getSummary() {
    let totalCarSpots = 0;
    let freeCarSpots = 0;
    let totalMotoSpots = 0;
    let freeMotoSpots = 0;
    let parkedVehicles = 0;

    for (const s of this.spots.values()) {
      if (s.kind === 'MOTORBIKE') {
        totalMotoSpots += 1;
        if (s.status === 'AVAILABLE') freeMotoSpots += 1;
      } else if (s.kind !== 'DELIVERY') {
        totalCarSpots += 1;
        if (s.status === 'AVAILABLE') freeCarSpots += 1;
      }
      if (s.status === 'OCCUPIED') {
        parkedVehicles += 1;
      }
    }

    return {
      totalCarSpots,
      freeCarSpots,
      totalMotoSpots,
      freeMotoSpots,
      parkedVehicles,
    };
  }
}

export const globalParkingManager = new ParkingManager();
