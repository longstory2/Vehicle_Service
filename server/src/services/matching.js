import Technician from "../models/Technician.js";
import Service from "../models/Service.js";
import Order from "../models/order.js";
import { isOfferStillValid, offerStillValid } from "./orderOfferTimeout.js";
import { DEFAULT_MATCHING_CONFIG, getMatchingConfig } from "./matchingConfig.js";

// Tham số thuật toán: đọc từ cấu hình quản trị viên đã lưu (services/matchingConfig.js), chưa lưu thì dùng mặc định
// MATCHING_CONFIG giữ lại tên cũ, là bộ tham số MẶC ĐỊNH
export const MATCHING_CONFIG = DEFAULT_MATCHING_CONFIG;

// Các bán kính sẽ thử lần lượt, ví dụ 5 → 7,5 → 10 km; luôn kết thúc đúng ở bán kính tối đa
export const radiusSteps = (cfg) => {
  const steps = [];
  for (let r = cfg.initialRadiusKm; r < cfg.maxRadiusKm - 1e-9; r += cfg.radiusStepKm) steps.push(r);
  steps.push(cfg.maxRadiusKm);
  return steps;
};

// Đơn đang được xử lý → kỹ thuật viên của đơn đó đang bận
const ACTIVE_STATUSES = ["ACCEPTED", "ARRIVED", "INSPECTING", "AWAITING_PARTS_APPROVAL", "REPAIRING"];

// App gửi loại xe dạng chữ ("Xe máy", "Ô tô") → đổi về mã dùng trong services/technicians
export const normalizeVehicleType = (text) => {
  const value = String(text || "").toLowerCase();
  return value.includes("ô tô") || value.includes("oto") || value.includes("car") ? "car" : "motorbike";
};

// 0h hôm nay theo giờ Việt Nam (để đếm số đơn đã nhận trong ngày)
const startOfTodayVN = () => {
  const key = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }); // "YYYY-MM-DD"
  return new Date(`${key}T00:00:00+07:00`);
};

// Làm tròn để kết quả dễ đọc
const round = (value, digits = 3) => Number(value.toFixed(digits));

// Tìm hồ sơ kỹ thuật viên trong bán kính radiusKm quanh vị trí đơn, kèm khoảng cách
// $geoNear dùng chỉ mục 2dsphere trên currentLocation (đã tạo ở Technician.js)
const findNearby = (order, radiusKm) =>
  Technician.aggregate([
    {
      $geoNear: {
        // GeoJSON: [kinh độ, vĩ độ]
        near: { type: "Point", coordinates: [order.location.longitude, order.location.latitude] },
        distanceField: "distanceMeters", // MongoDB tự tính khoảng cách (mét) vào trường này
        maxDistance: radiusKm * 1000,
        spherical: true,
        key: "currentLocation",
      },
    },
    // Ghép thông tin tài khoản (trạng thái duyệt, khóa, bật nhận đơn) từ collection users
    { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "user" } },
    { $unwind: "$user" },
  ]);

// Kỹ thuật viên đang có offer chưa phản hồi không được giữ thêm đơn khác.
// Chỉ tính lượt mời còn hạn; lượt mời quá hạn (chưa kịp chuyển sang EXPIRED) không giữ chân ai.
export const getTechniciansHoldingOffer = async () => {
  const now = new Date();
  const isHolding = (offer) => offer.response === "PENDING" && isOfferStillValid(offer, now);
  const orders = await Order.find({
    status: "PENDING",
    offers: { $elemMatch: { response: "PENDING", ...offerStillValid(now) } },
  }).select("offers");

  return orders.flatMap((order) => order.offers.filter(isHolding).map((offer) => offer.technicianId));
};

// Xếp hạng kỹ thuật viên cho một đơn
// options.excludeIds: những người đã được gửi offer ở đơn này hoặc đang giữ offer khác
// options.onlyOnline: false = xem cả người đang offline (dùng cho admin xem thử)
// options.config: cấu hình nháp để xem thử (bỏ trống = cấu hình đang dùng)
export const rankTechnicians = async (order, { excludeIds = [], onlyOnline = true, config = null } = {}) => {
  const cfg = config || (await getMatchingConfig());
  const vehicleType = normalizeVehicleType(order.serviceDetails?.vehicleType);

  // Dịch vụ trong đơn (lưu dạng tên) → tìm bản ghi services để so với kỹ năng
  const service = await Service.findOne({ name: order.serviceDetails?.serviceName, vehicleType });

  const excluded = new Set(excludeIds.map(String));
  // Những kỹ thuật viên đang làm đơn khác
  const busyIds = new Set(
    (await Order.distinct("technicianId", { status: { $in: ACTIVE_STATUSES } })).map(String)
  );
  const onlineSince = new Date(Date.now() - cfg.onlineWindowMs);

  // Mở rộng bán kính dần (mặc định 5 → 7,5 → 10 km) cho đến khi có ứng viên
  for (const radiusKm of radiusSteps(cfg)) {
    const nearby = await findNearby(order, radiusKm);

    // ----- Bước 1: lọc ứng viên hợp lệ -----
    const eligible = nearby.filter((tech) => {
      const user = tech.user;
      const distanceKm = tech.distanceMeters / 1000;
      return (
        user.role === "technician" &&
        user.technicianApprovalStatus !== "pending" && // đã được duyệt
        !user.isLocked &&
        user.isAcceptingOrders !== false && // đang bật nhận đơn
        (tech.specialty === "both" || tech.specialty === vehicleType) && // đúng chuyên môn
        distanceKm <= tech.radiusKm && // trong bán kính nhận việc của chính họ
        !busyIds.has(String(user._id)) &&
        !excluded.has(String(user._id)) &&
        (!onlyOnline || (tech.lastSeenAt && tech.lastSeenAt >= onlineSince))
      );
    });
    if (eligible.length === 0) continue; // không có ai → mở rộng bán kính

    const userIds = eligible.map((tech) => tech.user._id);

    // Sao trung bình khách chấm cho từng kỹ thuật viên (từ lịch sử đơn)
    const ratings = await Order.aggregate([
      { $match: { technicianId: { $in: userIds }, "customerRating.score": { $ne: null }, "customerRating.hidden": { $ne: true } } },
      { $group: { _id: "$technicianId", avg: { $avg: "$customerRating.score" }, count: { $sum: 1 } } },
    ]);
    // Số đơn đã nhận hôm nay (không tính đơn bị hủy)
    const loads = await Order.aggregate([
      { $match: { technicianId: { $in: userIds }, acceptedAt: { $gte: startOfTodayVN() }, status: { $ne: "CANCELLED" } } },
      { $group: { _id: "$technicianId", count: { $sum: 1 } } },
    ]);
    const ratingMap = new Map(ratings.map((r) => [String(r._id), r]));
    const loadMap = new Map(loads.map((l) => [String(l._id), l.count]));

    // ----- Bước 2: chấm điểm SAW -----
    const w = cfg.weights;
    const ranked = eligible
      .map((tech) => {
        const id = String(tech.user._id);
        const distanceKm = tech.distanceMeters / 1000;
        const rating = ratingMap.get(id);
        const ordersToday = loadMap.get(id) || 0;

        const sDistance = 1 - distanceKm / radiusKm; // càng gần càng cao
        const sRating = rating ? (rating.avg - 1) / 4 : 0.5; // 1 sao → 0, 5 sao → 1; chưa có → 0,5
        // Dịch vụ "Kiểm tra, chẩn đoán" mặc định: ai cũng làm được
        const sSkill =
          !service || service.isDefaultInspection || tech.skills.some((s) => String(s) === String(service._id))
            ? 1
            : 0;
        const sLoad = Math.max(0, 1 - ordersToday / cfg.maxOrdersPerShift); // càng ít đơn càng cao

        const score = w.distance * sDistance + w.rating * sRating + w.skill * sSkill + w.load * sLoad;

        return {
          technicianId: tech.user._id,
          fullName: tech.user.fullName,
          phone: tech.user.phone,
          distanceKm: round(distanceKm, 2),
          ratingAvg: rating ? round(rating.avg, 2) : null,
          ratingCount: rating ? rating.count : 0,
          ordersToday,
          scores: { distance: round(sDistance), rating: round(sRating), skill: sSkill, load: round(sLoad) },
          score: round(score),
        };
      })
      .filter((c) => c.ordersToday < cfg.maxOrdersPerShift) // đã đủ đơn trong ngày → bỏ
      // ----- Bước 3: xếp hạng; bằng điểm thì ai gần hơn đứng trước -----
      .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);

    if (ranked.length > 0) {
      return { radiusKm, vehicleType, serviceId: service?._id ?? null, candidates: ranked };
    }
  }

  // Đã mở rộng tới bán kính tối đa mà không có ai
  return { radiusKm: cfg.maxRadiusKm, vehicleType, serviceId: service?._id ?? null, candidates: [] };
};