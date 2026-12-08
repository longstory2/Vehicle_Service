// Tham số mô phỏng. Phần MATCHING lấy đúng giá trị đang dùng trên server (services/matching.js)

export const MATCHING = {
  weights: { distance: 0.4, rating: 0.3, skill: 0.2, load: 0.1 },
  initialRadiusKm: 5,
  radiusStepKm: 2.5,
  maxRadiusKm: 10,
  maxOrdersPerShift: 8,
  offerTimeoutSec: 60, // thời gian chờ kỹ thuật viên phản hồi
  topK: 5, // số ứng viên trả về cho khách chọn
};

export const SCENARIO = {
  hours: 12, // một ngày làm việc 8h–20h
  ordersPerHour: 15, // cường độ đơn trung bình (quá trình Poisson)
  technicians: 40, // đội kỹ thuật viên của doanh nghiệp
  onlineRate: 0.85, // tỉ lệ kỹ thuật viên đang trực trong ngày
  newTechRate: 0.2, // tỉ lệ kỹ thuật viên mới, chưa có đánh giá
  motorbikeRate: 0.7, // tỉ lệ đơn xe máy
  skillRate: 0.7, // xác suất kỹ thuật viên biết một dịch vụ thuộc chuyên môn của mình
  speedKmh: 20, // tốc độ di chuyển trung bình trong nội thành
};

export const BEHAVIOR = {
  noResponseRate: 0.12, // xác suất kỹ thuật viên không phản hồi (để hết giờ)
  responseSec: [5, 40], // thời gian phản hồi khi có phản hồi
  distancePenalty: 0.04, // xác suất nhận giảm 4% cho mỗi km
  noSkillPenalty: 0.3, // xác suất nhận giảm 30% nếu không có kỹ năng dịch vụ
  customerChooseSec: [10, 30], // thời gian khách xem danh sách và chọn
  customerPickTopRate: 0.6, // xác suất khách chọn người đứng đầu danh sách
  maxWaitMin: 15, // khách hủy nếu sau 15 phút chưa có ai nhận
};

// Danh mục dịch vụ: thời gian thực hiện dự kiến (phút)
export const SERVICES = [
  { id: 0, vehicleType: "motorbike", name: "Thay nhớt", minutes: 20 },
  { id: 1, vehicleType: "motorbike", name: "Vá, thay ruột xe", minutes: 25 },
  { id: 2, vehicleType: "motorbike", name: "Thay bình ắc quy", minutes: 20 },
  { id: 3, vehicleType: "motorbike", name: "Bảo dưỡng tổng quát", minutes: 60 },
  { id: 4, vehicleType: "motorbike", name: "Sửa hệ thống điện", minutes: 45 },
  { id: 5, vehicleType: "car", name: "Thay dầu động cơ", minutes: 40 },
  { id: 6, vehicleType: "car", name: "Thay lốp", minutes: 40 },
  { id: 7, vehicleType: "car", name: "Kích bình ắc quy", minutes: 30 },
  { id: 8, vehicleType: "car", name: "Kiểm tra điều hòa", minutes: 60 },
  { id: 9, vehicleType: "car", name: "Bảo dưỡng định kỳ", minutes: 90 },
];