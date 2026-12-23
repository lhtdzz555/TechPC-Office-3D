import type { CustomerProfile, DepartmentId } from '@shared/types';
import type { CustomerJourneyRuntime } from './customerJourney';

interface PendingCarSpawn {
  customer: CustomerProfile;
  resolve: (journey: CustomerJourneyRuntime) => void;
  reject: (err: Error) => void;
}

let boundJourneys: Map<string, CustomerJourneyRuntime> | null = null;
let pendingCarSpawn: PendingCarSpawn | null = null;
let priorityDemoCaseCode: string | null = null;

export function bindDemoJourneyMap(map: Map<string, CustomerJourneyRuntime> | null): void {
  boundJourneys = map;
}

export function requestDemoCarCustomerSpawn(customer: CustomerProfile): Promise<CustomerJourneyRuntime> {
  return new Promise<CustomerJourneyRuntime>((resolve, reject) => {
    pendingCarSpawn = { customer, resolve, reject };
  });
}

export function consumePendingDemoCarSpawn(): PendingCarSpawn | null {
  const req = pendingCarSpawn;
  pendingCarSpawn = null;
  return req;
}

export function getLiveCustomerJourney(customerCode: string): CustomerJourneyRuntime | undefined {
  return boundJourneys?.get(customerCode);
}

export function setDemoHoldDepartment(customerCode: string, dept: DepartmentId | undefined): void {
  const j = boundJourneys?.get(customerCode);
  if (!j) return;
  j.demoHoldDept = dept;
  if (dept && j.serviceStop !== dept) {
    j.stateTimer = 0;
  }
}

export function setDemoCustomerBubble(customerCode: string, bubbleText: string | null): void {
  const j = boundJourneys?.get(customerCode);
  if (j) {
    j.bubbleText = bubbleText;
  }
}

export function setPriorityDemoCase(caseCode: string | null): void {
  priorityDemoCaseCode = caseCode;
}

export function getPriorityDemoCase(): string | null {
  return priorityDemoCaseCode;
}
