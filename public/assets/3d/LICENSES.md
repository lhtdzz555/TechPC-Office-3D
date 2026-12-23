# Danh mục Giấy phép Tài nguyên 3D (CC0 / Public Domain)

Toàn bộ tài nguyên 3D trong `public/assets/3d/` đều có giấy phép **CC0 1.0 Universal (Public Domain)**, hợp lệ cho sử dụng thương mại và doanh nghiệp mà không bị ràng buộc bản quyền.

## 1. Mô hình Nội thất & Trang trí glTF 1K — Poly Haven (CC0)
Nguồn tải tự động qua `scripts/download-director-assets.mjs` từ `https://api.polyhaven.com/files/<id>`:

| Mã tài nguyên (`models/<id>/`) | Tệp chính | Vai trò trong Phòng Giám đốc | Giấy phép |
|---|---|---|---|
| `wooden_table_02` | `wooden_table_02_1k.gltf` | Bàn làm việc gỗ tự nhiên PBR | CC0 1.0 (Poly Haven) |
| `modern_wooden_cabinet` | `modern_wooden_cabinet_1k.gltf` | Tủ gỗ lưu trữ hồ sơ / credenza | CC0 1.0 (Poly Haven) |
| `wooden_display_shelves_01` | `wooden_display_shelves_01_1k.gltf` | Kệ trưng bày phía sau bàn Giám đốc | CC0 1.0 (Poly Haven) |
| `mid_century_lounge_chair` | `mid_century_lounge_chair_1k.gltf` | Ghế da Giám đốc & ghế thư giãn cao cấp | CC0 1.0 (Poly Haven) |
| `modern_arm_chair_01` | `modern_arm_chair_01_1k.gltf` | Cặp ghế bành tiếp khách đối diện bàn Giám đốc | CC0 1.0 (Poly Haven) |
| `modern_coffee_table_01` | `modern_coffee_table_01_1k.gltf` | Bàn trà khu tiếp khách VIP trong phòng Giám đốc | CC0 1.0 (Poly Haven) |
| `potted_plant_01` | `potted_plant_01_1k.gltf` | Cây xanh nội thất chậu gốm #1 | CC0 1.0 (Poly Haven) |
| `potted_plant_02` | `potted_plant_02_1k.gltf` | Cây xanh nội thất lớn góc phòng #2 | CC0 1.0 (Poly Haven) |
| `desk_lamp_arm_01` | `desk_lamp_arm_01_1k.gltf` | Đèn bàn kim loại khớp xoay trên bàn Giám đốc | CC0 1.0 (Poly Haven) |
| `book_encyclopedia_set_01` | `book_encyclopedia_set_01_1k.gltf` | Bộ sách bìa cứng trưng bày trên kệ | CC0 1.0 (Poly Haven) |
| `brass_vase_01` | `brass_vase_01_1k.gltf` | Bình đồng trang trí cao cấp | CC0 1.0 (Poly Haven) |
| `marble_bust_01` | `marble_bust_01_1k.gltf` | Tượng đá cẩm thạch nghệ thuật trên kệ | CC0 1.0 (Poly Haven) |
| `mantel_clock_01` | `mantel_clock_01_1k.gltf` | Đồng hồ để bàn cổ điển trên tủ trưng bày | CC0 1.0 (Poly Haven) |

## 2. Vật liệu Bề mặt PBR 3-Map 1K (`diff`, `nor_gl`, `rough`) — Poly Haven (CC0)
| Mã vật liệu (`textures/<id>/`) | Các bản đồ (Maps) | Ứng dụng kiến trúc | Giấy phép |
|---|---|---|---|
| `rectangular_parquet` | `diff.jpg`, `nor_gl.jpg`, `rough.jpg` | Sàn gỗ parquet cao cấp Phòng Giám đốc | CC0 1.0 (Poly Haven) |
| `american_walnut_veneer` | `diff.jpg`, `nor_gl.jpg`, `rough.jpg` | Vách ốp gỗ óc chó (American Walnut) & lam trang trí | CC0 1.0 (Poly Haven) |
| `white_plaster_02` | `diff.jpg`, `nor_gl.jpg`, `rough.jpg` | Tường thạch cao sơn mịn & trần giật cấp | CC0 1.0 (Poly Haven) |

## 3. Ánh sáng Môi trường HDRI 1K — Poly Haven (CC0)
| Tệp (`hdri/`) | Mô tả | Giấy phép |
|---|---|---|
| `brown_photostudio_02_1k.hdr` | Studio HDRI 32-bit tạo phản xạ PBR chân thực trên da, gỗ óc chó, kính và đồng | CC0 1.0 (Poly Haven) |

## 4. Nhân vật 3D có Rig (Skeleton) & Animation Clips (`.glb`) — Public Domain / CC0
Đã kiểm tra cấu trúc nhị phân bằng `scripts/inspect-glb.mjs`:

| Tệp (`characters/`) | Nguồn gốc | Số tam giác | Xương (Joints) | Animation Clips có sẵn | Giấy phép |
|---|---|---|---|---|---|
| `director_sitting.glb` | Poly Pizza (`mQnGoME1ez` — Quaternius Suit Man) | `2,058` tris | `31` joints | `11` clips (`HumanArmature\|Man_Sitting`, `Man_Idle`, `Man_Standing`, `Man_Walk`, `Man_Clapping`...) | CC0 / Public Domain |
| `director_standing.glb` | Poly Pizza (`JFrLIKqvCH` — Quaternius Businessman) | `6,634` tris | `62` joints | `24` clips (`CharacterArmature\|Idle`, `Idle_Neutral`, `Walk`, `Interact`, `Wave`...) | CC0 / Public Domain |
