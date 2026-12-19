import Order from "../models/order.js";
import { emitOrderChanged } from "./realtime.js";
import { sendPushToUser } from "../utils/pushNotification.js";
import { getMatchingConfig } from "./matchingConfig.js";

// Thời gian chờ mặc định (60 giây). Thời gian chờ đang dùng do quản trị viên cấu hình (offerTimeoutSeconds).
// Mỗi lượt mời lưu sẵn hạn chót expiresAt lúc được tạo, nên đổi cấu hình không ảnh hưởng lượt mời đang chờ.
// Lượt mời cũ (tạo trước khi có expiresAt) vẫn tính hạn = offeredAt + 60 giây.
export const TECHNICIAN_OFFER_TIMEOUT_MS = 60_000;

// Hạn chót của một lượt mời mới tạo lúc now, theo cấu hình đang dùng
export const newOfferExpiresAt = async (now = new Date()) => {
  const { offerTimeoutSeconds } = await getMatchingConfig();
  return new Date(now.getTime() + offerTimeoutSeconds * 1000);
};

// Điều kiện "lượt mời còn hạn" tại thời điểm now (dùng trong $elemMatch của offers)
export const offerStillValid = (now = new Date()) => ({
  $or: [
    { expiresAt: { $gt: now } },
    { expiresAt: null, offeredAt: { $gt: new Date(now.getTime() - TECHNICIAN_OFFER_TIMEOUT_MS) } },
  ],
});

// Điều kiện "lượt mời đã hết hạn" tại thời điểm now
const offerTimedOut = (now) => ({
  $or: [
    { expiresAt: { $lte: now } },
    { expiresAt: null, offeredAt: { $lte: new Date(now.getTime() - TECHNICIAN_OFFER_TIMEOUT_MS) } },
  ],
});

// Một lượt mời (đối tượng JS) còn hạn hay không, cùng quy tắc với offerStillValid
export const isOfferStillValid = (offer, now = new Date()) => {
  const expiresAt = offer.expiresAt
    ? new Date(offer.expiresAt)
    : new Date(new Date(offer.offeredAt).getTime() + TECHNICIAN_OFFER_TIMEOUT_MS);
  return expiresAt > now;
};

// Chuyển các lượt mời đã quá hạn sang "Hết thời gian" (EXPIRED)
// Áp dụng cho cả đơn khách tự chọn kỹ thuật viên và đơn do bộ ghép cặp tự gửi (đơn mẫu, đơn cũ).
// Trước đây chỉ xét đơn khách tự chọn, nên lượt mời tự gửi không bao giờ hết hạn
// và kỹ thuật viên giữ lượt mời đó bị loại khỏi mọi đơn mới.
// orderId: chỉ xét một đơn (khi khách/kỹ thuật viên mở đơn); null = xét tất cả (bộ ghép cặp quét định kỳ)
// Trả về số đơn vừa bị đổi
export const expireTimedOutCustomerSelectedOffers = async (orderId = null, now = new Date()) => {
  const query = {
    status: "PENDING",
    offers: { $elemMatch: { response: "PENDING", ...offerTimedOut(now) } },
  };
  if (orderId) query._id = orderId;

  // Lấy trước danh sách đơn sắp bị đổi để báo thời gian thực sau khi cập nhật
  const expiringOrders = await Order.find(query).select("_id");
  if (expiringOrders.length === 0) return 0;
  const ids = expiringOrders.map((order) => order._id);

  // arrayFilters chỉ nhận điều kiện trên một trường gốc, nên cập nhật hai lượt:
  // lượt 1 cho lời mời có hạn chót expiresAt, lượt 2 cho lời mời cũ (chưa có expiresAt, tính theo offeredAt + 60 giây)
  const filters = [
    { "offer.response": "PENDING", "offer.expiresAt": { $lte: now } },
    {
      "offer.response": "PENDING",
      "offer.expiresAt": null,
      "offer.offeredAt": { $lte: new Date(now.getTime() - TECHNICIAN_OFFER_TIMEOUT_MS) },
    },
  ];
  for (const filter of filters) {
    await Order.updateMany(
      { _id: { $in: ids }, status: "PENDING" },
      { $set: { "offers.$[offer].response": "EXPIRED" } },
      { arrayFilters: [filter] },
    );
  }

  // updateMany không chạy hook của model Order → tự báo cho khách và quản trị viên
  const updatedOrders = await Order.find({ _id: { $in: ids } });
  for (const order of updatedOrders) {
    emitOrderChanged(order); // app khách nhận "order:updated" → hiện danh sách chọn người khác
    // Đơn do bộ ghép cặp tự gửi: lần quét sau sẽ gửi cho người kế tiếp, không cần báo khách chọn lại
    if (!order.customerSelectedTechnician) continue;
    sendPushToUser(order.customerId, {
      title: "Kỹ thuật viên chưa xác nhận",
      body: "Đã hết thời gian chờ xác nhận, mở ứng dụng để chọn kỹ thuật viên khác",
      data: { type: "OFFER_EXPIRED", orderId: String(order._id) },
    });
  }

  return ids.length;
};
