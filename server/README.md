# Server API

## Đăng ký và phê duyệt kỹ thuật viên

Ứng viên gửi hồ sơ từ ứng dụng mobile bằng `POST /api/auth/register-technician` với
`fullName`, `phone`, `email` và `password`. Server tự đặt `role` thành `technician`
và trạng thái phê duyệt thành `pending`; ứng viên không thể tự chọn role và chưa
thể đăng nhập khi hồ sơ chưa được duyệt.

Admin Web dùng token quản trị để:

- `GET /api/technicians/pending`: lấy các hồ sơ đang chờ duyệt.
- `PUT /api/technicians/:id/approve`: phê duyệt một hồ sơ đang chờ.

Sau khi phê duyệt, kỹ thuật viên có thể đăng nhập từ màn hình đăng nhập kỹ thuật
viên trong ứng dụng mobile. Dữ liệu hồ sơ được lưu trong cơ sở dữ liệu của server;
Admin Web đọc và cập nhật dữ liệu qua API, không ghi vào thư mục `admin-web`.

## Cập nhật hồ sơ người dùng

`PUT /api/auth/me` (Bearer token) cập nhật từng trường được gửi trong request:
`fullName`, `phone`, `email` và `vehicles`. Email được chuẩn hóa chữ thường và
phải hợp lệ nếu không để trống; tài khoản phải còn ít nhất một email hoặc số điện
thoại. Email và số điện thoại đã được tài khoản khác sử dụng sẽ bị từ chối.

`vehicles` là danh sách tối đa 5 xe, mỗi xe có `vehicleType` (`motorcycle` hoặc
`car`) và `make`. `plate` không bắt buộc; khi không gửi, server lưu chuỗi rỗng.

## Luồng đơn sửa xe

Đơn hàng được lưu trong collection `orders`. Luồng trạng thái mới:

`PENDING` → `ACCEPTED` → `INSPECTING` → (`AWAITING_PARTS_APPROVAL` nếu có phụ tùng) → `REPAIRING` → `COMPLETED`.

Khách hàng chỉ hủy khi đơn ở `PENDING` hoặc `ACCEPTED`. Khi kỹ thuật viên đề xuất phụ tùng,
khách có thể đồng ý để phụ tùng được cộng vào hóa đơn hoặc từ chối để đơn trở về `INSPECTING`.
Hóa đơn chốt `totalPrice` và `completedAt` khi đơn hoàn thành; khách và kỹ thuật viên có thể
lưu đánh giá riêng một lần sau khi hoàn thành.

Các API chính (đều có tiền tố `/api` và yêu cầu Bearer token):

- `GET /orders/customer/mine`: lịch sử của khách hàng đang đăng nhập.
- `GET /orders/mine`: lịch sử/đơn của kỹ thuật viên đang đăng nhập.
- `PUT /orders/:id/cancel`: khách hủy trước khi bắt đầu kiểm tra.
- `PUT /orders/:id/inspect`, `PUT /orders/:id/repair`: kỹ thuật viên cập nhật tiến độ.
- `PUT /orders/:id/parts/propose`: kỹ thuật viên gửi `{ name, quantity, unitPrice }`.
- `PUT /orders/:id/parts/respond`: khách gửi `{ accepted: true|false }`.
- `PUT /orders/:id/complete`: kỹ thuật viên hoàn tất và chốt hóa đơn.
- `PUT /orders/:id/customer-rating`, `PUT /orders/:id/technician-rating`: lưu đánh giá sau hoàn thành.

## Cấu hình ghép cặp

- Quản trị viên chỉnh trọng số SAW, bán kính tìm, số đơn tối đa trong ngày và số kỹ thuật viên đề xuất ở trang **Cấu hình ghép cặp** của web quản trị.
- API: `GET /api/admin/matching-config`, `PUT /api/admin/matching-config`, `POST /api/admin/matching-config/preview` (xếp hạng thử một đơn, không lưu).
- Cấu hình lưu trong collection `settings` (key `matching`). Chưa lưu lần nào thì dùng giá trị mặc định trong `src/services/matchingConfig.js`.
- Thời gian chờ kỹ thuật viên phản hồi (60 giây) giữ cố định vì ứng dụng đếm ngược theo con số này.

## Kiểm thử tự động

```bash
npm install   # lần đầu, cài thêm supertest và mongodb-memory-server
npm test      # chạy toàn bộ file trong thư mục tests/
```

- Mỗi file test tự bật một MongoDB tạm trong bộ nhớ, không đụng tới database thật và không cần file `.env`.
- Lần chạy đầu tiên `mongodb-memory-server` tải bản MongoDB về máy (khoảng vài chục MB), các lần sau chạy ngay.
- Gồm: xác thực và phân quyền (`auth.test.js`), thuật toán SAW và cấu hình (`matching.test.js`), vòng đời đơn kể cả TC12 và TC13 (`order-flow.test.js`), chức năng quản trị (`admin.test.js`).

## Kiểm thử lại TC12, TC13 trên server thật

```bash
node scripts/kiem-thu-tc12-tc13.js https://<địa chỉ server>/api
```

Dùng tài khoản mẫu do `npm run seed` tạo (khách hàng mẫu, KTV Demo A, KTV Demo B). Kết quả lưu vào `ket-qua-tc12-tc13.txt`.
