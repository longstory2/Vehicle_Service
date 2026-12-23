import * as Location from "expo-location";
import { isWithinHoChiMinhBounds } from "../constants/serviceArea";

// Lấy vị trí GPS dùng chung cho khách hàng và kỹ thuật viên.
export const getCurrentLocation = async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
        throw new Error("Hãy cấp quyền vị trí để tìm vị trí hiện tại.");
    }

    const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
    });
    const { latitude, longitude } = position.coords;

    if (!isWithinHoChiMinhBounds(latitude, longitude)) {
        throw new Error("Vị trí hiện tại nằm ngoài khu vực TP.HCM.");
    }

    return { latitude, longitude };
};
