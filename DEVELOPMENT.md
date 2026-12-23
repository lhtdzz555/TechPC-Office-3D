# Hướng dẫn phát triển & Triển khai (DEVELOPMENT.md)

## Yêu cầu môi trường
- Node.js `>= 22.12` (đã kiểm chứng trên `v24.18.0` với `node:sqlite` tích hợp, không cần biên dịch C++ native addon).
- Trên Windows PowerShell có chính sách chặn script `.ps1`, luôn gọi `npm.cmd` và `npx.cmd`.

## Cấu trúc API chính
- `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/audit-logs`
- `GET /api/dashboard/overview`
- `GET /api/departments`, `GET /api/office-state`, `GET /api/events` (SSE)
- `GET/POST/PATCH /api/components`, `POST /api/compatibility/check`, `GET /api/suppliers`
- `POST /api/inventory/{inbound,outbound,reserve,release,adjust}`, `GET /api/inventory/transactions`
- `GET/POST /api/customers`, `GET/POST /api/cases`, `POST /api/cases/:id/advance`, `GET/POST /api/scenarios/run`
- `GET/POST /api/quotations`, `POST /api/quotations/:id/{approve,issue,convert-order}`, `GET /api/orders`, `POST /api/orders/:id/{payment,cancel}`
- `GET /api/employees`, `GET/PUT /api/attendance`, `GET /api/payroll`, `POST /api/payroll/{calculate,approve,mark-paid}`
- `POST /api/voice/command`, `POST /api/voice/confirm`
- `GET/PUT /api/zalo/config`, `POST /api/zalo/{webhook,send,simulate-query}`
- `GET /api/reports/brief`, `GET /api/reports/schedules`, `POST /api/reports/send`
- `POST /api/simulation/reset`, `POST /api/backup`, `GET /api/backup/download`

## Lưu ý tách biệt Simulation và Live
Header HTTP `X-TechPC-Mode: SIMULATION | LIVE` chọn kết nối SQLite tương ứng (`techpc_sim.db` hoặc `techpc_live.db`). Endpoint `/api/simulation/reset` bị chặn tuyệt đối nếu `mode !== 'SIMULATION'`.
