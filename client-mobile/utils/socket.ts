import { io, Socket } from "socket.io-client";
import { API_URL } from "./api";
import { getToken } from "./tokenStorage";

// Sự kiện server gửi khi một đơn thay đổi
export type OrderUpdatedEvent = {
    orderId: string;
    status: string;
    technicianId: string | null;
    technicianLocation: { latitude: number; longitude: number; updatedAt?: string } | null;
    updatedAt?: string;
};

// Socket.IO dùng cùng địa chỉ server nhưng không có phần /api
const SOCKET_URL = API_URL.replace(/\/api\/?$/, "");

// Một kết nối dùng chung cho cả app
let socket: Socket | null = null;

// Lấy kết nối dùng chung, tạo ở lần gọi đầu tiên
export const getSocket = (): Socket => {
    if (!socket) {
        socket = io(SOCKET_URL, {
            transports: ["websocket"], // React Native chạy ổn định nhất với websocket
            // Viết dạng hàm: mỗi lần (tự) kết nối lại đều đọc token mới nhất trong SecureStore
            auth: (cb) => {
                void getToken().then((token) => cb({ token }));
            },
        });
        socket.on("connect", () => console.log("[Realtime] Đã kết nối"));
        socket.on("connect_error", (error) => console.log("[Realtime] Không kết nối được:", error.message));
    }
    return socket;
};

// Đăng ký nghe "order:updated"; trả về hàm hủy đăng ký (gọi trong phần dọn dẹp của useEffect)
export const subscribeOrderUpdates = (handler: (event: OrderUpdatedEvent) => void) => {
    const current = getSocket();
    current.on("order:updated", handler);
    return () => {
        current.off("order:updated", handler);
    };
};

// Đăng xuất: đóng kết nối, lần đăng nhập sau tạo kết nối mới với token mới
export const disconnectSocket = () => {
    socket?.disconnect();
    socket = null;
};