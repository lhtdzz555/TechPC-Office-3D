# Báo cáo Kiểm toán Hệ thống 3D & Trạng thái Nâng cấp GLB/glTF (`docs/3D_UPGRADE_STATUS.md`)

## 1. Kết quả Kiểm toán Hình học Cơ bản (Primitive Geometry Audit)
Đã rà soát toàn bộ thư mục `src/three/` để xác định các thành phần đang dựng bằng hình học cơ bản (`BoxGeometry`, `CylinderGeometry`, `CapsuleGeometry`, `SphereGeometry`):

| Tệp mã nguồn | `<boxGeometry>` | `<cylinderGeometry>` | Hình học cơ bản khác | Chi tiết thành phần cần thay thế bằng GLB/glTF |
|---|---:|---:|---:|---|
| `src/three/environment/RoomInteriors.tsx` | **53** | **8** | **9** | Bàn làm việc, ghế xoay, ghế da giám đốc, sofa, bàn trà, tủ hồ sơ, kệ kho, cây xanh chậu, màn hình, case PC mẫu trong 16 phòng |
| `src/three/environment/ReceptionMonument.tsx` | **20** | **16** | **10** | Quầy đá lễ tân, sofa chờ chữ L, ghế bành đơn, bàn trà tròn, đèn sàn vòm, chậu cây lớn sảnh chính |
| `src/three/environment/BuildingShell.tsx` | **20** | **1** | **6** | Tường bao, vách kính, khung cửa kính, sàn phân khu (phần kiến trúc tường/sàn giữ cấu trúc mesh phẳng nhưng cần nâng cấp lên vật liệu PBR 3-map thực tế: Diffuse + Normal + Roughness) |
| `src/three/characters/HumanoidActor.tsx` | **5** | **6** | **9** | Toàn bộ 30 nhân viên & 5–8 khách hàng đang ghép từ khối trụ/cầu/hộp và xoay khớp thủ công trong `useFrame` — cần thay bằng mô hình `.glb` có `SkinnedMesh` + `AnimationMixer` |

---

## 2. Tài nguyên 3D GLB/glTF & PBR Đã Tải Sẵn (`public/assets/3d/` — 89 tệp, 35.74 MB)
Đã viết và chạy thành công 2 công cụ tự động trong `scripts/`:
- `scripts/download-director-assets.mjs`: Tải trọn bộ asset CC0 cho Prototype Phòng Giám đốc.
- `scripts/inspect-glb.mjs`: Đọc trực tiếp cấu trúc binary `.glb` để kiểm tra số lượng tam giác, bộ xương (`skins`/`joints`) và danh sách `animations`.

### Danh mục đã sẵn sàng trong `public/assets/3d/` (chi tiết giấy phép tại `public/assets/3d/LICENSES.md`):
1. **13 mô hình nội thất & decor glTF 1K chuẩn PBR (Poly Haven CC0)**:
   - Nội thất chính: `wooden_table_02`, `modern_wooden_cabinet`, `wooden_display_shelves_01`, `mid_century_lounge_chair`, `modern_arm_chair_01`, `modern_coffee_table_01`.
   - Cây xanh & vật phẩm trang trí: `potted_plant_01`, `potted_plant_02`, `desk_lamp_arm_01`, `book_encyclopedia_set_01`, `brass_vase_01`, `marble_bust_01`, `mantel_clock_01`.
2. **3 bộ texture kiến trúc PBR 1K đủ `diff.jpg` + `nor_gl.jpg` + `rough.jpg` (Poly Haven CC0)**:
   - `rectangular_parquet` (sàn gỗ xương cá/parquet), `american_walnut_veneer` (gỗ óc chó ốp tường & bàn giám đốc), `white_plaster_02` (tường/trần thạch cao mịn).
3. **1 môi trường ánh sáng Studio HDRI 1K (Poly Haven CC0)**:
   - `brown_photostudio_02_1k.hdr` (nạp qua `RGBELoader` để tạo phản xạ ánh sáng chân thực).
4. **2 nhân vật `.glb` mặc vest công sở có Rig xương & Animation Clips (Poly Pizza CC0)**:
   - `director_sitting.glb`: 31 xương, 11 clip (có sẵn `HumanArmature|Man_Sitting`, `Man_Idle`, `Man_Walk`...).
   - `director_standing.glb`: 62 xương, 24 clip (có sẵn `CharacterArmature|Idle`, `Walk`, `Interact`, `Wave`...).

---

## 3. Báo cáo Minh bạch về Công cụ & Giới hạn Tài nguyên trên Máy hiện tại
Đúng theo yêu cầu *"Nếu thiếu công cụ hoặc tài nguyên 3D, hãy báo cáo cụ thể để tôi bổ sung thay vì tạo ra mô hình chất lượng thấp rồi xác nhận hoàn thành"*:

1. **Blender chưa được cài đặt trên máy (`Windows`)**:
   - Đã kiểm tra `PATH`, `C:\Program Files\Blender Foundation` và `AppData` — hiện chưa có `blender.exe` (và Python `3.14.6` trong `D:\Anaconda` chưa có wheel `bpy`).
   - Nếu cần chỉnh sửa/xuất thêm asset tùy chỉnh bằng Blender CLI, có thể cài nhanh qua `winget install BlenderFoundation.Blender` hoặc cung cấp đường dẫn `blender.exe` nếu đã cài ở ổ đĩa khác.
2. **Chất lượng mô hình Nhân vật 3D CC0 (Stylized Low-Poly vs Photorealistic)**:
   - Các kho CC0 tải trực tiếp không cần tài khoản (Poly Pizza / Quaternius) chỉ cung cấp nhân vật công sở dạng **stylized low-poly** (`director_sitting.glb`, `director_standing.glb` — có đầy đủ rig xương và animation mượt, tốt hơn hẳn nhân vật ghép khối trụ hiện tại, nhưng chưa phải người thật chi tiết cao kiểu Mixamo / ReadyPlayerMe / Avaturn).
   - Nếu muốn nhân vật người thật (photorealistic/semi-realistic), người dùng có thể bỏ thêm file `.glb` (từ Mixamo, ReadyPlayerMe, Sketchfab CC-BY/Royalty-Free) vào `public/assets/3d/characters/`.
3. **Asset đặc thù ngành máy tính (Case PC Gaming RGB kính cường lực, màn hình cong Ultrawide, bàn Giám đốc chữ L hiện đại)**:
   - Kho CC0 Poly Haven rất mạnh về ghế da, sofa, bàn gỗ, tủ kệ, cây xanh, đồ trang trí quét 3D thật (photogrammetry), nhưng chưa có sẵn file `.glb` Case PC Gaming RGB hay màn hình máy tính hiện đại.
   - Trong Prototype Phòng Giám đốc sắp dựng, toàn bộ ghế, bàn trà, tủ kệ, cây xanh, đèn bàn, sách, tượng, đồng hồ sẽ dùng **100% mô hình glTF Poly Haven**, kết hợp bàn Giám đốc ốp veneer `american_walnut_veneer` PBR 3-map (hoặc thay ngay bằng `.glb` bàn chữ L / màn hình / PC nếu người dùng bổ sung file).

---

## 4. Lộ trình Thực hiện Tiếp theo (Sẵn sàng Triển khai Ngay)

### Giai đoạn 1 (Ưu tiên hiện tại — Chờ lệnh thực thi & nghiệm thu của bạn)
Dựng **riêng Prototype Phòng Giám đốc (`Lưu Hoàng Thái — NV-001`)** đạt chất lượng cao nhất trên `/office-3d` (có nút chuyển đổi nhanh `Phòng Giám đốc GLB (Prototype)` <-> `Toàn văn phòng (16 khu vực)` trên thanh công cụ, giữ nguyên 100% nghiệp vụ ERP và 30 nhân sự):
1. `src/three/assets/GltfAsset.tsx`: Bộ nạp glTF/GLB tái sử dụng, tự động chuẩn hóa tâm đáy (`Box3` grounding), bật `castShadow`/`receiveShadow`, cấu hình anisotropy cho texture PBR và cache bộ nhớ.
2. `src/three/assets/RiggedCharacterGLB.tsx`: Bộ nạp nhân vật `.glb` dùng `SkeletonUtils.clone`, chuẩn hóa chiều cao `1.74m`, điều khiển `AnimationMixer` chuyển đổi mượt giữa `Man_Sitting`, `Idle`, `Walk`, `Interact`.
3. `src/three/director/DirectorOfficePrototype.tsx`: Không gian Phòng Giám đốc tỷ lệ kiến trúc chuẩn (`7.2m × 6.2m × cao 3.2m`), ánh sáng `brown_photostudio_02_1k.hdr`, sàn parquet PBR 3-map, vách gỗ óc chó PBR 3-map, cửa kính khung đen mờ, 13 mô hình nội thất/cây xanh/decor glTF Poly Haven và nhân vật Giám đốc Lưu Hoàng Thái có rig & animation ngồi làm việc + nhân sự đứng trao đổi.
4. Build, kiểm thử tự động, mở trình duyệt chụp ảnh đối chiếu và giữ server chạy tại `http://localhost:3001` để bạn kiểm tra trực tiếp.

### Giai đoạn 2 (Chỉ thực hiện sau khi bạn hài lòng với Phòng Giám đốc)
Áp dụng cùng chuẩn kiến trúc GLB/glTF + PBR 3-map + Rigged Characters cho toàn bộ **16 khu vực chức năng** (Sảnh lễ tân giảm khoảng sàn trống, Showroom PC Gaming, Kinh doanh, CSKH, Báo giá, Kế toán, Nhân sự, Phó giám đốc, Phòng họp, Kỹ thuật, Kho, Lắp ráp, Bảo hành, Khu nghỉ ngơi, Pantry) và toàn bộ **30 nhân viên + 5–8 khách hàng**.
