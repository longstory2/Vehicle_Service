import http from "http";
import dotenv from "dotenv";
import app from "./app.js";
import connectDB from "./config/db.js";
import { startDispatcher } from "./services/dispatcher.js";
import { initRealtime } from "./services/realtime.js";

// Nạp biến môi trường từ file .env (phải chạy trước khi dùng process.env)
dotenv.config();

const PORT = process.env.PORT || 5000;

// Express và Socket.IO dùng chung một server HTTP, chung cổng 5000
const server = http.createServer(app);
initRealtime(server);

// Kết nối database xong mới mở server và bật bộ ghép cặp
connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`Server chạy tại http://localhost:${PORT}`);
  });
  startDispatcher();
});