# TechPC Office 3D Premium

[Hướng dẫn chạy](HUONG-DAN.md) · [Slide thuyết trình](docs/TechPC-VanPhong3D.pptx) · [Kịch bản trình diễn 7 phút](docs/KICH-BAN-DEMO.md)

**Enterprise Digital Twin & Mini ERP** hỗ trợ tư vấn cấu hình PC, kiểm tra tương thích phần cứng 13 tiêu chí, quản lý kho, báo giá, đơn hàng, nhân sự & tiền lương, điều hành bằng giọng nói tiếng Việt và báo cáo tự động qua Zalo OA.

## Ban điều hành & Quy mô
- **Giám đốc:** Lưu Hoàng Thái (`NV-001`)
- **Phó giám đốc:** Tạ Quang Sơn (`NV-002`)
- **Khu vực chức năng:** 16 khu vực liên kết hành lang & cửa kính
- **Nhân sự:** 30 nhân viên (đầy đủ cơ cấu 13 vị trí)
- **Khách hàng mô phỏng:** 5–8 khách hàng di chuyển thực tế bằng A* Pathfinding
- **Tách biệt 2 giao diện:**
  - `/dashboard` — Trung tâm quản trị Mini ERP (không tải thư viện 3D)
  - `/office-3d` — Không gian Văn phòng 3D Digital Twin (lazy-loaded)

## Khởi chạy nhanh

```powershell
# 1. Cài đặt thư viện (trên Windows PowerShell dùng npm.cmd)
npm.cmd install

# 2. Tạo file cấu hình môi trường
Copy-Item .env.example .env

# 3. Chạy môi trường phát triển (Frontend :5173 + Backend API :3001)
npm.cmd run dev

# 4. Build & chạy production (Backend phục vụ cả dist/ trên :3001)
npm.cmd run build
npm.cmd start
```

## Tài khoản kiểm thử RBAC mặc định
| Tài khoản | Mật khẩu | Vai trò |
|---|---|---|
| `admin` | `Admin@123` | Quản trị hệ thống (Toàn quyền) |
| `director` | `TechPC@123` | Giám đốc (Lưu Hoàng Thái) |
| `vicedirector` | `TechPC@123` | Phó giám đốc (Tạ Quang Sơn) |
| `sales` | `TechPC@123` | Kinh doanh & Báo giá |
| `tech` | `TechPC@123` | Kỹ thuật & Lắp ráp |
| `warehouse` | `TechPC@123` | Thủ kho linh kiện |
| `accounting` | `TechPC@123` | Kế toán tài chính |
| `hr` | `TechPC@123` | Nhân sự & Tiền lương |
| `cskh` | `TechPC@123` | CSKH & Bàn giao |

## Kiểm thử & Chất lượng
```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run build
```
