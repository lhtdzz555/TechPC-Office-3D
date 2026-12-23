# TechPC Office 3D 4.0.0 · Kiểm thử ngày 21/12/2026

**Đạt 352/352 bài trong 19 tệp.** ESLint, TypeScript và bản dựng đều thành công. Vite cảnh báo gói Three.js 928 kB trước khi nén gzip. Đây là điểm cần theo dõi khi tải cảnh trên máy yếu.

## Kiểm tra trực tiếp trên trình duyệt với dữ liệu thử riêng

| Thao tác | Kết quả quan sát |
| --- | --- |
| Gọi họp từ Dashboard về việc đổi linh kiện cho PC-002 rồi mở 3D | Số người tới phòng tăng từ 0 lên 2 rồi 5/5. Vẫn hiển thị 30 nhân viên và 1 khách. |
| Nhập kết luận tại 3D rồi kết thúc họp | Dashboard hiển thị đúng nội dung và 4 đầu việc. Hoàn thành việc của kho thì còn 3. |
| Chạy và dừng trình diễn | Từ 09:16 chuyển về 07:30, dừng thì trở lại 09:16. Đã kiểm tra đủ 8 mốc qua API. |
| Kiểm tra phiên nội bộ 5373 | API trả về 4.0.0, localOnly bật. Hai trang cùng các tệp giao diện chính trả HTTP 200. |

## Phạm vi bổ sung

- Đồng bộ lại hạn hồ sơ khi tua đồng hồ, chặn thao tác từ tab có giờ cũ. Kiểm tra việc sau họp, hủy họp sớm, xử lý tồn kho và đếm hồ sơ theo người.
- Phân biệt ngày thu tiền với ngày tạo đơn. Kiểm tra ngữ cảnh hội thoại, khoản còn thiếu, chấm công, tăng ca và chặn báo cáo lương lỗi thời.
- Thử phục hồi hai bản sao SQLite vào thư mục riêng. Kiểm tra tính toàn vẹn và khóa ngoại. Không thay dữ liệu gốc bằng bản phục hồi.
- Chưa thử thu âm trực tiếp trên Cốc Cốc hoặc gửi Zalo thật trong lượt này. Không thực hiện chi lương thật. Kiểm thử tự động không bao quát mọi góc camera, mọi thiết bị và mọi tình huống mạng.

---

# TechPC Office 3D 3.9.1 · Kiểm thử ngày 21/12/2026

**Kết quả** 336/336 bài kiểm thử tự động trong 18 tệp đã qua. TypeScript, ESLint và dựng bản chạy đều thành công. Bộ kiểm thử gốc có 318 bài. Bản này bổ sung 17 bài về công, lương, hồ sơ, kho và báo giá cùng một bài gồm 180 tình huống kết thúc cuộc họp giữa chừng.

| Nhóm | Số bài | Phạm vi |
|---|---:|---|
| Di chuyển và cảnh 3D | 174 | Đến và về theo ca, lối đi, cổng, tránh va chạm, phòng họp, mái và cảnh thành phố |
| Đồng bộ | 65 | Dashboard, trạng thái cảnh, cập nhật theo chế độ dữ liệu và kết nối nhận sự kiện |
| Báo cáo, giọng nói và Bot | 60 | Xử lý lệnh, lập báo cáo, kết nối thử và kiểm soát gửi |
| Nghiệp vụ, API và quy trình | 37 | Kiểm tra cấu hình, luồng công việc, kho, báo giá, công và lương |

## Các lỗi đã tái hiện và sửa

- Trên bản sao dữ liệu tháng 12, LIVE có 30 dòng 26 công mặc định và không có nhật ký ngày. Đã loại các dòng khởi tạo khỏi phép tính. Giữ nguyên bản ghi gốc, đối chiếu mã nhân viên, số ngày, loại ca, dấu vết chỉnh sửa và trạng thái đã chi. Nếu có công thật trùng hoàn toàn mẫu khởi tạo cũ và thiếu dấu vết, nhân sự cần đối chiếu trước khi chốt kỳ.
- Từng chỉ cộng ngày đầu tiên khi tổng hợp lại. Đã thử ghi nhiều ngày, cộng giờ bổ sung, giữ dòng nhập tay, chặn sửa số giờ từ dữ liệu cũ, sửa sau duyệt, chứng từ lặp và sửa kỳ đã trả. LIVE bỏ qua người chưa có bản ghi công hợp lệ.
- 11 bài thử mới từng trả kết quả sai ở khâu nhận dữ liệu kinh doanh. Đã chặn số lượng sai, linh kiện thiếu hoặc trùng, mã giữ và hủy giữ hàng không khớp, giá âm, chiết khấu sai và thuế suất ngoài khoảng.
- Trước đây Dashboard tải sẵn gói Three.js. Bản mới chỉ tải gói này khi vào cảnh 3D. Vite vẫn cảnh báo kích thước gói đồ họa khoảng 928 kB trước khi nén.

## Kiểm tra trực tiếp

- Đăng nhập tài khoản thử trên máy chủ dùng SQLite trong bộ nhớ. Chọn Live, ghi giờ 07:58 và 12:00 cho NV-007, tổng hợp hai lần, kiểm tra một dòng công, tính một phiếu nháp. Đi tới Văn phòng 3D rồi trở về Dashboard vẫn có một dòng công và một phiếu nháp. Cảnh WebGL hiện ra và phiên kiểm tra không ghi nhận lỗi console.
- Ba nhóm họp ở 20, 60 và 144 khung hình/giây, hai mức tốc độ, ngắt sau 1 đến 10 giây. 180/180 lần về đúng bàn. Bài kiểm thử hành trình đầy đủ còn kiểm tra va chạm, đi đúng đường và ghế riêng.
- Trên bản sao cơ sở dữ liệu, cả hai chế độ qua kiểm tra SQLite. 30 phiếu đã chi trong chế độ thử giữ nguyên trạng thái. Kỳ LIVE thiếu công bị chặn. Không phát lương hay gửi tin thật để thử.

## Trước khi vận hành thật

1. Chốt quy tắc tính hoa hồng. Truy vấn hiện nhóm tiền đã thu theo người đang giữ hồ sơ và tháng tạo đơn. Chuyển hồ sơ sau bán hàng có thể làm thay đổi người được tính. Cần quyết định người chốt đơn hay nhóm được hưởng, tháng tạo đơn hay tháng thu tiền.
2. Kiểm tra nhận giọng nói bằng micro thật trên Cốc Cốc, quyền truy cập thiết bị và một tin nhắn gửi đến đúng người nhận trên Zalo. Các bài thử tự động không chứng minh khả năng giao tin bên ngoài.
3. Không dùng tài khoản mẫu hoặc khóa bí mật mặc định khi triển khai với dữ liệu thật. Kiểm tra thêm thời lượng làm việc, ca riêng, trường hợp thiếu giờ ra và các quy tắc tính công trước khi duyệt lương.

---

# TechPC Office 3D 3.9 · 21/12/2026

318/318 kiểm thử trong 17 tệp đã qua, bao gồm 15 kiểm thử mới về phòng họp. TypeScript, ESLint và bước dựng bản chạy thành công. Vite vẫn cảnh báo về kích thước gói Three.js.

- Đã tái hiện kẹt cửa với NV-001, NV-002, NV-022, NV-023 và NV-011 ở tốc độ cao trên bản 3.8. Các lộ trình trước đây đi chéo tại cửa.
- Đã thử nhóm 5 và 10 người đi từ bàn đến ghế họp và trở lại ở 20, 30, 60, 90, 144 và 165 FPS với tốc độ x1, x5, x10 và x60. Kiểm tra khoảng cách giữa người, đường đi, vận tốc và vị trí cuối.
- Đã kiểm tra lần lượt phát biểu, hướng nhìn, người chủ trì, hồ sơ quá hạn, mã hồ sơ được chỉ định và kết thúc cuộc họp.
- Thử trực tiếp trên trình duyệt với cơ sở dữ liệu tạm. Nhập chủ đề đổi nguồn máy rồi triệu tập 5 nhân viên trong ảnh. Quan sát 0/5, 4/5 rồi 5/5. Thấy Lưu Hoàng Thái hỏi về PC-002 quá hạn, Nguyễn Trọng Nghĩa phản hồi về tồn kho. Sau khi kết thúc, phòng trống, còn 30 nhân viên và 6 khách trong văn phòng. Sau đó đã bổ sung câu thoại riêng về nguồn máy và chạy lại toàn bộ kiểm thử.

Phạm vi kiểm tra di chuyển tự động dùng tốc độ cố định trong từng lượt. Cuộc họp hiển thị chữ theo mẫu, không phát âm thanh. Không gửi tin Zalo thật để kiểm thử.

# TechPC Office 3D 3.8 · 21/12/2026

## Kết quả

Đạt 303/303 kiểm thử Vitest trong 16 tệp, bao gồm 65 kiểm thử bổ sung ở sync38.test.ts và syncClient.test.ts. Đã chạy npm run typecheck, npm run lint và npm run build thành công. Gói Three.js 934 kB trước gzip vượt ngưỡng cảnh báo của Vite, có thể làm lần tải đầu lâu hơn.

## Thử hai tab trên trình duyệt trong ứng dụng

Dùng cơ sở dữ liệu thử trong bộ nhớ, tài khoản quản trị và ngày làm việc 21/12/2026. Các thao tác sau được quan sát trong quá trình phát triển bản 3.8, sau đó chạy lại kiểm thử tự động trên mã cuối.

| Thao tác | Kết quả quan sát được |
| --- | --- |
| Chạy Gaming 4K từ 3D | Dashboard tăng từ 7 lên 8 hồ sơ, tìm được SCEN-008 |
| Chuyển SCEN-008 từ Kinh doanh sang Kỹ thuật | Dashboard hiện Lý Hoàng Phúc, nhật ký 3D ghi đúng mã và ROOM_TECH |
| Họp từ Dashboard | 3D hiện đủ 5/5 người họp, vẫn còn 30 nhân viên và 2 khách trong cảnh |
| Kết thúc họp từ 3D | Dashboard trở lại trạng thái có thể triệu tập |
| Tốc độ x5, tạm dừng và tiếp tục, chuyển 12 giờ 15 và 9 giờ 15 | Hai màn hình nhận thay đổi mà không cần tải lại trang |
| Chuyển Simulation sang LIVE rồi trở về | LIVE dùng giờ thực, Simulation giữ tốc độ và thời điểm riêng |
| Chuyển 3D sang Dashboard rồi quay lại cùng tab | Số nhân viên và khách giữ nguyên trong lần kiểm tra |

Đã mở các phân hệ Kinh doanh, Kho và kỹ thuật, Nhân sự và lương, Tài chính, Trợ lý, Báo cáo và Cài đặt. Việc mở từng phân hệ kiểm tra tải giao diện, chưa bao phủ từng nút và từng vai trò.

## Kiểm thử tự động

- Kiểm tra 24 API đọc ở mỗi chế độ với tài khoản quản trị, bao gồm trạng thái văn phòng, khách, hồ sơ, linh kiện, nhà cung cấp, giao dịch, lương, chấm công và báo cáo. Kiểm tra phản hồi JSON và trạng thái HTTP.
- Hai kết nối nhận cùng sự kiện, chế độ khác không nhận nhầm. Loại số liệu 3D không hợp lệ, cũ hoặc thuộc lịch khác. Kiểm tra 6 mức tốc độ.
- Kiểm tra hồ sơ 14 bước, ghế ngồi của 30 nhân viên, tồn kho sau giữ hàng, cập nhật đồng thời, trùng khách, trùng chứng từ, phiên bản báo giá, QA, thu tiền từng phần và bảo hành.
- Kiểm tra giờ vào và ra, người nghỉ phép, lịch chồng lấn, xung đột chỉnh sửa và phân công khi không có lễ tân. Kiểm tra bấm đúp, thử lại sau lỗi và phản hồi cũ khi đổi chế độ.

## Phạm vi

Các giao dịch dùng dữ liệu thử. Chưa kiểm tra âm thanh mic thật, gửi Zalo ra ngoài, chi tiền thật, từng thao tác xuất tệp hay mọi góc camera trên Cốc Cốc. Số liệu trong cảnh cần cửa sổ 3D đang hoạt động. Sau 30 giây không nhận dữ liệu mới, Dashboard không dùng số cũ như số trực tiếp.

# Bản sửa mái 3.7 · 20/12/2026

Đã chạy 238 kiểm thử trong 14 tệp, bao gồm 26 kiểm thử cho mái và góc máy. TypeScript, ESLint và bước dựng bản chạy đều thành công. Vite cảnh báo về kích thước gói Three.js.

Đã kiểm tra trực quan trong cảnh thử dùng các thành phần 3D của dự án ở bốn góc, mặt tiền, sát vách kính và từ trên cao. Đã thử Tự động, Hiện mái và Ẩn mái, kiểm tra nhãn phòng khi đóng và mở mái. Máy chủ tại cổng 5371 đã trả về trang và mã 3D mới.

# Bản 3.7 · 20/12/2026

212 kiểm thử qua 13 tệp. Đã thử 8 loại báo cáo và lời nhắn với Bot API giả lập. Lệnh mic dùng dữ liệu Văn phòng 3D khi đang mở LIVE, tự gửi một lần và không tạo xác nhận. Kiểm thử loại bỏ câu phủ định, truy vấn, sai tháng, sai quyền, người nhận khác và mã nhân viên không có dữ liệu. Kiểm tra lệnh trùng, thiếu mã phản hồi, giới hạn độ dài từng tin và giữ nguyên bảng lương sau gửi. Các lần thử không gửi nội dung thật tới Zalo và không dùng mic vật lý.

# Bản 3.6 · 20/12/2026

185 kiểm thử qua 13 tệp. Các ca mới kiểm tra 8 mẫu báo cáo, tách lời nhắn khỏi lệnh, ngày nghỉ, tháng lương, mã nhân viên, phân quyền, hủy, sai môi trường, thay đổi trạng thái sau xem trước, chia tin và chống xác nhận lặp. Kiểm thử gửi dùng Bot API giả lập và SQLite trong bộ nhớ. Không có thao tác trả lương hay gửi tin thật trong bộ kiểm thử.

# Kiểm thử TechPC Office 3D 3.5

Ngày 19/12/2026. Kiểm thử trên Windows với Node.js 24, cơ sở dữ liệu kiểm thử tách biệt.

- 152 bài kiểm thử tự động trong 11 tệp đã đạt. TypeScript và ESLint đã đạt.
- Đã kiểm tra 30 vị trí, đường đi, 10 ghế họp, luồng 8 khách, độ cao bậc và khoảng trống qua cổng.
- Kiểm tra quy trình 14 bước, phân công, giữ kho, hoàn tác khi thiếu hàng, kiểm thử QA, thu tiền và tiếp nhận bảo hành.
- Bản 3.4 đã chạy 12 kịch bản qua API trên dữ liệu thử. Không dùng hồ sơ thật cho thử nghiệm này.
- Phần kiểm thử tự động kiểm tra tọa độ và trạng thái. Chất lượng hình ảnh trên GPU người dùng, dịch vụ Zalo OA và nhận diện giọng nói cần kiểm tra riêng.

Để chạy lại từ mã nguồn, dùng npm ci, npm run typecheck, npm run lint, npm test và npm run build.


## Kiểm tra bản 3.4

- Chạy thử 30 nhân viên cùng giờ và lệch giờ. Kiểm tra chấm công, chỗ ngồi, khoảng cách giữa người, chủ xe và việc trả ô đỗ sau khi tan ca.
- Chạy thử cả chiều đến lẫn chiều về cho khách đi bộ, đi ô tô, xe máy, taxi và xe buýt với năm mức thời gian dừng ở quầy.
- Kiểm tra khách và nhân viên nói luân phiên, dừng trao đổi khi rời quầy. Kiểm tra thực tế tên, bong bóng và bảng Hiển thị trên trình duyệt tích hợp.
- Phạm vi mô phỏng giới hạn trong khu phố. Chuyển lên và xuống xe sử dụng thay đổi trạng thái tại điểm dừng. Chưa mô phỏng nội thất xe, toàn tuyến buýt hoặc địa chỉ nhà. Lời thoại mẫu không đại diện cho hội thoại khách hàng thật.

## Kiểm tra bản 3.5 ngày 19/12/2026

- Trong trình duyệt tích hợp, thử hai lần họp khẩn, kết thúc sớm và tự kết thúc. Lần thứ hai vẫn thấy 30 nhân viên trên bản đồ gồm 5 người họp và 25 người làm việc. Sáu mã khách được giữ nguyên, không có mã trùng. Sau cuộc họp, cả 30 người trở về vị trí làm việc.
- Từ 07:40 đến 08:11 chưa đón khách. Lúc 08:18 có một khách đang đến, chưa vào trong tòa nhà. Kiểm tra ngừng đón khách giờ trưa và cuối ca. Lúc 17:25 còn hai khách trên đường về. Kiểm tra lại bước nhảy từ 17:45 đến 20:00 sau khi sửa, bản đồ về 0 nhân viên và 0 khách.
- Đã kiểm tra các bảng nhân viên, khách, hồ sơ, báo giá, đơn hàng, linh kiện và cuộc họp với bản sao trước nâng cấp. Các trường dữ liệu cũ được giữ nguyên. Hai cơ sở dữ liệu đều qua kiểm tra SQLite quick_check. Dữ liệu trên máy được lưu riêng, không nằm trong tệp ZIP.
- Lịch mô phỏng mặc định và cách xem số người có mặt được mô tả trong HUONG-DAN.md. Bản 3.5 giữ nhiệm vụ khi họp. Nhiệm vụ từng bị phiên bản trước ghi đè cần có bản lưu từ trước cuộc họp để khôi phục chính xác.
- Chưa thử giọng nói qua micro, gửi tin thật qua Zalo OA hoặc kiểm tra riêng trên Cốc Cốc. Kết quả trên áp dụng cho kịch bản đã chạy.

## Kiểm tra biển cổng ngày 19/12/2026

- Đã kiểm tra chữ với hai độ rộng phông và quan sát trực tiếp camera 3 (Mặt tiền TechPC) và 4 (Cổng chính & Cửa tự động) trong trình duyệt tích hợp. Biển cổng hiển thị ba dòng đầy đủ. Bản đồ nhỏ và cột đèn không che chữ ở hai góc đã thử. Người đi qua phía trước có thể che biển trong chốc lát.
- 152 bài kiểm thử đạt. Kiểm tra kiểu dữ liệu, ESLint và biên dịch đều thành công.
