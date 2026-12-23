# Báo cáo Kiểm thử & Nghiệm thu — TECHPC AUTONOMOUS ENTERPRISE (v3.0.0)

## 1. Kết quả Kiểm thử Tự động (Typecheck, Lint, Unit/Integration Tests, Production Build)
| Hạng mục | Lệnh chạy | Kết quả | Chi tiết thực tế |
|---|---|---|---|
| Type Check | `npm.cmd run typecheck` | **PASS (Exit 0)** | 0 lỗi TypeScript trên toàn bộ `src/`, `server/`, `shared/`, `tests/` |
| ESLint | `npm.cmd run lint` | **PASS (Exit 0)** | 0 lỗi lint trên toàn bộ mã nguồn |
| Unit & Integration Tests | `npm.cmd test` | **PASS (Exit 0)** | **5/5 bộ test, 19/19 test cases đạt 100%** |
| Production Build | `npm.cmd run build` | **PASS (Exit 0)** | Vite Frontend + Server TypeScript biên dịch sạch, tách gói Dashboard vs 3D |

### Chi tiết 5 Bộ Kiểm thử Tự động (`19/19 PASS`)
1. `tests/payroll.test.ts` (1 test): Kiểm chứng công thức tính lương thực nhận, phụ cấp, thưởng KPI, hoa hồng, tăng ca và khấu trừ bảo hiểm hợp lệ (10.5%).
2. `tests/compatibility.test.ts` (4 tests): Kiểm chứng đủ 13 tiêu chí tương thích phần cứng PC (Socket, Chipset, BIOS, DDR4/DDR5, Form Factor, GPU Clearance, PSU, 12V-2x6, Case, Tản nhiệt, M.2, Ngân sách, Tồn kho).
3. `tests/smartCity.test.ts` (3 tests): Kiểm chứng hệ thống Bãi đỗ xe thông minh 32 chỗ (không đỗ trùng ô), Giao thông tự động và Vòng đời khách hàng 21 trạng thái từ thành phố vào văn phòng.
4. `tests/api.integration.test.ts` (5 tests): Cách ly tuyệt đối `SIMULATION` vs `LIVE`, chặn âm kho & xuất trùng, đóng băng giá báo giá đã phát hành, phân quyền RBAC phiếu lương & Voice confirmation gate, báo cáo LabOps 10 phần & chống gửi trùng Zalo.
5. `tests/autonomous.test.ts` (6 tests mới cho V14–V20 & 11 lỗi hệ thống):
   - **V14 Working Time & Snapshot**: Đồng hồ `Asia/Ho_Chi_Minh`, tốc độ `x1..x60`, chuyển giờ `12:15` (`LUNCH_BREAK`), lưu và khôi phục `simulation_snapshots`.
   - **Bug Fix #1 & #2**: Chặn chuyển báo giá chưa duyệt (`PENDING_APPROVAL`) sang đơn hàng (`400`); chặn nhảy cóc hồ sơ trực tiếp sang `HANDOVER_COMPLETED` (`400`).
   - **V16 Event Engine & Emergency Meeting**: Quét sự kiện từ dữ liệu thật có khử trùng `event_key` (quét lần 2 trả về `0` sự kiện lặp), triệu tập họp khẩn cấp đúng trưởng bộ phận liên quan (`<= 10` ghế tại `ROOM_MEETING`) và kết thúc họp.
   - **V17 Smart HR & Payroll**: Chặn tính lương kỳ thiếu dữ liệu chấm công (không mặc định 26 công), tự động chấm công đi muộn (`08:25` -> muộn `25` phút), tổng hợp công tháng, khóa chỉnh sửa kỳ lương đã `PAID`, chặn chi lương 2 lần, bắt buộc `Mã chứng từ` khi chi lương `LIVE`, ẩn lương trên `/api/office-state` & `/api/dashboard/overview` đối với tài khoản `SALES`.
   - **V18 Voice Assistant 2.0**: Hiểu tiếng Việt không dấu (`"Kiem tra xem con bao nhieu RTX 5070"`), triệu tập họp khẩn cấp qua giọng nói, chuyển camera bãi đỗ xe, và hội thoại đa lượt hỏi lại mã hồ sơ còn thiếu (`"Chuyển hồ sơ sang phòng kỹ thuật"` -> `"PC-002"`).
   - **V19 Zalo Executive Bot 2.0**: Trạng thái trung thực (`NOT_CONFIGURED` khi chưa xác minh OA thật, tuyệt đối không báo giả `CONNECTED`), truy vấn ngôn ngữ tự nhiên 2 chiều (`"Còn bao nhiêu RTX 5070?"`), xác thực Webhook và chống xử lý trùng `msg_id`.

---

## 2. Kết quả Kiểm thử Trực tiếp trên Trình duyệt (`http://localhost:3001`)
- **Hiệu năng 3D & Độ ổn định**: Đạt **60 FPS** ổn định ở chế độ `Balanced` (mục tiêu ASUS TUF Gaming F15 FX507ZC4 / RTX 3050 Laptop / 16GB RAM), `0` lỗi Console/WebGL, `50/50` request API tại `/office-3d` thành công (`HTTP 200/201`).
- **Tình huống Đi làm (`07:40`)**: Đồng hồ vận hành chuyển về `07:40`, nhân viên xuất hiện từ bãi đỗ xe/vỉa hè ngoài phố, đi qua cổng chính vào quầy chấm công Lễ tân rồi về bàn làm việc.
- **Tình huống Nghỉ trưa luân phiên (`12:15`)**: Ánh sáng mặt trời chuyển sang buổi trưa, nhân sự nghỉ luân phiên theo ca ra Pantry/Lounge/sân trước, đảm bảo Lễ tân, Showroom, Kinh doanh, CSKH và Bảo hành luôn còn nhân sự trực.
- **Tình huống Họp khẩn cấp (`MTG-2026-001`)**: Triệu tập Giám đốc Lưu Hoàng Thái (`NV-001`), Phó giám đốc Tạ Quang Sơn (`NV-002`) và các trưởng bộ phận liên quan di chuyển vào `Phòng họp`, hiển thị bong bóng hội thoại chủ trì cuộc họp, camera tự động lấy nét vào `Phòng họp`.
- **Tình huống Tan làm & Tăng ca (`17:40`)**: Ánh sáng chuyển sang hoàng hôn, nhân sự giữ hồ sơ `P0/P1` ở lại tăng ca, nhân sự hoàn tất công việc di chuyển ra cổng/bãi xe rời công ty.
- **Khôi phục trạng thái sau khi tải lại trang (`F5`)**: Tải lại trình duyệt tại `/office-3d` khôi phục nguyên vẹn đồng hồ mô phỏng (`17:40`), trạng thái cuộc họp đang mở và góc nhìn 3D mà không mất nhiệm vụ.
- **Quy trình Phát lương V17**: Kiểm chứng đầy đủ 30 bản ghi chấm công ngày (gồm 2 nhân sự đi muộn: `NV-025` Trịnh Quốc Dũng muộn 21 phút, `NV-010` Bùi Tuấn Kiệt muộn 14 phút) -> Tổng hợp công tháng -> Kế toán tính lương -> Giám đốc phê duyệt -> Mô phỏng phát lương (`PAID`, mã `SIM-PAY-2026-12`).
- **Voice Assistant 2.0 & Zalo Bot 2.0**:
  - Lệnh Voice `"Cho tôi biết hôm nay ai đi làm muộn."` trả về chính xác danh sách 2 nhân viên đi muộn và số phút muộn.
  - Lệnh Voice `"Chuyển camera sang bãi đỗ xe."` điều khiển trực tiếp camera 3D bay tới Bãi đỗ xe thông minh.
  - Zalo Bot 2.0 kiểm thử nút `"Xác minh kết nối OA"` báo đúng trạng thái `NOT_CONFIGURED` khi chưa có token thật; truy vấn `"Ai đang làm việc?"` và `"Còn bao nhiêu RTX 5070?"` phản hồi chính xác kèm nhãn `TIN MÔ PHỎNG (SANDBOX)`.

---

## 3. Giới hạn Kỹ thuật & Cấu hình Môi trường Live
- **Kết nối Zalo OA thật**: Hệ thống đã hoàn thiện đầy đủ OpenAPI v3 (`/oa/message/cs`), OAuth v4 refresh, `/v2.0/oa/getoa` verification, Webhook SHA-256/HMAC và hàng đợi retry. Do chưa điền `ZALO_ACCESS_TOKEN` và `ZALO_OA_ID` thật vào `.env`, hệ thống hiển thị trung thực trạng thái `NOT_CONFIGURED` (không giả lập `CONNECTED`).
- **Voice LLM Adapter**: Mặc định vận hành bằng bộ phân tích ý định nội bộ `TechPC Vietnamese NLU 2.0 (Local)`. Có thể bật LLM ngoài bằng cách khai báo `VOICE_LLM_API_KEY` và `VOICE_LLM_BASE_URL` trong `.env`.
- **Chi trả lương ngân hàng**: Hệ thống không kết nối cổng chuyển tiền ngân hàng tự động; ở chế độ `LIVE`, kế toán bắt buộc nhập mã chứng từ thực tế (`UNC-...`) để đối chiếu kiểm toán.
