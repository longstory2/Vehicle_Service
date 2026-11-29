import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

// Đối tượng Socket.IO dùng chung cho cả server (null = chưa khởi động)
let io = null;

// ObjectId hoặc document đã populate → chuỗi id
const toId = (value) => (value?._id ?? value)?.toString() ?? null;

// Gọi một lần trong server.js, gắn Socket.IO vào cùng cổng với Express
export const initRealtime = (httpServer) => {
  io = new Server(httpServer, { cors: { origin: "*" } }); // cho phép app và Admin Web kết nối

  // Xác thực trước khi cho kết nối: client gửi JWT trong auth.token (giống header Bearer của API)
  io.use(async (socket, next) => {
    try {
      const decoded = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("role isLocked");
      if (!user || user.isLocked) return next(new Error("Tài khoản không tồn tại hoặc đã bị khóa"));
      socket.data.user = { id: String(user._id), role: user.role };
      next();
    } catch {
      next(new Error("Bạn chưa đăng nhập"));
    }
  });

  io.on("connection", (socket) => {
    const { id, role } = socket.data.user;
    // Mỗi người dùng vào "phòng" riêng user:<id>; mọi quản trị viên vào chung phòng admins
    socket.join(`user:${id}`);
    if (role === "admin") socket.join("admins");
    console.log(`[Realtime] ${role} ${id} đã kết nối`);
    socket.on("disconnect", () => console.log(`[Realtime] ${role} ${id} đã ngắt kết nối`));
  });

  console.log("Socket.IO đã sẵn sàng");
};

// Báo cho mọi người liên quan biết một đơn vừa thay đổi
// Chỉ gửi thông tin gọn; client cần chi tiết thì gọi lại GET /api/orders/:id
export const emitOrderChanged = (order) => {
  if (!io || !order) return;

  const location = order.technicianLocation;
  const payload = {
    orderId: String(order._id),
    status: order.status,
    technicianId: toId(order.technicianId),
    // Vị trí kỹ thuật viên: khách cập nhật bản đồ ngay, không cần gọi API
    technicianLocation: location?.latitude != null
      ? { latitude: location.latitude, longitude: location.longitude, updatedAt: location.updatedAt }
      : null,
    updatedAt: order.updatedAt,
  };

  // Người nhận: khách của đơn, kỹ thuật viên đã nhận, người đang được mời nhận (offer PENDING), quản trị viên
  const rooms = new Set(["admins"]);
  if (order.customerId) rooms.add(`user:${toId(order.customerId)}`);
  if (order.technicianId) rooms.add(`user:${toId(order.technicianId)}`);
  for (const offer of order.offers || []) {
    if (offer.response === "PENDING") rooms.add(`user:${toId(offer.technicianId)}`);
  }

  io.to([...rooms]).emit("order:updated", payload);
};