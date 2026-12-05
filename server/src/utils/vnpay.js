import crypto from "crypto";

// Đọc cấu hình VNPay từ biến môi trường (.env trên máy, Environment trên Render)
const getConfig = () => ({
  tmnCode: process.env.VNP_TMN_CODE, // mã website (8 ký tự) VNPay gửi qua email
  hashSecret: process.env.VNP_HASH_SECRET, // chuỗi bí mật để ký dữ liệu
  payUrl: process.env.VNP_URL || "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
  returnUrl: process.env.VNP_RETURN_URL, // trang VNPay chuyển người dùng về sau khi trả tiền
});

// Thời gian theo giờ Việt Nam dạng yyyyMMddHHmmss (VNPay yêu cầu GMT+7, server Render chạy giờ UTC)
const formatVnTime = (date) => {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    vn.getUTCFullYear() +
    pad(vn.getUTCMonth() + 1) +
    pad(vn.getUTCDate()) +
    pad(vn.getUTCHours()) +
    pad(vn.getUTCMinutes()) +
    pad(vn.getUTCSeconds())
  );
};

// Sắp xếp tham số theo tên và mã hóa giá trị đúng cách VNPay làm (khoảng trắng thành dấu +)
const sortAndEncode = (params) => {
  const sorted = {};
  for (const key of Object.keys(params).sort()) {
    sorted[key] = encodeURIComponent(params[key]).replace(/%20/g, "+");
  }
  return sorted;
};

// Chuỗi "a=1&b=2" từ object đã sắp xếp
const toQuery = (sorted) =>
  Object.entries(sorted)
    .map(([key, value]) => `${key}=${value}`)
    .join("&");

// Chữ ký HMAC-SHA512 của chuỗi dữ liệu
const sign = (data, secret) =>
  crypto.createHmac("sha512", secret).update(Buffer.from(data, "utf-8")).digest("hex");

// Tạo đường dẫn thanh toán VNPay
// amount: số tiền (VND); txnRef: mã giao dịch duy nhất; orderInfo: mô tả không dấu
export const buildPaymentUrl = ({ amount, txnRef, orderInfo, ipAddr }) => {
  const { tmnCode, hashSecret, payUrl, returnUrl } = getConfig();
  const now = new Date();

  const params = {
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: tmnCode,
    vnp_Amount: Math.round(amount * 100), // VNPay tính theo đơn vị nhỏ nhất: 10.000đ → 1000000
    vnp_CurrCode: "VND",
    vnp_Locale: "vn",
    vnp_OrderType: "other",
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: orderInfo,
    vnp_IpAddr: ipAddr,
    vnp_ReturnUrl: returnUrl,
    vnp_CreateDate: formatVnTime(now),
    vnp_ExpireDate: formatVnTime(new Date(now.getTime() + 15 * 60 * 1000)), // link hết hạn sau 15 phút
  };

  const query = toQuery(sortAndEncode(params));
  return `${payUrl}?${query}&vnp_SecureHash=${sign(query, hashSecret)}`;
};

// Kiểm tra dữ liệu VNPay gửi về (Return URL hoặc IPN) có đúng chữ ký không
// Trả về true nếu dữ liệu không bị sửa trên đường truyền
export const verifySignature = (query) => {
  const { vnp_SecureHash, vnp_SecureHashType, ...params } = query;
  if (!vnp_SecureHash) return false;
  const expected = sign(toQuery(sortAndEncode(params)), getConfig().hashSecret);
  return expected.toLowerCase() === String(vnp_SecureHash).toLowerCase();
};