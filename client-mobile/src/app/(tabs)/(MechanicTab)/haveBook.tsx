// Kỹ thuật viên: nhận hoặc từ chối đơn
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Pressable,
    RefreshControl,
    Text,
    View,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { apiRequest } from "../../../../utils/api";
import BackButton from "../../../../components/BackButton";
import { subscribeOrderUpdates } from "../../../../utils/socket";

type Customer = {
    fullName: string;
    phone?: string;
};

type Order = {
    _id: string;
    customerId: Customer;
    serviceDetails: {
        category?: string;
        serviceName?: string;
        sparePart?: string;
        vehicleType?: string;
        vehicleMake?: string;
        plate?: string;
        mileage?: string;
        description?: string;
    };
    address: string;
    estimatedPrice: number;
    createdAt: string;
    customerSelectedTechnician?: boolean;
    offers?: {
        technicianId: string;
        offeredAt: string;
        // Hạn chót phản hồi do server tính theo thời gian chờ quản trị viên cấu hình (lượt mời cũ không có → null)
        expiresAt?: string | null;
        response: "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED";
    }[];
};

const HaveBookScreen = () => {
    // ===== 1. Tham số và trạng thái =====
    const params = useLocalSearchParams<{ orderId?: string | string[] }>();
    const requestedOrderId = Array.isArray(params.orderId)
        ? params.orderId[0]
        : params.orderId;
    const [orders, setOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [workingId, setWorkingId] = useState<string | null>(null); // đơn đang xử lý
    const [errorMessage, setErrorMessage] = useState("");
    const [currentTime, setCurrentTime] = useState(0); // dùng cho đếm ngược

    const loading = useRef(false); // tránh gọi API chồng nhau

    // Đồng hồ cập nhật mỗi giây
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    // ===== 2. Tải danh sách đơn =====
    const loadOrders = useCallback(
        async () => {
            if (loading.current) return;

            loading.current = true;
            setErrorMessage("");

            try {
                const data = await apiRequest<Order[]>("/orders/available");
                setOrders(data);
            } catch (error) {
                setErrorMessage(
                    error instanceof Error
                        ? error.message
                        : "Không tải được danh sách đơn."
                );
            } finally {
                loading.current = false;
                setIsLoading(false);
                setRefreshing(false);
            }
        },
        []
    );

    useFocusEffect(
        useCallback(() => {
            void loadOrders();

            // Thời gian thực: có đơn mới mời mình, hoặc khách hủy đơn → tải lại danh sách ngay
            const unsubscribe = subscribeOrderUpdates(() => void loadOrders());

            // Dự phòng khi mất kết nối Socket.IO
            const pollTimer = setInterval(() => {
                void loadOrders();
            }, 15000);

            return () => {
                unsubscribe();
                clearInterval(pollTimer);
            };
        }, [loadOrders])
    );

    const refresh = () => {
        setRefreshing(true);
        void loadOrders();
    };

    // ===== 3. Nhận hoặc từ chối đơn =====
    const acceptOrder = async (orderId: string) => {
        setWorkingId(orderId);

        try {
            await apiRequest(`/orders/${orderId}/accept`, { method: "PUT" });
            setOrders((current) => current.filter((order) => order._id !== orderId));
            router.replace("/(tabs)/(MechanicTab)/home");
        } catch (error) {
            Alert.alert(
                "Không nhận được đơn",
                error instanceof Error ? error.message : "Vui lòng tải lại danh sách."
            );
            void loadOrders();
        } finally {
            setWorkingId(null);
        }
    };

    const rejectOrder = async (orderId: string) => {
        setWorkingId(orderId);

        try {
            await apiRequest(`/orders/${orderId}/reject`, { method: "PUT" });
            setOrders((current) => current.filter((order) => order._id !== orderId));
        } catch (error) {
            Alert.alert(
                "Không từ chối được đơn",
                error instanceof Error ? error.message : "Vui lòng tải lại danh sách."
            );
            void loadOrders();
        } finally {
            setWorkingId(null);
        }
    };

    // Đưa đơn mở từ thông báo lên đầu
    const visibleOrders = orders;
    const prioritizedOrders = requestedOrderId
        ? [...visibleOrders].sort(
            (first, second) =>
                Number(second._id === requestedOrderId) -
                Number(first._id === requestedOrderId),
        )
        : visibleOrders;

    // ===== 4. Giao diện =====
    if (isLoading) {
        return (
            <View className="flex-1 items-center justify-center gap-2">
                <ActivityIndicator />
                <Text className="text-center text-[#666666] font-jakarta">Đang tải đơn hàng...</Text>
            </View>
        );
    }

    return (
        <View className="flex-1 bg-[#f7f8fa]">
            <View className="min-h-14 flex-row items-center justify-center mt-10 bg-[#9dccf5]">
                <BackButton style={{ position: "absolute", left: 10 }} />
                <Text className="text-[20px] font-jakarta-bold text-[#111111]">Đơn đang chờ</Text>
            </View>

            {errorMessage ? (
                <Text className="mb-3 text-[#b00020] font-jakarta">{errorMessage}</Text>
            ) : null}

            <FlatList
                data={prioritizedOrders}
                keyExtractor={(item) => item._id}
                contentContainerClassName={visibleOrders.length === 0 ? "grow justify-center" : undefined}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={refresh} />
                }
                ListEmptyComponent={
                    <Text className="text-center text-[#666666] font-jakarta">
                        Hiện chưa có đơn nào đang chờ.
                    </Text>
                }
                renderItem={({ item }) => {
                    const details = item.serviceDetails;
                    const isWorking = workingId === item._id;
                    const pendingOffer = item.offers?.find((offer) => offer.response === "PENDING");
                    // Đếm ngược theo hạn chót server gửi về; lượt mời cũ chưa có expiresAt thì tính 60 giây như trước
                    const offerExpiresAt = pendingOffer
                        ? pendingOffer.expiresAt
                            ? Date.parse(pendingOffer.expiresAt)
                            : Date.parse(pendingOffer.offeredAt) + 60_000
                        : 0;
                    const remainingSeconds = currentTime > 0 && item.customerSelectedTechnician && pendingOffer
                        ? Math.max(0, Math.ceil((offerExpiresAt - currentTime) / 1000))
                        : null;
                    const offerExpired = remainingSeconds === 0;

                    return (
                        <View
                            className={`mb-3 gap-2 rounded-xl bg-white p-4 ${item._id === requestedOrderId
                                ? "border-2 border-[#16835d]"
                                : ""
                                }`}>
                            {item._id === requestedOrderId ? (
                                <Text className="font-jakarta-bold text-[#16835d]">
                                    Đơn mới dành cho bạn
                                </Text>
                            ) : null}
                            <Text className="text-[17px] font-jakarta-bold">
                                {details.category || details.serviceName || "Yêu cầu dịch vụ"}
                            </Text>

                            <Text className="font-jakarta">
                                <Text className="font-jakarta-bold">Khách hàng:</Text>
                                {item.customerId?.fullName ?? "Khách hàng"}
                            </Text>

                            {item.customerId?.phone ? (
                                <Text className="font-jakarta">
                                    <Text className="font-jakarta-bold">Số điện thoại:</Text>
                                    {item.customerId.phone}
                                </Text>
                            ) : null}

                            <Text className="font-jakarta">
                                <Text className="font-jakarta-bold">Thời gian đặt:</Text>
                                {new Date(item.createdAt).toLocaleString("vi-VN")}
                            </Text>

                            <Text className="font-jakarta">
                                <Text className="font-jakarta-bold">Địa chỉ:</Text>
                                {item.address}
                            </Text>

                            {details.vehicleType || details.vehicleMake ? (
                                <Text className="font-jakarta">
                                    <Text className="font-jakarta-bold">Xe:</Text>
                                    {[details.vehicleType, details.vehicleMake]
                                        .filter(Boolean)
                                        .join(" - ")}
                                </Text>
                            ) : null}

                            {details.plate ? (
                                <Text className="font-jakarta">
                                    <Text className="font-jakarta-bold">Biển số:</Text>
                                    {details.plate}
                                </Text>
                            ) : null}

                            {details.description ? (
                                <Text className="font-jakarta">
                                    <Text className="font-jakarta-bold">Mô tả:</Text>
                                    {details.description}
                                </Text>
                            ) : null}

                            <Text className="font-jakarta-bold">
                                Ước tính: {item.estimatedPrice.toLocaleString("vi-VN")} VND
                            </Text>

                            {remainingSeconds !== null ? (
                                <Text className={offerExpired ? "font-jakarta-bold text-[#b42318]" : "font-jakarta-semibold text-[#b54708]"}>
                                    {offerExpired
                                        ? "Đã hết thời gian xác nhận"
                                        : `Vui lòng phản hồi trong ${remainingSeconds} giây`}
                                </Text>
                            ) : null}

                            <View className="mt-1 flex-row gap-2.5">
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={isWorking || offerExpired}
                                    onPress={() => void rejectOrder(item._id)}
                                    className="min-h-11 flex-1 items-center justify-center rounded-lg bg-[#b42318]">
                                    <Text className="font-jakarta-bold text-white">Từ chối</Text>
                                </Pressable>

                                <Pressable
                                    accessibilityRole="button"
                                    disabled={isWorking || offerExpired}
                                    onPress={() => void acceptOrder(item._id)}
                                    className="min-h-11 flex-1 items-center justify-center rounded-lg bg-[#16835d]">
                                    {isWorking ? (
                                        <ActivityIndicator color="#fff" />
                                    ) : (
                                        <Text className="font-jakarta-bold text-white">Xác nhận đơn</Text>
                                    )}
                                </Pressable>
                            </View>
                        </View>
                    );
                }} />
        </View>
    );
};

export default HaveBookScreen;
