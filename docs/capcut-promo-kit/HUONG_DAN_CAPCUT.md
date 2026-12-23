# Hướng dẫn dựng Video giới thiệu TechPC Office 3D trên CapCut (1 phút 33 giây)

Tôi **không thể điều khiển trực tiếp giao diện ứng dụng CapCut**, vì vậy tôi đã tạo sẵn toàn bộ **bộ tài nguyên chuẩn CapCut 1920×1080** ngay trong thư mục này:

- `01_intro.png` → `09_outro.png`: 9 khung hình chuẩn Full HD 16:9 đồng bộ màu TechPC.
- `subtitles_vi.srt`: file phụ đề tiếng Việt đã căn sẵn mốc thời gian (`00:00 → 01:33`).
- `voiceover_vi.txt`: lời thuyết minh tiếng Việt tách theo từng cảnh để dán vào **CapCut → Text to Speech**.

## Các bước ghép nhanh trong CapCut (khoảng 3 phút)

1. Mở **CapCut** → **Create project** → Tỷ lệ **16:9**.
2. Kéo 9 ảnh `01_intro.png` → `09_outro.png` vào **Timeline** đúng thứ tự (hoặc đặt làm ảnh bìa rồi chèn clip quay màn hình `http://localhost:3001/office-3d` vào giữa các cảnh 2–7).
3. Vào **Captions → Import captions** → chọn file `subtitles_vi.srt` để tự lên toàn bộ phụ đề đúng nhịp.
4. Bấm vào từng dòng phụ đề hoặc dán nội dung trong `voiceover_vi.txt` → chọn **Text to speech → Tiếng Việt** (khuyên dùng giọng nam trầm/rõ ràng) hoặc tự thu âm.
5. Thêm **Transitions** (*Dissolve* hoặc *Zoom In*, `0.4s`) giữa các cảnh.
6. Thêm **Music** công nghệ nhẹ (âm lượng `15%–20%`) và **Sound Effect** *Bell/Ting* ở cảnh **05** (`00:43–00:55`).
7. **Export:** `1080p`, `30fps` (hoặc `60fps`), định dạng `MP4`.

## Bảng thời lượng & Gợi ý cảnh quay màn hình

| Cảnh | File ảnh | Thời gian | Thời lượng | Gợi ý cảnh quay thật chèn kèm |
|---|---|---|---|---|
| 01 | `01_intro.png` | `00:00:00 → 00:00:08` | 8s | Mở cảnh intro hoặc overlay trên góc quay toàn cảnh thành phố (CITY_OVERVIEW). |
| 02 | `02_smart_city.png` | `00:00:08 → 00:00:18` | 10s | Chèn clip quay màn hình http://localhost:3001/office-3d ở góc CITY_OVERVIEW và MAIN_GATE (10 giây). |
| 03 | `03_showroom.png` | `00:00:18 → 00:00:28` | 10s | Quay màn hình mở ShowroomProductModal, xoay 360° rồi nhấn nút Đặt mua bộ này. |
| 04 | `04_car_demo.png` | `00:00:28 → 00:00:43` | 15s | Quay trực tiếp đoạn xe SUV chạy vào barrier đỗ xe và khách đi qua cửa kính trượt vào sảnh. |
| 05 | `05_payment_handover.png` | `00:00:43 → 00:00:55` | 12s | Quay đúng khoảnh khắc popup Ting-ting! hiện lên và cảnh khách + CSKH bê thùng PC ra xe SUV. |
| 06 | `06_meeting_voice.png` | `00:00:55 → 00:01:06` | 11s | Quay cảnh phòng họp ROOM_MEETING khi họp khẩn, để rõ thanh phụ đề sóng âm bên dưới. |
| 07 | `07_hr_excel.png` | `00:01:06 → 00:01:17` | 11s | Quay màn hình /dashboard tab Nhân sự & Lương, sau đó mở file TechPC_BangLuong_*.xls trên Excel. |
| 08 | `08_quality.png` | `00:01:17 → 00:01:25` | 8s | Hiển thị thẻ chất lượng trong 8 giây kèm nhạc nền đẩy nhẹ lên cao trào. |
| 09 | `09_outro.png` | `00:01:25 → 00:01:33` | 8s | Outro 8 giây, fade-out nhạc nền và màn hình đen nhẹ. |