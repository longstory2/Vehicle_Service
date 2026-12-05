import mongoose from "mongoose";
import Order from "../models/order.js";
import { buildPaymentUrl, verifySignature } from "../utils/vnpay.js";

// Địa chỉ IP của người dùng (Render đứng sau proxy nên lấy từ header x-forwarded-for)
const getClientIp = (req) => {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = (forwarded ? String(forwarded).split(",")[0] : req.socket.remoteAddress) || "127.0.0.1";
  return ip.replace("::ffff:", "").replace("::1", "127.0.0.1");
};

// POST /api/payments/vnpay/create  body: { orderId }
// Khách tạo link thanh toán VNPay cho đơn đã hoàn thành → app mở link này trong trình duyệt
export const createVnpayPayment = async (req, res) => {
  const { orderId } = req.body;
  if (!mongoose.isValidObjectId(orderId)) {
    return res.status(400).json({ success: false, message: "Mã đơn hàng không hợp lệ" });
  }

  const order = await Order.findOne({ _id: orderId, customerId: req.user._id });
  if (!order) {
    return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });
  }
  if (order.status !== "COMPLETED") {
    return res.status(409).json({ success: false, message: "Chỉ thanh toán được đơn đã hoàn thành" });
  }
  if (order.onlinePayment?.paidAt) {
    return res.status(409).json({ success: false, message: "Đơn này đã được thanh toán" });
  }
  if (order.paymentMethod === "cash" && order.cashPaymentConfirmedAt) {
    return res.status(409).json({ success: false, message: "Đơn này đã thanh toán tiền mặt" });
  }

  // Mã giao dịch: mã đơn + thời điểm → mỗi lần bấm "Thanh toán" là một giao dịch mới, không trùng
  const txnRef = `${order._id}${Date.now()}`;
  const amount = order.totalPrice;

  // Ghi lại giao dịch đang chờ; khách đặt tiền mặt mà đổi ý thì chuyển sang VNPay
  order.paymentMethod = "vnpay";
  order.onlinePayment = { txnRef, amount, transactionNo: null, bankCode: null, responseCode: null, paidAt: null };
  await order.save();

  const paymentUrl = buildPaymentUrl({
    amount,
    txnRef,
    orderInfo: `Thanh toan don dich vu ${order._id}`, // VNPay yêu cầu không dấu, không ký tự đặc biệt
    ipAddr: getClientIp(req),
  });

  res.json({ success: true, data: { paymentUrl } });
};

// Ghi nhận kết quả giao dịch (dùng chung cho IPN và Return URL, gọi nhiều lần vẫn an toàn)
// Trả về mã theo quy định IPN của VNPay
const applyVnpayResult = async (query) => {
  const order = await Order.findOne({ "onlinePayment.txnRef": query.vnp_TxnRef });
  if (!order) return { RspCode: "01", Message: "Order not found" };

  // Số tiền VNPay báo phải khớp số tiền đã tạo giao dịch
  if (Number(query.vnp_Amount) !== Math.round(order.onlinePayment.amount * 100)) {
    return { RspCode: "04", Message: "invalid amount" };
  }

  // Đã ghi nhận trước đó (IPN và Return URL đều gọi) → không ghi lại
  if (order.onlinePayment.paidAt) return { RspCode: "02", Message: "Order already confirmed" };

  const success = query.vnp_ResponseCode === "00" && query.vnp_TransactionStatus === "00";
  // findOneAndUpdate để hook của model phát "order:updated" → app và Admin Web cập nhật ngay
  await Order.findOneAndUpdate(
    { _id: order._id, "onlinePayment.paidAt": null },
    {
      $set: {
        "onlinePayment.responseCode": query.vnp_ResponseCode,
        "onlinePayment.transactionNo": query.vnp_TransactionNo ?? null,
        "onlinePayment.bankCode": query.vnp_BankCode ?? null,
        ...(success ? { "onlinePayment.paidAt": new Date() } : {}),
      },
    },
    { returnDocument: "after" }
  );
  console.log(`[VNPay] Đơn ${order._id}: ${success ? "thanh toán thành công" : `thất bại (mã ${query.vnp_ResponseCode})`}`);
  return { RspCode: "00", Message: "Confirm Success" };
};

// GET /api/payments/vnpay/ipn - VNPay gọi thẳng tới server để báo kết quả (nguồn chính thức)
export const vnpayIpn = async (req, res) => {
  try {
    if (!verifySignature(req.query)) {
      return res.json({ RspCode: "97", Message: "Invalid signature" });
    }
    res.json(await applyVnpayResult(req.query));
  } catch (error) {
    console.error("[VNPay] Lỗi IPN:", error.message);
    res.json({ RspCode: "99", Message: "Unknow error" });
  }
};

// GET /api/payments/vnpay/return - trình duyệt của khách được chuyển về đây sau khi trả tiền
// Hiện trang kết quả đơn giản; cũng ghi nhận kết quả phòng khi môi trường sandbox chưa gọi IPN
export const vnpayReturn = async (req, res) => {
  const validSignature = verifySignature(req.query);
  const success = validSignature && req.query.vnp_ResponseCode === "00";
  if (validSignature) {
    try {
      await applyVnpayResult(req.query);
    } catch (error) {
      console.error("[VNPay] Lỗi khi ghi nhận từ Return URL:", error.message);
    }
  }

  const title = !validSignature ? "Dữ liệu không hợp lệ" : success ? "Thanh toán thành công" : "Thanh toán chưa thành công";
  const message = success
    ? "Cảm ơn bạn. Hãy đóng trang này và quay lại ứng dụng Vehicle Service."
    : "Giao dịch không hoàn tất. Hãy đóng trang này, quay lại ứng dụng và thử lại.";
  res.send(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body style="font-family:Arial,sans-serif;text-align:center;padding:48px 16px;color:#1F2937">
<h2 style="color:${success ? "#2E7D32" : "#C8102E"}">${title}</h2><p>${message}</p></body></html>`);
};  