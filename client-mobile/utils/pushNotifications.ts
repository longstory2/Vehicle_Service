import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { apiRequest } from "./api";

// Khi app ĐANG MỞ, mặc định Expo không hiện thông báo → bật banner + âm thanh
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
    }),
});

// Xin quyền thông báo, lấy Expo push token rồi gửi lên server
// Trả về token, hoặc null nếu không lấy được (web, Expo Go, người dùng từ chối quyền)
export const registerPushToken = async (): Promise<string | null> => {
    if (Platform.OS === "web") return null; // trình duyệt không dùng push của Expo

    try {
        // Android: tạo kênh "orders" (server gửi với channelId: "orders"), mức MAX để hiện nổi + rung
        if (Platform.OS === "android") {
            await Notifications.setNotificationChannelAsync("orders", {
                name: "Đơn mới",
                importance: Notifications.AndroidImportance.MAX,
                // sound: "default",
                vibrationPattern: [0, 400, 200, 400],
            });
        }

        // Xin quyền (Android 13+ và iOS sẽ hiện hộp thoại hỏi người dùng)
        let { granted } = await Notifications.getPermissionsAsync();
        if (!granted) {
            granted = (await Notifications.requestPermissionsAsync()).granted;
        }
        if (!granted) return null;

        // projectId do lệnh "eas init" ghi vào app.json
        const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
        const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

        await apiRequest("/auth/push-token", { method: "PUT", body: { token } });
        console.log("[Thông báo] Đã đăng ký token:", token);
        return token;
    } catch (error) {
        // Chạy bằng Expo Go hoặc chưa cấu hình Firebase sẽ rơi vào đây → app vẫn dùng bình thường
        console.log("[Thông báo] Không đăng ký được:", error);
        return null;
    }
};

// Đăng xuất: báo server xóa token để máy này không nhận thông báo của tài khoản cũ nữa
export const unregisterPushToken = async () => {
    try {
        await apiRequest("/auth/push-token", { method: "PUT", body: { token: null } });
    } catch {
        // Mất mạng lúc đăng xuất thì bỏ qua; server sẽ tự xóa token hỏng khi gửi lỗi
    }
};