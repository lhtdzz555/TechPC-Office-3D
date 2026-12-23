import type { Response } from 'express';
import type { AppMode } from '../../shared/types.js';

interface ClientConn {
  id: string;
  mode: AppMode;
  res: Response;
}

export interface RealtimeEvent {
  type:
    | 'OFFICE_FRAME'
    | 'SYNC_ALL'
    | 'CASE_UPDATED'
    | 'EMPLOYEE_UPDATED'
    | 'INVENTORY_UPDATED'
    | 'QUOTATION_UPDATED'
    | 'ORDER_UPDATED'
    | 'PAYROLL_UPDATED'
    | 'CAMERA_FOCUS'
    | 'CAMERA_PRESET'
    | 'ZALO_EVENT'
    | 'SIM_RESET'
    | 'WORK_TIME_UPDATED'
    | 'WORKING_TIME_UPDATED'
    | 'MEETING_UPDATED'
    | 'MEETING_CONVENED'
    | 'MEETING_COMPLETED'
    | 'EVENTS_UPDATED'
    | 'ENTERPRISE_EVENT'
    | 'ATTENDANCE_UPDATED';
  payload: unknown;
  timestamp: string;
}

class SseHub {
  private clients = new Map<string, ClientConn>();

  public addClient(id: string, mode: AppMode, res: Response): void {
    this.clients.set(id, { id, mode, res });
  }

  public removeClient(id: string): void {
    this.clients.delete(id);
  }

  public emit(mode: AppMode, type: RealtimeEvent['type'], payload: unknown = {}): void {
    const evt: RealtimeEvent = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };
    const serialized = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients.values()) {
      if (client.mode === mode) {
        try {
          client.res.write(serialized);
        } catch {
          this.clients.delete(client.id);
        }
      }
    }
    void evt;
  }
}

export const sseHub = new SseHub();
