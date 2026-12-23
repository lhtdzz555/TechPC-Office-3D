import type { AppMode } from '@shared/types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let tokenGetter: () => string | null = () => null;
let modeGetter: () => AppMode = () => 'SIMULATION';

export function bindApiGetters(getToken: () => string | null, getMode: () => AppMode): void {
  tokenGetter = getToken;
  modeGetter = getMode;
}

const pending=new Map<string,Promise<unknown>>();
export function apiRequest<T>(path:string,options:RequestInit={}):Promise<T>{
  // Coalesce identical business writes while a prior button press is in flight.
  if(!['POST','PUT','PATCH'].includes(options.method??'GET') ||
    !/^\/api\/(cases|customers|quotations|orders|attendance|inventory|payroll|scenarios|autonomous\/(time|meetings))(?:\/|$)/.test(path))
    return execute<T>(path,options);
  const key=JSON.stringify([tokenGetter(),modeGetter(),path,options.method,options.body]);
  const request=pending.get(key);
  if(request)return request as Promise<T>;
  const next=execute<T>(path,options).finally(()=>pending.delete(key));
  pending.set(key,next);
  return next;
}

async function execute<T>(path: string, options: RequestInit): Promise<T> {
  const token = tokenGetter();
  const mode = modeGetter();
  const headers = new Headers(options.headers || {});
  headers.set('X-TechPC-Mode', mode);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Lỗi hệ thống (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string; replyText?:string };
      if (data?.error || data?.replyText) message = data.error || data.replyText || message;
    } catch {
      // ignore json parse error
    }
    throw new ApiError(res.status, message);
  }

  const result=await res.json() as T;
  if(token!==tokenGetter() || mode!==modeGetter())throw new ApiError(409,'Phiên làm việc đã thay đổi. Hãy xem lại dữ liệu.');
  return result;
}
