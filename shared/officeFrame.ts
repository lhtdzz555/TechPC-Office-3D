// Aggregate counts only. Employee and customer records stay in their own database.
export type OfficeFrame = {
  updatedAt:number;
  dateKey:string;
  slotCode:string;
  meetingCode:string|null;
  clockRevision:string;
  staffSummary:{
    working:number; arrivingOrDeparting:number; lunchOrBreak:number; inMeeting:number; overtime:number;
  };
  cityStats:{
    parkingFree:number; parkingOccupied:number; parkingTotal:number;
    freeCarSpots:number; totalCarSpots:number; freeMotoSpots:number; totalMotoSpots:number;
    customersIncoming:number; customersInside:number; customersOutgoing:number;
    activeVehicles:number; activePedestrians:number;
  };
};

export function validFrame(value:unknown,staff:number,customers:number):value is OfficeFrame {
  if(!value || typeof value!=='object')return false;
  const f=value as OfficeFrame,c=f.cityStats,s=f.staffSummary;
  if(!s || !c || !Number.isSafeInteger(f.updatedAt))return false;
  const counts=[s.working,s.arrivingOrDeparting,s.lunchOrBreak,s.inMeeting,s.overtime,
    c.parkingFree,c.parkingOccupied,c.parkingTotal,c.freeCarSpots,c.freeMotoSpots,c.totalCarSpots,c.totalMotoSpots,
    c.customersIncoming,c.customersInside,c.customersOutgoing,c.activeVehicles,c.activePedestrians];
  return counts.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100000) &&
    s.working+s.arrivingOrDeparting+s.lunchOrBreak+s.inMeeting+s.overtime<=staff &&
    c.customersIncoming+c.customersInside+c.customersOutgoing<=customers &&
    c.freeCarSpots<=c.totalCarSpots && c.freeMotoSpots<=c.totalMotoSpots &&
    c.parkingFree===c.freeCarSpots+c.freeMotoSpots && c.parkingTotal===c.totalCarSpots+c.totalMotoSpots;
}
