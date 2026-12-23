# TechPC Office 3D 4.0.0

## Mở ứng dụng

Chạy `npm run start:local` từ thư mục dự án để dùng phiên nội bộ ở cổng 5373 khi cổng này trống. Phiên này không khởi động Bot hay lịch gửi. Mở [Dashboard](http://127.0.0.1:5373/dashboard) và [Văn phòng 3D](http://127.0.0.1:5373/office-3d) cùng cổng và cùng chế độ dữ liệu. LIVE và Simulation có dữ liệu riêng. Không dùng đồng thời bản cũ và mới để sửa cùng một cơ sở dữ liệu.

`CHAY-TECHPC.cmd` ưu tiên Cốc Cốc và dùng lại máy chủ cùng phiên bản đang mở. Nếu cần khởi động máy chủ mới, trình mở này chạy chế độ thông thường với Bot và lịch gửi theo cấu hình đã lưu. ZIP mới không kèm cơ sở dữ liệu hoặc token của người dùng.

## Theo dõi công việc

- Trên Dashboard, mở **Điều phối công việc** để xem việc đang chờ, việc sau họp và hiệu suất. Chỉ số hiệu suất dùng tham khảo, không tự đổi mức thưởng.
- Khi họp, theo dõi người tới phòng rồi nhập kết luận trước khi kết thúc. Kiểm tra người phụ trách ở **Việc sau họp**. Khi kho còn thiếu hàng, cần xử lý tồn thực tế.
- Trong Simulation, vào **Demo → Trình diễn một ngày làm việc**. Dùng **Dừng** để trở lại giờ ban đầu. Nếu tab khác thay đổi giờ hoặc có cuộc họp mới, hãy kiểm tra trạng thái trước khi tiếp tục.
- Có thể hỏi bằng tiếng Việt về hồ sơ đang chờ, linh kiện sắp hết và số tiền thu hôm nay.

## Cách đọc số liệu

Tiền thu được ghi từng lần theo giờ Việt Nam. Số dư cũ thiếu ngày thu không được tính là tiền thu hôm nay. Lãi gộp ước tính trừ phần thuế và giá vốn linh kiện phân bổ, chưa trừ toàn bộ chi phí vận hành. Hoa hồng dùng nhân viên kinh doanh khi xác nhận đơn và kỳ thực thu. Với số dư cũ thiếu ngày thu nhưng xác định được người phụ trách, hệ thống dùng tháng tạo đơn làm mốc dự phòng.

## Phục hồi thử

Chọn đúng chế độ của tệp sao lưu vì tên chế độ do người chạy cung cấp. Ví dụ lệnh cho dữ liệu Simulation là `node scripts/restore-copy.mjs SIMULATION "backups/ten-tep.db"`. Đối với bản LIVE dùng `LIVE`. Công cụ kiểm tra và tạo bản sao riêng trong `recovery`, không tự thay cơ sở dữ liệu đang dùng.

---

# TechPC Office 3D 3.9.1

Chạy CHAY-TECHPC.cmd. Trình mở ưu tiên Cốc Cốc và tìm lại máy chủ cùng phiên bản nếu đang chạy. Nếu đã có dữ liệu trên máy, tiếp tục dùng thư mục dự án hiện có. Bản ZIP không chứa cơ sở dữ liệu hay cấu hình Bot riêng.

## Ghi nhận công trên Dashboard

1. Vào **Nhân sự & lương → Chấm công & KPI** với tài khoản có quyền nhân sự. Chọn đúng chế độ và kỳ cần kiểm tra.
2. Trong Live, chọn ngày, nhân viên, giờ vào, giờ ra nếu có và giờ làm thêm. Bấm **Ghi công**. Chọn lại cùng ngày và nhân viên để cập nhật giờ ra. Kiểm tra đủ nhật ký trước khi tổng hợp. Một ngày có giờ vào có thể đã được tính công dù chưa có giờ ra.
3. Bấm **Nhân sự Tổng hợp công**. Dòng tổng hợp sẽ cập nhật từ nhật ký. Những dòng công tháng tự nhập được giữ riêng. Sau khi thay đổi nhật ký cần tổng hợp lại.
4. Vào **Bảng lương & Xuất file**, tính lương, đối chiếu từng người và phê duyệt. Kỳ đã ghi nhận chi sẽ khóa. Chỉ nhập chứng từ khi đã đối chiếu việc thanh toán bên ngoài. Ứng dụng không chuyển tiền ngân hàng.
5. Xem TEST_REPORT.md để biết phạm vi kiểm thử và các điểm cần chốt trước khi tính lương thật.

# TechPC Office 3D 3.9 · Phòng họp

Mở CHAY-TECHPC.cmd rồi chọn đồng hồ bên cạnh Dashboard trong Văn phòng 3D. Trong ca làm việc, bạn có thể nhập chủ đề hoặc để trống để họp về đơn trễ hẹn. Ví dụ, nhập “PC-002 cần đổi nguồn máy, các phòng xử lý thế nào?” khi hồ sơ đó đang mở. Chọn Triệu tập Họp khẩn cấp. Nếu đồng hồ tạm dừng, nhấn Tiếp tục.

Máy quay chuyển sang phòng họp. Nhân viên lần lượt ngồi vào hai dãy ghế. Số người đã đến hiện cạnh số người được mời. Khi mọi người đã ngồi, người chủ trì và các bộ phận lần lượt trao đổi bằng bong bóng chữ theo kịch bản và dữ liệu hồ sơ. Bật Hiển thị → Bong bóng hội thoại nếu đang tắt. Không có âm thanh đọc lời thoại. Mở menu đồng hồ để kết thúc họp.

# TechPC Office 3D 3.8 · Đồng bộ Dashboard và Văn phòng 3D

Mở CHAY-TECHPC.cmd trên Windows với Node.js 24. Trình chạy ưu tiên Cốc Cốc. Khi nâng cấp, tải lại các tab cũ một lần bằng Ctrl + F5.

- Mở /dashboard và /office-3d trên cùng địa chỉ và cổng. Mặc định là http://127.0.0.1:5371. Dùng cùng chế độ trong hai tab. LIVE và Simulation có cơ sở dữ liệu riêng.
- Ví dụ, tạo một kịch bản thử trong 3D ở Simulation, mở Kinh doanh để tra mã, chuyển bước rồi xem nhật ký 3D. Nhấn mã công việc ở Tổng quan để xem người đang phụ trách.
- Khi đang trong ca, có thể bắt đầu họp ở một màn hình và kết thúc từ màn hình còn lại. Thay đổi giờ, tốc độ và tạm dừng chỉ áp dụng trong Simulation.
- Nếu muốn xem số liệu bãi xe và khách hiện tại, đặt hai cửa sổ cạnh nhau để cảnh 3D tiếp tục chạy. Khi trình duyệt ngừng vẽ cảnh nền, số liệu quá 30 giây sẽ được coi là cũ. Mở lại 3D để cập nhật.
- Nếu hai người cùng sửa lịch, hệ thống giữ bản nháp và cảnh báo khi có thay đổi. Kiểm tra trước khi bỏ bản nháp. Khi nhập kho, dùng mã chứng từ riêng cho mỗi đợt.

Bản ZIP không chứa cơ sở dữ liệu cá nhân hoặc cấu hình bí mật. Để tiếp tục dùng dữ liệu trên máy hiện tại, mở CHAY-TECHPC.cmd tại thư mục đang làm việc. Nếu giải nén vào thư mục mới, hệ thống tạo dữ liệu riêng. Xem TEST_REPORT.md để biết phạm vi kiểm thử.

# TechPC Office 3D 3.7 · Bản sửa mái

Trong Văn phòng 3D, chọn **Tự động** để xem mái từ ngoài đường và nhìn vào các phòng từ trên cao. Chọn **Hiện mái** để kiểm tra tấm pin và các góc nhà, hoặc **Ẩn mái** để xem nội thất. Khi mái đóng, các nhãn bên trong được ẩn. Nếu đang mở bản cũ, nhấn Ctrl + F5.

Giải nén toàn bộ vào thư mục mới. Trên Windows dùng Node.js 24 như máy đã kiểm thử và mở CHAY-TECHPC.cmd. Trình khởi chạy ưu tiên http://127.0.0.1:5371/office-3d. Nếu cổng này bận, hệ thống tự chọn một cổng từ 5373 đến 5375. Hãy dùng tab mà CHAY-TECHPC.cmd mở sau khi khởi chạy. Đăng nhập tài khoản mẫu admin với mật khẩu Admin@123. Dữ liệu SQLite riêng được tạo trong data. Không dùng tài khoản mẫu cho hệ thống thật.

Bản đóng gói có sẵn mã nguồn, giao diện đã biên dịch và thư viện máy chủ. Khi cần phát triển, chạy npm ci, npm run typecheck, npm test, npm run lint rồi npm run build. Khởi động lại máy chủ sau khi sửa mã backend. Lệnh npm run dev dùng cổng 5173 và 3001 như dự án gốc.

## Gửi báo cáo bằng giọng nói

Vào Báo cáo → Gửi báo cáo qua Zalo → Nói để gửi ngay. Trong văn phòng 3D, bạn cũng có thể bấm Voice. Cho phép trình duyệt sử dụng mic. Nếu trình duyệt không nhận giọng nói tiếng Việt, đặt con trỏ vào ô lệnh, nhấn Windows + H hoặc gõ trực tiếp.

- “Gửi tổng kết cuối ngày qua Zalo”
- “Gửi báo cáo văn phòng 3D” khi đang ở trong cảnh Mô phỏng
- “Gửi chấm công hôm nay” hoặc “Gửi hồ sơ quá hạn”
- “Gửi báo cáo tồn kho” hoặc “Gửi báo cáo doanh thu”
- “Gửi bảng lương tháng 12 năm 2026” hoặc “Gửi phiếu lương NV-001”
- “Gửi tình hình phát lương nhân viên”
- “Gửi tin nhắn qua Zalo nhắc tôi kiểm tra kho lúc 8 giờ”

Khi nói qua mic, hãy bắt đầu bằng “Gửi…” hoặc “Hãy gửi…”. Hệ thống tự gửi khi nhận dạng xong câu lệnh hợp lệ. Tin nhắn đi tới tài khoản cá nhân đã ghép tại /zalo, dùng dữ liệu Văn phòng 3D ngay cả khi màn hình đang ở LIVE. Khi cảnh 3D đang mở, hệ thống cập nhật trạng thái nhân viên và khách trước khi gửi. Nếu chỉ còn bản ghi cũ, báo cáo có thời điểm ghi nhận.

Khi gõ phím, dùng Windows + H trong ô nhập, bấm câu mẫu hoặc chọn báo cáo thủ công, hệ thống dùng chế độ đang chọn và cho xem trước. Kiểm tra nội dung và nhấn **Gửi thật qua Zalo**. Bản xem trước hết hạn sau 3 phút. Có thể chọn Hủy hoặc tạo bản mới. Khi hỏi doanh thu, chấm công hoặc tồn kho, bạn có thể nói tiếp “Gửi về Zalo” để xem báo cáo tương ứng. Lời nhắn qua mic gửi ngay, không tạo lịch nhắc.

Bot sử dụng một cuộc trò chuyện riêng đã ghép. Mic không chi tiền và không thay đổi trạng thái lương. Tại Nhân sự & lương, kiểm tra chấm công, tính bảng lương, duyệt và ghi nhận chứng từ đã chi. Sau đó hãy yêu cầu báo cáo phát lương. Bảng lương và lời nhắn không được ghi trong lịch sử bot của ứng dụng. Khi Zalo chưa xác nhận đủ số tin, hãy kiểm tra cuộc trò chuyện trước khi gửi lại.

Thiết lập Bot Manager tại /zalo. Tùy chọn gửi tự động 17:30 (giờ Việt Nam) dùng dữ liệu LIVE tổng hợp, không kèm lương. Giữ máy chủ hoạt động. Trong lúc nâng cấp nếu bản 3.5 hoặc 3.6 trên cổng 5371 còn chạy, bản đó tiếp tục giữ lịch gửi và quản lý ghép bot. Bản 3.7 tự tiếp quản khi máy chủ cũ dừng. Cấu hình bot được bảo vệ theo tài khoản Windows, không nằm trong tệp ZIP. Tài khoản đăng nhập mẫu dùng để trình diễn, không đưa hệ thống lên mạng công cộng.

Ở góc nhìn tổng quan, bấm tên phòng để xem gần. Nếu muốn chuyển sang phòng khác, dùng danh sách 16 khu vực hoặc quay lại tổng quan. Tên nhân viên, hội thoại, sơ đồ nhỏ và vách kính có thể bật tắt trong thanh điều khiển.

Bản 3.5 phân luồng ra vào, tách chỗ đứng của khách và chỗ ngồi họp, giãn thời điểm đổi ca. Góc toàn cảnh dùng tên rút gọn. Chấm xanh là nhân viên, chấm vàng là khách. Nhãn trùng được dời hoặc ẩn theo ưu tiên người đang nói. Phóng gần hoặc chọn nhân viên để xem tên. Nếu vẫn thấy bản cũ, mở lại CHAY-TECHPC.cmd trong thư mục này và nhấn Ctrl+F5.

## Nhịp làm việc và tiếp khách

Trong lịch mặc định, nhân viên bắt đầu đến lúc 07:30, họp sáng từ 08:00. Từ 08:15, khách đi từ ngoài vào từng lượt khi có lễ tân tại bàn. Quầy tạm ngừng nhận lượt mới từ 12:00 đến 13:00. Lúc 17:15, khách lần lượt ra về. Từ 17:30, nhân viên tan ca theo nhóm, trừ người đang xử lý việc cần tăng ca. Ngày nghỉ không đón khách.

Bấm đồng hồ để triệu tập họp khẩn. Góc nhìn hiện tại được giữ nguyên. Bấm đồng hồ lần nữa rồi chọn Xem Phòng họp nếu muốn theo dõi. Cuộc họp mặc định kéo dài 15 phút trên đồng hồ vận hành. Có thể chọn Kết thúc họp sớm. Không mở hai cuộc họp điều hành cùng lúc. Nhiệm vụ đã có của nhân viên được giữ nguyên.

NV là số nhân viên hiện trên bản đồ, gồm cả người đi họp. KH là số khách ở trong tòa nhà. Bấm vào hai chỉ số này để xem số người đang di chuyển. Giảm giới hạn khách chỉ ảnh hưởng các lượt tiếp theo. Hồ sơ đang xử lý có thể còn mở sau khi khách ra về.

## Kiểm tra nhân viên trong bản 3.5

Mở Văn phòng 3D và chọn Vị trí (biểu tượng hai người). Danh sách nhóm theo phòng được phân công, cột phải hiển thị vị trí hiện tại. Chọn tên để theo dõi người, chọn phòng để xem cả nhóm. Di chuột vào nhân vật để xem tên. Khi có cuộc họp, nhân viên đi họp sẽ rời bàn. Kết thúc cuộc họp, họ tự quay về. Trong ca làm có 25 vị trí ngồi và 5 vị trí làm việc đứng ở Kho và Showroom. Không cần đặt lại dữ liệu mô phỏng.

## Chạy thử hồ sơ mới

1. Mở Kinh doanh trong chế độ mô phỏng, tạo hồ sơ và chọn khách. Có thể bổ sung linh kiện trong mục Cấu hình trước bước giữ hàng.
2. Chuyển từ Lễ tân qua Kinh doanh và Kỹ thuật. Kiểm tra tương thích, xác nhận tồn kho và giữ hàng. Sửa cấu hình nếu hệ thống báo thiếu hàng hoặc không tương thích.
3. Lập báo giá, vào Báo giá để duyệt rồi tạo đơn. Trở về hồ sơ để xuất kho, lắp ráp và kiểm thử.
4. Sau khi kiểm thử thực tế đạt, xác nhận QA. Vào Đơn hàng, chọn Thu phần còn lại khi đã nhận tiền. Trở về hồ sơ để bàn giao. Chỉ mở bước bảo hành khi khách yêu cầu.

Khách có hồ sơ chờ theo tiến độ xử lý. Khách tham quan độc lập chạy tự động. Các thao tác duyệt, ghi nhận tiền và bàn giao cần người dùng xác nhận trong ứng dụng.

## Kiểm tra nhanh bản 3.5

Di chuột vào nút Vị trí để kiểm tra dòng TechPC 3.5. Chọn Văn phòng để xem được cửa từ trên cao, chọn góc Mặt tiền để thấy bảng hiệu và mái hiên. Khách đến tư vấn đi qua cổng, còn người đi xe đi từ bãi đỗ.

Nút Demo mở danh sách 12 kịch bản. Chọn một kịch bản để tạo hồ sơ mô phỏng mới. Thẻ QA cập nhật từ Kiểm thử máy (QA) sang Đã đạt QA, chờ thanh toán khi kỹ thuật xác nhận. Hồ sơ đã bàn giao sẽ rời danh sách hồ sơ đang chạy.

Thư mục data của mỗi bản giải nén có dữ liệu riêng. Giữ nguyên thư mục đang dùng nếu cần tiếp tục các hồ sơ sẵn có. Đừng dùng Reset để cập nhật phiên bản.

## Hội thoại và hành trình

Trong chế độ Mô phỏng, bấm đồng hồ để chọn một khung giờ. Chuyển nhanh sẽ dựng lại cảnh theo khung giờ đã chọn. Nếu đồng hồ đang theo giờ thực tế lúc đóng cửa, hãy chọn 09:15 để xem hoạt động ban ngày.

- 07:40 — Chọn camera 5 để quan sát bãi đỗ hoặc camera 18 để xem trạm xe buýt. Xe có thể dừng chờ đèn. Nhân viên đi bộ qua cổng, chấm công rồi về chỗ.
- 09:15 — Chọn camera 8 để xem lễ tân. Khách dừng ở quầy, hỏi và nhận câu trả lời theo tiến độ hồ sơ. Lời thoại là câu mẫu tiếng Việt trong mô phỏng. Khách đang đợi xử lý có thể tạm ngừng nói.
- 17:40 — Người tan ca quay lại ô xe của mình, ra trạm đón xe hoặc về theo vỉa hè. Nhân viên có việc gấp có thể ở lại tăng ca.

Mở Vị trí để xem phương tiện mô phỏng của từng nhân viên. Vào Hiển thị để bật tắt từng lớp. Khi mái che kín, chọn Ẩn mái để nhìn vào bên trong. Mô phỏng không tự phê duyệt, thu tiền hay đóng hồ sơ thật.
