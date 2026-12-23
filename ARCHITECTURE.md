# Kiến trúc hệ thống — TechPC Office 3D Premium

## 1. Tổng quan kiến trúc (Modular Clean Architecture)
Hệ thống tách biệt rõ ràng các lớp theo nguyên lý SOLID & Separation of Concerns:

- **`shared/`**: Domain models (`types.ts`), ma trận phân quyền (`rbac.ts`), máy trạng thái 14 bước (`workflow.ts`), công thức lương (`payroll.ts`) và bộ kiểm tra tương thích 13 tiêu chí (`compatibility.ts`).
- **`server/`**: REST API Express + built-in `node:sqlite` (`DatabaseSync`), tách riêng 2 cơ sở dữ liệu `techpc_sim.db` (Simulation) và `techpc_live.db` (Live) dựa trên header `X-TechPC-Mode`.
  - `middleware/`: JWT Auth, RBAC Guard, Sliding-Window Rate Limiter, Audit Logger.
  - `services/`: `inventoryService`, `workflowService`, `quotationService`, `hrPayrollService`, `voiceService`, `zaloService`, `reportService`, `sseHub`.
- **`src/`**: React 18 + Vite + Tailwind Design System (`#17263B`, `#2563EB`, `#06B6D4`, `#F1F5F9`).
  - `stores/`: Zustand stores (`useAuthStore`, `useAppStore`, `useErpStore`, `useOffice3DStore`).
  - `pages/DashboardPage.tsx`: 9 nhóm menu quản trị đồng bộ realtime qua Server-Sent Events (`/api/events`).
  - `pages/Office3DPage.tsx` & `src/three/`: Lazy-loaded 3D Digital Twin (React Three Fiber + Three.js), chỉ tải chunk `vendor-three` khi người dùng truy cập `/office-3d`.

## 2. Cơ chế đồng bộ dữ liệu
Backend SQLite là nguồn dữ liệu chuẩn duy nhất (Single Source of Truth). Mọi thao tác từ Dashboard, Voice Assistant hoặc Zalo Webhook đều đi qua API kiểm tra RBAC, ghi `audit_logs`, phát sự kiện SSE (`CASE_UPDATED`, `INVENTORY_UPDATED`, `QUOTATION_UPDATED`, `PAYROLL_UPDATED`, `CAMERA_FOCUS`) để cả Dashboard và Văn phòng 3D cập nhật đồng bộ.

## 3. Tối ưu hiệu năng 3D (Mục tiêu ASUS TUF F15 RTX 3050 / 16GB / 1080p)
- Code splitting (`Office3DPage` + `vendor-three`).
- `InstancedMesh` cho hệ thống nan gỗ lễ tân (54 nan) và 72 thùng hàng trên kệ kho.
- `CanvasTexture` nội bộ không gọi CDN font ngoài.
- 4 mức cấu hình `Low / Balanced / High / Ultra` giới hạn DPR và Shadow Map Size.
- Giải phóng `Material` và `BufferGeometry` trong `useEffect` cleanup khi unmount.
