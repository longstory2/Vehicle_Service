import { useEffect } from "react";
import { Stack, router } from "expo-router";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import {
  useFonts
} from "expo-font";
import "../../global.css";
// Đăng nhập bằng JWT của server (thay cho Clerk)
import { AuthProvider } from "../../context/AuthContext";
// Import để khai báo tác vụ gửi vị trí nền ngay khi app khởi động
import "../../utils/backgroundLocation";

// Giữ màn hình splash cho đến khi load xong font
SplashScreen.preventAutoHideAsync();

// Kỹ thuật viên bấm vào thông báo "Đơn mới" → mở màn hình chi tiết đơn đó
function useNotificationObserver(isReady: boolean) {
  useEffect(() => {
    if (!isReady) return; // chưa có <Stack> thì chưa điều hướng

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
  }, [isReady]);
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    "PlusJakartaSans-ExtraLight": require("../../assets/fonts/PlusJakartaSans-ExtraLight.ttf"),
    "PlusJakartaSans-Light": require("../../assets/fonts/PlusJakartaSans-Light.ttf"),
    "PlusJakartaSans-Regular": require("../../assets/fonts/PlusJakartaSans-Regular.ttf"),
    "PlusJakartaSans-Medium": require("../../assets/fonts/PlusJakartaSans-Medium.ttf"),
    "PlusJakartaSans-SemiBold": require("../../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
    "PlusJakartaSans-Bold": require("../../assets/fonts/PlusJakartaSans-Bold.ttf"),
    "PlusJakartaSans-ExtraBold": require("../../assets/fonts/PlusJakartaSans-ExtraBold.ttf"),
  });
  // Nếu font lỗi thì vẫn mở app (dùng font hệ thống)
  const isReady = fontsLoaded || !!fontError;

  useNotificationObserver(isReady);

  useEffect(() => {
    if (isReady) SplashScreen.hideAsync();
  }, [isReady]);

  if (!isReady) return null;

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