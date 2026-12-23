# Danh mục nghiệm thu yêu cầu (REQUIREMENTS_CHECKLIST.md)

| STT | Hạng mục yêu cầu | Trạng thái | Tệp triển khai / Bằng chứng kiểm chứng |
|---|---|---|---|
| 1 | Tách biệt Dashboard (`/dashboard`) và Văn phòng 3D (`/office-3d`) | Hoàn thành | `src/App.tsx`, `src/pages/DashboardPage.tsx`, `src/pages/Office3DPage.tsx` (lazy-loaded) |
| 2 | Design System (#17263B, #2563EB, #06B6D4, #F1F5F9, Be Vietnam Pro, Light/Dark Mode) | Hoàn thành | `tailwind.config.js`, `src/styles/index.css`, `src/components/ui/index.tsx` |
| 3 | 9 nhóm menu quản trị (Tổng quan, Văn phòng 3D, Kinh doanh, Kho & KT, NS & Lương, Tài chính, Trợ lý, Báo cáo, Cài đặt) | Hoàn thành | `src/components/layout/DashboardLayout.tsx` |
| 4 | 16 khu vực chức năng 3D với nội thất PBR riêng & biển tên không biến mất | Đang nâng cấp GLB/glTF (GĐ 1: Prototype Phòng Giám đốc) | Bản nền procedural đã chạy (`BuildingShell.tsx`, `ReceptionMonument.tsx`, `RoomInteriors.tsx`); đã tải 89 tệp CC0 glTF/PBR/HDRI vào `public/assets/3d/` (`docs/3D_UPGRADE_STATUS.md`) |
| 5 | 30 nhân viên (GĐ Lưu Hoàng Thái, PGĐ Tạ Quang Sơn, đủ 13 vị trí), 7 animations, ngồi đúng ghế | Đang nâng cấp Rigged GLB (GĐ 1: Prototype Phòng Giám đốc) | Dữ liệu & mô phỏng 30 NV đã hoàn thành (`server/db/seed.ts`, `SimulationDirector.tsx`); đang chuyển từ `HumanoidActor.tsx` sang `.glb` có rig & animation (`director_sitting.glb`, `director_standing.glb`) |
| 6 | 5–8 khách hàng mô phỏng đi từ cửa chính theo A* Pathfinding | Hoàn thành | `server/db/seed.ts` (8 hồ sơ), `src/three/navigation/pathfinding.ts`, slider 0–8 trên `TopToolbar3D.tsx` |
| 7 | Quy trình 14 bước & 12 kịch bản xử lý dựa trên dữ liệu (không hardcode PC-001/W01/W02) | Hoàn thành | `shared/workflow.ts`, `server/services/workflowService.ts` |
| 8 | Danh mục 54 linh kiện đủ 13 nhóm & Bộ kiểm tra tương thích 13 tiêu chí + đề xuất thay thế | Hoàn thành | `server/db/seed.ts`, `shared/compatibility.ts`, `tests/compatibility.test.ts` |
| 9 | Báo giá động, đóng băng giá snapshot độc lập giá hiện tại, xuất PDF, chuyển đơn hàng | Hoàn thành | `server/services/quotationService.ts`, `src/utils/exporters.ts`, `tests/api.integration.test.ts` |
| 10 | Quản lý kho nguyên tử (nhập/xuất/giữ/hủy giữ/kiểm kê), chống âm tồn & chống xuất trùng | Hoàn thành | `server/services/inventoryService.ts`, `server/routes/inventoryRoutes.ts`, `tests/api.integration.test.ts` |
| 11 | Nhân sự & Tiền lương: công thức chuẩn, tăng ca, KPI, hoa hồng, RBAC phiếu lương cá nhân, xuất PDF & Excel CSV | Hoàn thành | `shared/payroll.ts`, `server/services/hrPayrollService.ts`, `src/components/erp/HrPayrollSection.tsx`, `tests/payroll.test.ts` |
| 12 | TechPC Voice Assistant (STT/TTS vi-VN + nhập văn bản, 8 câu lệnh, RBAC, xác nhận thao tác nhạy cảm) | Hoàn thành | `server/services/voiceService.ts`, `src/components/assistant/VoiceAssistantDrawer.tsx` |
| 13 | Bot Zalo OA Executive AI (OpenAPI v3 adapter, HMAC webhook, Whitelist, chống gửi trùng) | Hoàn thành | `server/services/zaloService.ts`, `server/routes/zaloReportRoutes.ts`, `docs/ZALO_CONFIG.md` |
| 14 | Báo cáo Executive Brief 10 phần chuẩn LabOps & Lịch 08:00/12:00/17:00/Weekly/Monthly/P0 (Asia/Ho_Chi_Minh) | Hoàn thành | `server/services/reportService.ts`, `server/index.ts`, `src/components/erp/AssistantReportsSection.tsx` |
| 15 | Tách biệt Simulation (`techpc_sim.db`) & Live (`techpc_live.db`), RBAC, Audit Log, Backup DB | Hoàn thành | `server/db/connection.ts`, `shared/rbac.ts`, `server/middleware/auth.ts`, `src/components/erp/SettingsSection.tsx` |
| 16 | Tối ưu hiệu năng 3D (Low/Balanced/High/Ultra, InstancedMesh, lazy chunk, dispose, đo FPS thực tế) | Hoàn thành | `src/three/OfficeCanvas.tsx`, `vite.config.ts`, `TEST_REPORT.md` |
| 17 | Bộ tài liệu bàn giao đầy đủ (10 tài liệu) | Hoàn thành | `README.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `REQUIREMENTS_CHECKLIST.md`, `TEST_REPORT.md`, `CHANGELOG.md`, `.env.example`, `docs/*.md` |
