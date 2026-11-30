import { useEffect, useRef } from "react";
import { getSocket } from "../api/socket";

// Gọi onUpdate(events) mỗi khi server báo có đơn thay đổi (sự kiện "order:updated")
// events: mảng các sự kiện nhận được trong khoảng delayMs
// Gom lại vì kỹ thuật viên gửi vị trí liên tục → tránh gọi API dồn dập
export default function useOrderUpdates(onUpdate, delayMs = 1000) {
  const callbackRef = useRef(onUpdate);

  // Luôn giữ hàm mới nhất (đọc được state mới nhất) mà không phải đăng ký lại sự kiện
  useEffect(() => {
    callbackRef.current = onUpdate;
  });

  useEffect(() => {
    const socket = getSocket();
    let timer = null;
    let batch = [];

    const handleUpdate = (event) => {
      batch.push(event);
      clearTimeout(timer);
      timer = setTimeout(() => {
        const events = batch;
        batch = [];
        callbackRef.current(events);
      }, delayMs);
    };

    socket.on("order:updated", handleUpdate);
    return () => {
      // Rời trang → bỏ đăng ký, không gọi hàm của trang đã đóng
      socket.off("order:updated", handleUpdate);
      clearTimeout(timer);
    };
  }, [delayMs]);
}