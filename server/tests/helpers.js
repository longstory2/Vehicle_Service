// Hàm dùng chung cho các file kiểm thử tự động (chạy: npm test)
// Mỗi file test tự bật một MongoDB tạm trong bộ nhớ (mongodb-memory-server), không đụng tới database thật.
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import User from "../src/models/User.js";
import Technician from "../src/models/Technician.js";
import Service from "../src/models/Service.js";
import Order from "../src/models/order.js";
import generateToken from "../src/utils/generateToken.js";
import { clearMatchingConfigCache } from "../src/services/matchingConfig.js";

// Chế độ kiểm thử: tắt dòng log mỗi request (src/app.js)
process.env.NODE_ENV = "test";
// Khóa ký token chỉ dùng khi kiểm thử
process.env.JWT_SECRET = process.env.JWT_SECRET || "khoa-chi-dung-khi-kiem-thu";

// Vị trí đơn mẫu (Quận 1, TP.HCM)
export const CENTER = { latitude: 10.776889, longitude: 106.700981 };

let mongo = null;

// Bật database tạm và kết nối; gọi trong before() của mỗi file test
export const startDb = async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await mongoose.connection.syncIndexes(); // tạo chỉ mục 2dsphere để $geoNear chạy được
};

// Ngắt kết nối và tắt database tạm; gọi trong after()
export const stopDb = async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
};

// Xóa sạch dữ liệu giữa các ca kiểm thử để các ca không ảnh hưởng nhau
export const clearDb = async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
  clearMatchingConfigCache();
};

// Tạo tài khoản; trả về { user, token } (token dùng cho header Authorization)
let counter = 0;
export const createUser = async ({ role = "customer", password = "MatKhau@123", ...fields } = {}) => {
  counter += 1;
  const user = new User({
    fullName: `Người dùng ${counter}`,
    email: `user${counter}@test.local`,
    role,
    ...fields,
  });
  await user.setPassword(password);
  await user.save();
  return { user, token: generateToken(user) };
};

// Chuỗi header đăng nhập cho supertest: .set(auth(token))
export const auth = (token) => ({ Authorization: `Bearer ${token}` });

// Điểm cách CENTER một khoảng kmNorth về phía Bắc (1 km ≈ 1/111 độ vĩ)
export const pointNorth = (kmNorth) => ({
  type: "Point",
  coordinates: [CENTER.longitude, CENTER.latitude + kmNorth / 111],
});

// Tạo kỹ thuật viên kèm hồ sơ nghề nghiệp
// options: kmNorth (khoảng cách tới đơn), skills, specialty, radiusKm, online (đang trực), ratings (mảng số sao)
export const createTechnician = async ({
  kmNorth = 1,
  skills = [],
  specialty = "both",
  radiusKm = 10,
  online = true,
  ratings = [],
  user: userFields = {},
} = {}) => {
  const { user, token } = await createUser({ role: "technician", ...userFields });
  await Technician.create({
    userId: user._id,
    specialty,
    skills,
    radiusKm,
    currentLocation: pointNorth(kmNorth),
    lastSeenAt: online ? new Date() : new Date(Date.now() - 60 * 60 * 1000), // offline = 1 giờ trước
  });
  // Mỗi lượt đánh giá là một đơn cũ đã hoàn thành
  if (ratings.length > 0) {
    const { user: customer } = await createUser();
    const past = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    await Order.insertMany(
      ratings.map((score) => ({
        customerId: customer._id,
        technicianId: user._id,
        serviceDetails: { serviceName: "Vá lốp", vehicleType: "Xe máy" },
        address: "Đơn cũ",
        location: CENTER,
        status: "COMPLETED",
        acceptedAt: past,
        completedAt: past,
        customerRating: { score, comment: "" },
      }))
    );
  }
  return { user, token };
};

// Hai dịch vụ xe máy: kiểm tra mặc định (ai cũng làm được) và vá lốp (cần kỹ năng)
export const createServices = async () => {
  const inspection = await Service.create({
    name: "Kiểm tra, chẩn đoán tại chỗ",
    vehicleType: "motorbike",
    price: 50000,
    isDefaultInspection: true,
  });
  const tire = await Service.create({ name: "Vá lốp", vehicleType: "motorbike", price: 50000 });
  return { inspection, tire };
};

// Nội dung đơn khách gửi lên (POST /api/orders/candidates và POST /api/orders)
export const orderBody = (serviceName = "Vá lốp", extra = {}) => ({
  serviceDetails: { category: "Sửa chữa", serviceName, vehicleType: "Xe máy", description: "Kiểm thử" },
  address: "Quận 1, TP.HCM",
  location: CENTER,
  estimatedPrice: 50000,
  paymentMethod: "cash",
  ...extra,
});
