import { io } from "socket.io-client";
import { getToken } from "../utils/authStorage";

// Cùng server với axiosClient, nhưng không có phần /api
// Cùng server với axiosClient nhưng bỏ phần /api ở cuối
const SOCKET_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");

// Một kết nối Socket.IO dùng chung cho toàn Admin Web
let socket = null;

// Lấy kết nối dùng chung, tạo ở lần gọi đầu tiên
export const getSocket = () => {
  if (!socket) {
    socket = io(SOCKET_URL, {
      // Gửi JWT để server xác thực; viết dạng hàm để lần tự kết nối lại cũng lấy token mới nhất
      auth: (cb) => cb({ token: getToken() }),
    });
    socket.on("connect_error", (err) => console.warn("[Realtime] Không kết nối được:", err.message));
  }
  return socket;
};

// Đăng xuất: đóng kết nối, lần đăng nhập sau tạo kết nối mới với token mới
export const disconnectSocket = () => {
  socket?.disconnect();
  socket = null;
};