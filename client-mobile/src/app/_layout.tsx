import { useEffect } from "react";
import { Stack, router } from "expo-router";
import * as Notifications from "expo-notifications";
import "../../global.css"
// Đăng nhập bằng JWT của server (thay cho Clerk)
import { AuthProvider } from "../../context/AuthContext";
// Import để khai báo tác vụ gửi vị trí nền ngay khi app khởi động
import "../../utils/backgroundLocation";

// Kỹ thuật viên bấm vào thông báo "Đơn mới" → mở màn hình chi tiết đơn đó
function useNotificationObserver() {
  useEffect(() => {
    const openOrder = (notification: Notifications.Notification) => {
      const data = notification.request.content.data as { type?: string; orderId?: string };
      if (data?.type === "NEW_OFFER" && data.orderId) {
        router.push({ pathname: "/(tabs)/(MechanicTab)/haveBook", params: { orderId: data.orderId } });
        Notifications.clearLastNotificationResponse(); // tránh mở lại lần nữa
      }
    };

    // App đang tắt hẳn, được mở lên do bấm thông báo
    const response = Notifications.getLastNotificationResponse();
    if (response?.notification) openOrder(response.notification);

    // App đang mở hoặc đang chạy nền, người dùng bấm thông báo
    const subscription = Notifications.addNotificationResponseReceivedListener((res) => openOrder(res.notification));
    return () => subscription.remove();
  }, []);
}

export default function RootLayout() {
  useNotificationObserver();

  return (
    <AuthProvider>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </AuthProvider>
  );
}