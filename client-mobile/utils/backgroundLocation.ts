import { Platform } from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { apiRequest } from "./api";

// Tên tác vụ chạy nền gửi vị trí kỹ thuật viên
export const LOCATION_TASK = "technician-location";

// BẮT BUỘC khai báo ở phạm vi ngoài cùng (không nằm trong component):
// khi app chạy nền, hệ điều hành gọi lại hàm này dù không có màn hình nào đang mở
TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
    if (error) return;
    const { locations } = data as { locations: Location.LocationObject[] };
    const latest = locations?.[locations.length - 1]; // chỉ cần vị trí mới nhất
    if (!latest) return;

    try {
        // Server cập nhật currentLocation + lastSeenAt → bộ ghép cặp biết kỹ thuật viên đang trực ở đâu
        await apiRequest("/technicians/location", {
            method: "PUT",
            body: { latitude: latest.coords.latitude, longitude: latest.coords.longitude },
        });
    } catch (sendError) {
        console.log("[Vị trí nền] Không gửi được:", sendError);
    }
});

// Bật gửi vị trí nền (gọi khi kỹ thuật viên "Bật nhận đơn")
// Trả về false nếu không được cấp quyền "Luôn cho phép" hoặc đang chạy Expo Go
export const startBackgroundLocation = async (): Promise<boolean> => {
    if (Platform.OS === "web") return false;

    try {
        const foreground = await Location.requestForegroundPermissionsAsync();
        if (!foreground.granted) return false;

        // Android 11+: hệ điều hành mở trang cài đặt, người dùng chọn "Luôn cho phép"
        const background = await Location.requestBackgroundPermissionsAsync();
        if (!background.granted) return false;

        // Đang chạy rồi thì thôi, tránh bật 2 lần
        if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) return true;

        await Location.startLocationUpdatesAsync(LOCATION_TASK, {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 30000, // Android: tối đa 30 giây gửi 1 lần (đủ cho ghép cặp, đỡ tốn pin)
            distanceInterval: 50, // di chuyển ít nhất 50 m mới gửi
            showsBackgroundLocationIndicator: true, // iOS: hiện biểu tượng định vị trên thanh trạng thái
            // Android bắt buộc có thông báo thường trực khi dùng vị trí nền
            foregroundService: {
                notificationTitle: "Đang nhận đơn",
                notificationBody: "Vehicle Service đang dùng vị trí để gửi đơn gần bạn",
                notificationColor: "#208AEF",
            },
        });
        return true;
    } catch (error) {
        console.log("[Vị trí nền] Không bật được:", error);
        return false;
    }
};

// Tắt gửi vị trí nền (gọi khi "Tắt nhận đơn" hoặc đăng xuất)
export const stopBackgroundLocation = async () => {
    try {
        if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
            await Location.stopLocationUpdatesAsync(LOCATION_TASK);
        }
    } catch {
        // chưa từng bật (web, Expo Go) → bỏ qua
    }
};