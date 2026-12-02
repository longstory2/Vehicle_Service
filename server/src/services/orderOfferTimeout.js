import Order from "../models/order.js";
import { emitOrderChanged } from "./realtime.js";
import { sendPushToUser } from "../utils/pushNotification.js";

// Kỹ thuật viên được khách chọn có 60 giây để nhận hoặc từ chối đơn
export const TECHNICIAN_OFFER_TIMEOUT_MS = 60_000;

// Chuyển các lượt mời đã quá 60 giây sang "Hết thời gian" (EXPIRED)
// orderId: chỉ xét một đơn (khi khách/kỹ thuật viên mở đơn); null = xét tất cả (bộ ghép cặp quét định kỳ)
// Trả về số đơn vừa bị đổi
export const expireTimedOutCustomerSelectedOffers = async (
  orderId = null,
  now = new Date(),
) => {
  const deadline = new Date(now.getTime() - TECHNICIAN_OFFER_TIMEOUT_MS);
  const query = {
    status: "PENDING",
    customerSelectedTechnician: true,
    offers: {
      $elemMatch: {
        response: "PENDING",
        offeredAt: { $lte: deadline },
      },
    },
  };
  if (orderId) query._id = orderId;

  // Lấy trước danh sách đơn sắp bị đổi để báo thời gian thực sau khi cập nhật
  const expiringOrders = await Order.find(query).select("_id");
  if (expiringOrders.length === 0) return 0;
  const ids = expiringOrders.map((order) => order._id);

  const result = await Order.updateMany(
    { ...query, _id: { $in: ids } },
    { $set: { "offers.$[offer].response": "EXPIRED" } },
    {
      arrayFilters: [
        {
          "offer.response": "PENDING",
          "offer.offeredAt": { $lte: deadline },
        },
      ],
    },
  );

  // updateMany không chạy hook của model Order → tự báo cho khách và quản trị viên
  const updatedOrders = await Order.find({ _id: { $in: ids } });
  for (const order of updatedOrders) {
    emitOrderChanged(order); // app khách nhận "order:updated" → hiện danh sách chọn người khác
    sendPushToUser(order.customerId, {
      title: "Kỹ thuật viên chưa xác nhận",
      body: "Đã quá 60 giây, mở ứng dụng để chọn kỹ thuật viên khác",
      data: { type: "OFFER_EXPIRED", orderId: String(order._id) },
    });
  }

  return result.modifiedCount;
};