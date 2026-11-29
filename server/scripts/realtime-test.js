// Thử kết nối Socket.IO như một client: node scripts/realtime-test.js <JWT>
// In ra mọi sự kiện "order:updated" mà tài khoản đó nhận được
import { io } from "socket.io-client";

const token = process.argv[2];
if (!token) {
  console.log("Cách dùng: node scripts/realtime-test.js <token đăng nhập>");
  process.exit(1);
}

const socket = io("http://localhost:5000", { auth: { token } });

socket.on("connect", () => console.log("Đã kết nối, socket id =", socket.id));
socket.on("connect_error", (error) => console.log("Không kết nối được:", error.message));
socket.on("order:updated", (data) => console.log("order:updated", JSON.stringify(data, null, 2)));