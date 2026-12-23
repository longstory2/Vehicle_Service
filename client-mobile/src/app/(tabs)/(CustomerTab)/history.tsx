// Khách: lịch sử đơn
import { formatCurrency, statusLabels } from "../../../../utils/format";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { apiRequest } from "../../../../utils/api";
import CustomerTabBar from "../../../../components/CustomerTabBar";
import { formatOrderId } from "../../../../utils/orderId";
type Order = {
    _id: string;
    displayId?: string;
    status: string;
    createdAt: string;
    completedAt?: string | null;
    estimatedPrice: number;
    totalPrice?: number;
    address: string;
    serviceDetails: {
        category?: string;
        serviceName?: string;
        plate?: string;
    };
    additionalParts?: { name: string; quantity: number; unitPrice: number }[];
    technicianId?: { fullName?: string } | null;
    customerRating?: { score: number | null; comment: string };
};


const activeStatuses = new Set([
    "PENDING",
    "ACCEPTED",
    "ARRIVED",
    "INSPECTING",
    "AWAITING_PARTS_APPROVAL",
    "REPAIRING",
]);

const CustomerHistory = () => {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadOrders = useCallback(async () => {
        setError("");
        try {
            setOrders(await apiRequest<Order[]>("/orders/customer/mine"));
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Không tải được lịch sử đơn.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            void loadOrders();
        }, [loadOrders]),
    );

    if (loading) {
        return (
            <View className="flex-1">
                <View className="flex-1 items-center justify-center gap-2">
                    <ActivityIndicator />
                    <Text className="font-jakarta">Đang tải lịch sử...</Text>
                </View>
            </View>
        );
    }

    return (
        <View className="flex-1 bg-[#f7f8fa]">
            <View className="min-h-14 flex-row items-center justify-center mt-10 bg-[#9dccf5]">
                <Text className="text-[20px] font-jakarta-bold text-[#111111]">Lịch sử đơn đặt</Text>
            </View>
            {error ? <Text accessibilityRole="alert" className="mb-2.5 text-[#b42318] font-jakarta">{error}</Text> : null}
            <FlatList
                data={orders}
                keyExtractor={(item) => item._id}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            void loadOrders();
                        }} />
                }
                ListEmptyComponent={<Text className="pt-10 text-center text-[#666666] font-jakarta">Bạn chưa có đơn hàng nào.</Text>}
                renderItem={({ item }) => {
                    const details = item.serviceDetails;
                    return (
                        <View className="mb-3 gap-[7px] rounded-xl bg-white p-4">
                            <View className="gap-1">
                                <Text className="text-[17px] font-jakarta-bold text-[#111111]">
                                    {details.serviceName || details.category || "Dịch vụ sửa xe"}
                                </Text>
                                <Text className={`font-jakarta-bold ${item.status === "CANCELLED" ? "text-[#b42318]" : "text-[#16835d]"}`}>
                                    {statusLabels[item.status] ?? item.status}
                                </Text>
                            </View>

                            <Text className="text-xs text-[#444444] font-jakarta">
                                <Text className="font-jakarta-bold">Mã đơn:</Text> {formatOrderId(item._id, item.displayId)}
                            </Text>

                            <Text className="text-xs text-[#444444] font-jakarta">
                                <Text className="font-jakarta-bold">Biển số:</Text> {details.plate || "Chưa cung cấp"}
                            </Text>

                            <Text className="text-sm text-[#333333] font-jakarta">
                                <Text className="font-jakarta-bold">Địa chỉ:</Text> {item.address}
                            </Text>
                            {
                                item.technicianId?.fullName ? (
                                    <Text className="font-jakarta text-sm">
                                        <Text className="font-jakarta-bold">Kỹ thuật viên:</Text> {item.technicianId.fullName}
                                    </Text>
                                ) : null
                            }
                            {
                                item.additionalParts?.map((part, index) => (
                                    <Text key={`${part.name}-${index}`} className="text-sm text-[#333333] font-jakarta">
                                        {part.name} × {part.quantity} · {formatCurrency(part.unitPrice * part.quantity)}
                                    </Text>
                                ))
                            }
                            <Text className="mt-1 text-base font-jakarta-bold text-[#111111]">
                                Tổng: {formatCurrency(item.totalPrice ?? item.estimatedPrice)}
                            </Text>
                            {
                                item.completedAt ? (
                                    <Text className="text-xs text-[#777777] font-jakarta">
                                        <Text className="font-jakarta-bold">Hoàn thành:</Text> {new Date(item.completedAt).toLocaleString("vi-VN")}
                                    </Text>
                                ) : null
                            }
                            {
                                item.customerRating?.score ? (
                                    <Text className="text-sm text-[#333333] font-jakarta">
                                        Đánh giá kỹ thuật viên: {item.customerRating.score}/5
                                        {item.customerRating.comment ? ` — ${item.customerRating.comment}` : ""}
                                    </Text>
                                ) : null
                            }
                            {
                                activeStatuses.has(item.status) ? (
                                    <Pressable
                                        accessibilityRole="button"
                                        onPress={() => router.push({
                                            pathname: "/(tabs)/(CustomerTab)/book",
                                            params: { orderId: item._id },
                                        })}
                                        className="items-center rounded-lg bg-[#80b5f8] p-3">
                                        <Text className="font-jakarta-bold text-[#111111]">Tiếp tục theo dõi đơn</Text>
                                    </Pressable>
                                ) : null
                            }
                            {
                                item.status === "COMPLETED" ? (
                                    <Pressable
                                        accessibilityRole="button"
                                        onPress={() => router.push({
                                            pathname: "/(tabs)/(CustomerTab)/bill",
                                            params: { orderId: item._id },
                                        })}
                                        className="items-center rounded-lg bg-[#80b5f8] p-3">
                                        <Text className="font-jakarta-bold text-[#111111]">Xem hóa đơn / đánh giá</Text>
                                    </Pressable>
                                ) : null
                            }
                        </View>
                    );
                }} />
            < CustomerTabBar activeTab="history" />
        </View >
    );
};

export default CustomerHistory;
