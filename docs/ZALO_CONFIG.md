# Hướng dẫn cấu hình TechPC Zalo OA Executive AI Bot

## 1. Biến môi trường (`.env`)
Cấu hình các biến sau khi triển khai kết nối Zalo Official Account thật:
```env
ZALO_OA_ID=your_oa_id
ZALO_APP_ID=your_app_id
ZALO_APP_SECRET=your_app_secret
ZALO_ACCESS_TOKEN=your_oa_access_token
ZALO_REFRESH_TOKEN=your_oa_refresh_token
ZALO_WEBHOOK_SECRET=your_webhook_hmac_secret
ZALO_API_BASE_URL=https://openapi.zalo.me/v3.0
REPORT_TIMEZONE=Asia/Ho_Chi_Minh
```
Khi chưa có token thật, hệ thống tự động chạy ở chế độ `ADAPTER_READY` / `NOT_CONFIGURED` và gửi vào Sandbox log nội bộ (`zalo_messages`), tuyệt đối không dùng token mẫu như thông tin xác thực thật.

## 2. Bảo mật Webhook & Chống gửi trùng
- Webhook `POST /api/zalo/webhook` kiểm tra chữ ký `HMAC-SHA256` qua header `X-ZEvent-Signature`.
- Chỉ các `recipientId` được bật trong danh sách Whitelist (`Cài đặt > Zalo OA OpenAPI`) mới được phép nhận báo cáo hoặc gửi truy vấn.
- Mỗi bản tin định kỳ sử dụng `dedupe_key` duy nhất trong SQLite để chống gửi trùng.

## 3. Lịch báo cáo tự động (`Asia/Ho_Chi_Minh`)
- `08:00` Morning Executive Brief
- `12:00` Midday Progress Report
- `17:00` Daily Executive Brief (10 phần chuẩn LabOps)
- Cuối tuần: Weekly Executive Brief
- Cuối tháng: Monthly Business Report
- `P0`: Critical Alert khi phát sinh hồ sơ quá hạn P0
