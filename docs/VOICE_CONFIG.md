# Hướng dẫn cấu hình & sử dụng TechPC Voice Assistant

## 1. Kiến trúc Voice Assistant
- **Frontend (`src/components/assistant/VoiceAssistantDrawer.tsx`)**:
  - Sử dụng Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition` với `lang = 'vi-VN'`) để chuyển giọng nói tiếng Việt thành văn bản.
  - Sử dụng `window.speechSynthesis` (`vi-VN`) để đọc phản hồi bằng giọng nói (có nút bật/tắt).
  - Luôn cung cấp **ô nhập văn bản thay thế** và các nút lệnh mẫu khi trình duyệt không hỗ trợ SpeechRecognition.
- **Backend (`server/services/voiceService.ts`)**:
  - Phân tích ý định câu lệnh và thực thi hoàn toàn qua các Service nghiệp vụ có kiểm tra quyền `RBAC` và ghi `audit_logs`.
  - Không cấp quyền cho mô hình AI sửa trực tiếp Database.

## 2. Các nhóm câu lệnh hỗ trợ
1. `"Giao phòng kinh doanh tư vấn PC Gaming 30 triệu."`
2. `"Kiểm tra tồn kho RTX 5060 Ti."`
3. `"Chuyển hồ sơ PC-002 sang phòng kỹ thuật."`
4. `"Cho tôi xem nhân viên đang rảnh."`
5. `"Kiểm tra báo giá chờ duyệt."`
6. `"Cho tôi xem tổng lương tháng này."` *(Yêu cầu quyền `payroll:read_all`)*
7. `"Chuyển camera đến phòng giám đốc."` *(Hỗ trợ toàn bộ 16 khu vực)*
8. `"Gửi báo cáo hôm nay qua Zalo."` *(Yêu cầu quyền `zalo:send_report`)*

## 3. Cơ chế xác nhận thao tác nhạy cảm
Các lệnh liên quan đến phê duyệt báo giá, duyệt bảng lương, hủy đơn hoặc xuất kho sẽ trả về `requiresConfirmation: true` và `confirmationId`, buộc người dùng xác nhận trên giao diện trước khi gọi `POST /api/voice/confirm`.
