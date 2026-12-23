# Hướng dẫn mở rộng phòng ban, nhân viên, linh kiện & kịch bản

## 1. Thêm phòng ban mới
1. Thêm `DepartmentId` vào `shared/types.ts`.
2. Thêm thông tin phòng vào danh sách `DEPARTMENTS` trong `server/db/seed.ts`.
3. Khai báo tọa độ vùng (`xMin, xMax, zMin, zMax`), cửa (`doorways`), góc camera (`cameraPos, cameraTarget`) trong `src/three/config/officeLayout.ts`.
4. Bổ sung node đường đi vào `NAV_GRAPH` trong `src/three/navigation/pathfinding.ts` và nội thất vào `RoomInteriors.tsx`.

## 2. Thêm nhân viên mới
Bổ sung phần tử mới vào mảng `EMPLOYEES_30` trong `server/db/seed.ts` (với `seatX`, `seatZ`, `seatRotY`, `departmentId`, `baseSalary`, `kpiScore`). Hệ thống tự động tạo chấm công, bảng lương và render nhân vật 3D tại ghế tương ứng.

## 3. Thêm linh kiện PC mới
Thêm qua API `POST /api/components` hoặc trực tiếp trên giao diện `Kho & kỹ thuật > Linh kiện` hoặc bổ sung vào `COMPONENTS_52` trong `server/db/seed.ts`. Bộ kiểm tra 13 tiêu chí sẽ tự động đọc `specs` để kiểm tra tương thích và đề xuất thay thế.

## 4. Thêm kịch bản nghiệp vụ mới
Thêm bản ghi vào bảng `scenario_templates` (`server/db/seed.ts`). Mọi kịch bản đều đi qua `workflowService.ts` dựa trên dữ liệu thực tế của hồ sơ, không cần sửa code xử lý chung.
