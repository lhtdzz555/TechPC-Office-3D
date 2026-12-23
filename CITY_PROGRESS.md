# Tiến độ Nâng cấp — TECHPC AUTONOMOUS ENTERPRISE (v3.0.0)

- [x] Sao lưu mã nguồn (`tag: backup-before-autonomous-v14-v20`) và cơ sở dữ liệu SQLite vào `backups/`.
- [x] Migration SQLite an toàn (`server/db/migrations.ts`) bổ sung `work_time_config`, `daily_attendance_logs`, `salary_adjustments`, `enterprise_events`, `enterprise_meetings`, `simulation_snapshots`.
- [x] **V14 – Smart Working Time System**: Đồng hồ `Asia/Ho_Chi_Minh`, Real-time & Simulated, `x1..x60`, tua giờ/ngày, 12 khung giờ vận hành, đồng bộ ánh sáng/giao thông/nhân sự.
- [x] **V15 – Intelligent Employee Life System**: 15 trạng thái nhân sự, đi làm từ phố/bãi xe -> chấm công -> làm việc -> nghỉ trưa luân phiên -> tăng ca/tan làm, bỏ đi lại ngẫu nhiên.
- [x] **V16 – Emergency Meeting & Event System**: 9 loại cuộc họp, quét sự cố dữ liệu thật khử trùng `event_key`, triệu tập đúng trưởng bộ phận vào 10 ghế `ROOM_MEETING`.
- [x] **V17 – Smart HR, Attendance & Payroll**: Chấm công tự động, không mặc định 26 công khi thiếu dữ liệu, tách hoa hồng theo tháng, khóa kỳ `PAID`, chặn chi lương 2 lần, bắt buộc chứng từ ở `LIVE`, ẩn lương theo RBAC.
- [x] **V18 – TechPC Intelligent Voice Assistant 2.0**: Tiếng Việt có dấu & không dấu, đa lượt, nút ngắt lời TTS & tắt Mic, xem trước lệnh nhạy cảm, adapter LLM qua `.env`.
- [x] **V19 – Zalo Executive Bot 2.0**: Chuẩn Zalo OA OpenAPI v3 + OAuth v4 refresh + `/v2.0/oa/getoa` verify, Webhook 2 chiều có xác thực chữ ký & khử trùng, 5 trạng thái trung thực, cách ly tuyệt đối Simulation.
- [x] **V20 – Autonomous Enterprise Control Center**: Trung tâm điều hành trực tiếp trên `/dashboard` đồng bộ thời gian thực với `/office-3d` và SQLite.
- [x] Sửa toàn bộ 11 lỗi hệ thống & vượt qua 100% kiểm thử (`typecheck`, `lint`, `19/19 tests`, `build`, E2E Browser 60 FPS).
