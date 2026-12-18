import Order from "../models/order.js";
import User from "../models/User.js";

// Các trang báo cáo của admin: thanh toán, đánh giá, hiệu suất kỹ thuật viên
// Múi giờ Việt Nam: dùng khi lọc theo ngày
const TZ = "Asia/Ho_Chi_Minh";

// "2026-12-01" → 0h ngày đó theo giờ Việt Nam
const startOfDayVN = (dateKey) => new Date(`${dateKey}T00:00:00+07:00`);
const DAY_MS = 24 * 60 * 60 * 1000;

// Phân trang dùng chung: page bắt đầu từ 1, limit tối đa 100
const readPaging = (query) => ({
  page: Math.max(Number(query.page) || 1, 1),
  limit: Math.min(Math.max(Number(query.limit) || 10, 1), 100),
});

// Điều kiện "đã thanh toán": tiền mặt đã được KTV xác nhận hoặc VNPay đã nhận IPN thành công
const PAID_FILTER = {
  $or: [{ cashPaymentConfirmedAt: { $ne: null } }, { "onlinePayment.paidAt": { $ne: null } }],
};
const UNPAID_FILTER = { cashPaymentConfirmedAt: null, "onlinePayment.paidAt": null };

// GET /api/admin/payments?method=&paid=&from=&to=&page=&limit=
// Danh sách thanh toán của các đơn đã hoàn thành
// - method: cash | vnpay; bỏ trống = tất cả
// - paid: "true" (đã thanh toán) | "false" (chưa); bỏ trống = tất cả
// - from, to: dạng YYYY-MM-DD, lọc theo ngày hoàn thành đơn (giờ Việt Nam)
export const getPayments = async (req, res) => {
  const { method, paid, from, to } = req.query;
  const { page, limit } = readPaging(req.query);

  const filter = { status: "COMPLETED" };
  if (method) filter.paymentMethod = method;
  if (paid === "true") Object.assign(filter, PAID_FILTER);
  if (paid === "false") Object.assign(filter, UNPAID_FILTER);
  if (from || to) {
    filter.completedAt = {};
    if (from) filter.completedAt.$gte = startOfDayVN(from);
    if (to) filter.completedAt.$lt = new Date(startOfDayVN(to).getTime() + DAY_MS); // hết ngày "to"
  }

  // Biểu thức "đã thanh toán" dùng trong aggregate (trường chưa có coi như null)
  const isPaid = {
    $or: [
      { $ne: [{ $ifNull: ["$cashPaymentConfirmedAt", null] }, null] },
      { $ne: [{ $ifNull: ["$onlinePayment.paidAt", null] }, null] },
    ],
  };

  const [items, total, byMethod] = await Promise.all([
    Order.find(filter)
      .sort({ completedAt: -1 }) // đơn hoàn thành gần nhất lên đầu
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("customerId", "fullName phone")
      .populate("technicianId", "fullName phone"),
    Order.countDocuments(filter),
    // Tổng hợp theo phương thức cho các thẻ số liệu phía trên bảng
    Order.aggregate([
      { $match: filter },
      {
        $group: {
          _id: "$paymentMethod",
          orders: { $sum: 1 },
          amount: { $sum: "$totalPrice" },
          paidOrders: { $sum: { $cond: [isPaid, 1, 0] } },
          paidAmount: { $sum: { $cond: [isPaid, "$totalPrice", 0] } },
        },
      },
    ]),
  ]);

  // Cộng dồn các phương thức thành một dòng tổng
  const summary = byMethod.reduce(
    (sum, m) => ({
      orders: sum.orders + m.orders,
      amount: sum.amount + m.amount,
      paidOrders: sum.paidOrders + m.paidOrders,
      paidAmount: sum.paidAmount + m.paidAmount,
    }),
    { orders: 0, amount: 0, paidOrders: 0, paidAmount: 0 }
  );

  res.json({
    success: true,
    data: {
      items,
      total,
      page,
      limit,
      summary,
      byMethod: byMethod.map((m) => ({ method: m._id, ...m, _id: undefined })),
    },
  });
};

// Hai loại đánh giá trong một đơn
// - customer: khách chấm kỹ thuật viên (customerRating), ảnh hưởng điểm trung bình khi ghép cặp
// - technician: kỹ thuật viên nhận xét khách (technicianRating)
const REVIEW_FIELDS = { customer: "customerRating", technician: "technicianRating" };

// GET /api/admin/reviews?type=customer&hidden=&maxScore=&page=&limit=
// - hidden: "true" (đã ẩn) | "false" (đang hiện); bỏ trống = tất cả
// - maxScore: chỉ lấy đánh giá từ số sao này trở xuống (ví dụ 2 để tìm đánh giá xấu)
export const getReviews = async (req, res) => {
  const type = REVIEW_FIELDS[req.query.type] ? req.query.type : "customer";
  const field = REVIEW_FIELDS[type];
  const { hidden, maxScore } = req.query;
  const { page, limit } = readPaging(req.query);

  const filter = { [`${field}.score`]: { $ne: null } };
  if (maxScore) filter[`${field}.score`] = { $ne: null, $lte: Number(maxScore) };
  if (hidden === "true") filter[`${field}.hidden`] = true;
  if (hidden === "false") filter[`${field}.hidden`] = { $ne: true }; // đơn cũ chưa có trường hidden

  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(`serviceDetails completedAt updatedAt customerId technicianId ${field}`)
      .populate("customerId", "fullName phone")
      .populate("technicianId", "fullName phone"),
    Order.countDocuments(filter),
  ]);

  // Trả về dạng phẳng cho dễ vẽ bảng: ai chấm ai, mấy sao, nhận xét gì
  const rows = items.map((o) => ({
    orderId: o._id,
    serviceName: o.serviceDetails?.serviceName,
    completedAt: o.completedAt,
    customer: o.customerId,
    technician: o.technicianId,
    score: o[field].score,
    comment: o[field].comment,
    hidden: Boolean(o[field].hidden),
  }));
  res.json({ success: true, data: { items: rows, total, page, limit, type } });
};

// PATCH /api/admin/orders/:id/review - Ẩn hoặc hiện lại một đánh giá
// Body: { "type": "customer" | "technician", "hidden": true | false }
export const setReviewHidden = async (req, res) => {
  const { type, hidden } = req.body;
  const field = REVIEW_FIELDS[type];
  if (!field || typeof hidden !== "boolean") {
    return res.status(400).json({ success: false, message: "Cần gửi type (customer/technician) và hidden (true/false)" });
  }

  // Chỉ cập nhật khi đơn đã có đánh giá loại này
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, [`${field}.score`]: { $ne: null } },
    { $set: { [`${field}.hidden`]: hidden } },
    { returnDocument: "after" }
  );
  if (!order) {
    return res.status(404).json({ success: false, message: "Không tìm thấy đánh giá" });
  }
  // Điểm trung bình được tính lại từ lịch sử đơn mỗi lần dùng nên không cần cập nhật thêm chỗ nào
  res.json({ success: true, message: hidden ? "Đã ẩn đánh giá" : "Đã hiện lại đánh giá" });
};

// GET /api/admin/technician-performance?days=30
// Hiệu suất từng kỹ thuật viên trong N ngày gần nhất:
// số lời mời nhận được, tỉ lệ nhận đơn, số đơn hoàn thành, doanh thu; điểm đánh giá tính trên toàn bộ lịch sử
export const getTechnicianPerformance = async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const fromDate = new Date(startOfDayVN(todayKey).getTime() - (days - 1) * DAY_MS);

  const [technicians, offerStats, doneStats, ratingStats] = await Promise.all([
    // Kỹ thuật viên đã duyệt (kể cả tài khoản cũ chưa có technicianApprovalStatus)
    User.find({ role: "technician", technicianApprovalStatus: { $ne: "pending" } }).select("fullName phone isLocked isAcceptingOrders"),

    // Lời mời trong khoảng thời gian, đếm theo kết quả phản hồi
    Order.aggregate([
      { $unwind: "$offers" },
      { $match: { "offers.offeredAt": { $gte: fromDate } } },
      {
        $group: {
          _id: "$offers.technicianId",
          offers: { $sum: 1 },
          accepted: { $sum: { $cond: [{ $eq: ["$offers.response", "ACCEPTED"] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ["$offers.response", "REJECTED"] }, 1, 0] } },
          expired: { $sum: { $cond: [{ $eq: ["$offers.response", "EXPIRED"] }, 1, 0] } },
        },
      },
    ]),

    // Đơn hoàn thành trong khoảng thời gian và doanh thu mang lại
    Order.aggregate([
      { $match: { status: "COMPLETED", technicianId: { $ne: null }, completedAt: { $gte: fromDate } } },
      { $group: { _id: "$technicianId", completed: { $sum: 1 }, revenue: { $sum: "$totalPrice" } } },
    ]),

    // Điểm khách chấm (bỏ đánh giá đã bị ẩn)
    Order.aggregate([
      { $match: { "customerRating.score": { $ne: null }, "customerRating.hidden": { $ne: true } } },
      { $group: { _id: "$technicianId", avg: { $avg: "$customerRating.score" }, count: { $sum: 1 } } },
    ]),
  ]);

  // Gom ba kết quả theo id kỹ thuật viên
  const byId = (list) => new Map(list.map((x) => [String(x._id), x]));
  const offersMap = byId(offerStats);
  const doneMap = byId(doneStats);
  const ratingMap = byId(ratingStats);

  const rows = technicians
    .map((t) => {
      const id = String(t._id);
      const o = offersMap.get(id) || { offers: 0, accepted: 0, rejected: 0, expired: 0 };
      const d = doneMap.get(id) || { completed: 0, revenue: 0 };
      const r = ratingMap.get(id);
      return {
        technicianId: t._id,
        fullName: t.fullName,
        phone: t.phone,
        isLocked: t.isLocked,
        isAcceptingOrders: t.isAcceptingOrders !== false,
        offers: o.offers,
        accepted: o.accepted,
        rejected: o.rejected,
        expired: o.expired,
        acceptRate: o.offers ? Number((o.accepted / o.offers).toFixed(2)) : null, // chưa được mời → null
        completed: d.completed,
        revenue: d.revenue,
        ratingAvg: r ? Number(r.avg.toFixed(1)) : null,
        ratingCount: r ? r.count : 0,
      };
    })
    // Nhiều đơn hoàn thành lên đầu; bằng nhau thì xếp theo doanh thu
    .sort((a, b) => b.completed - a.completed || b.revenue - a.revenue);

  res.json({ success: true, data: { days, items: rows } });
};
