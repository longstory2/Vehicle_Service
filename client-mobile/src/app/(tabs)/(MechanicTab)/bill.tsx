import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { apiRequest, ApiError } from "../../../../utils/api";
import BackButton from "../../../../components/BackButton";
import { formatOrderId } from "../../../../utils/orderId";

type Order = {
    _id: string;
    displayId?: string;
    status: string;
    estimatedPrice: number;
    totalPrice?: number;
    completedAt?: string | null;
    paymentMethod: string;
    cashPaymentConfirmedAt?: string | null;
    onlinePayment?: { paidAt?: string | null } | null; // thanh toán VNPay của khách
    serviceDetails: {
        category?: string;
        serviceName?: string;
        vehicleType?: string;
        vehicleMake?: string;
        plate?: string;
    };
    additionalParts?: { name: string; quantity: number; unitPrice: number }[];
    customerId?: { fullName?: string; phone?: string } | null;
    technicianRating?: { score: number | null; comment: string };
};

const formatCurrency = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;
const paymentMethodLabels: Record<string, string> = {
    cash: "Tiền mặt",
    momo: "MoMo",
    vnpay: "VNPay",
};

const Bill = () => {
    const params = useLocalSearchParams<{ orderId?: string | string[] }>();
    const orderId = Array.isArray(params.orderId) ? params.orderId[0] : params.orderId;
    const [order, setOrder] = useState<Order | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [rating, setRating] = useState(5);
    const [review, setReview] = useState("");
    const [submittingRating, setSubmittingRating] = useState(false);
    const [confirmingCashPayment, setConfirmingCashPayment] = useState(false);
    const [switchingToCash, setSwitchingToCash] = useState(false);

    useEffect(() => {
        let active = true;
        if (!orderId) return () => {
            active = false;
        };

        void apiRequest<Order>(`/orders/${orderId}`)
            .then((data) => {
                if (active) {
                    setOrder(data);
                    setError("");
                }
            })
            .catch((loadError: unknown) => {
                if (active) {
                    setError(loadError instanceof Error ? loadError.message : "Không tải được hóa đơn.");
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [orderId]);

    const submitRating = async () => {
        if (!order || submittingRating) return;
        setSubmittingRating(true);
        try {
            const updated = await apiRequest<Order>(`/orders/${order._id}/technician-rating`, {
                method: "PUT",
                body: { score: rating, comment: review },
            });
            setOrder(updated);
            Alert.alert("Đã lưu đánh giá", "Đánh giá khách hàng đã được lưu.");
        } catch (submitError) {
            Alert.alert(
                "Không gửi được đánh giá",
                submitError instanceof Error ? submitError.message : "Vui lòng thử lại.",
            );
        } finally {
            setSubmittingRating(false);
        }
    };

    const saveCashPaymentConfirmation = async () => {
        if (!order || confirmingCashPayment) return;
        setConfirmingCashPayment(true);
        try {
            const updated = await apiRequest<Order>(`/orders/${order._id}/confirm-cash-payment`, {
                method: "PUT",
            });
            setOrder(updated);
            Alert.alert("Đã xác nhận", "Bạn đã xác nhận nhận đủ tiền mặt từ khách hàng.");
        } catch (confirmError) {
            Alert.alert(
                "Không xác nhận được thanh toán",
                confirmError instanceof Error ? confirmError.message : "Vui lòng thử lại.",
            );
        } finally {
            setConfirmingCashPayment(false);
        }
    };

    const confirmCashPayment = () => {
        Alert.alert(
            "Xác nhận thanh toán tiền mặt",
            "Bạn xác nhận đã nhận đủ tiền mặt từ khách hàng cho đơn hàng này?",
            [
                { text: "Chưa nhận đủ", style: "cancel" },
                {
                    text: "Đã nhận đủ",
                    onPress: () => void saveCashPaymentConfirmation(),
                },
            ],
        );
    };

    const saveSwitchToCash = async () => {
        if (!order || switchingToCash) return;
        setSwitchingToCash(true);
        try {
            const updated = await apiRequest<Order>(`/orders/${order._id}/switch-vnpay-to-cash`, {
                method: "PUT",
            });
            setOrder(updated);
            Alert.alert("Đã thay đổi", "Đơn đã chuyển sang thanh toán tiền mặt.");
        } catch (switchError) {
            if (switchError instanceof ApiError && switchError.status === 404) {
                Alert.alert(
                    "Server chưa hỗ trợ thao tác này",
                    "API đổi VNPay sang tiền mặt chưa được deploy. Hãy deploy code server mới lên Render rồi thử lại.",
                );
                return;
            }
            Alert.alert(
                "Không thay đổi được phương thức",
                switchError instanceof Error ? switchError.message : "Vui lòng thử lại.",
            );
        } finally {
            setSwitchingToCash(false);
        }
    };

    const switchToCash = () => {
        Alert.alert(
            "Thay đổi sang tiền mặt",
            "Khách không thể thanh toán VNPay? Bạn có muốn chuyển đơn sang thanh toán tiền mặt?",
            [
                { text: "Không", style: "cancel" },
                {
                    text: "Thay đổi",
                    onPress: () => void saveSwitchToCash(),
                },
            ],
        );
    };

    if (!orderId) {
        return (
            <SafeAreaView className="flex-1 items-center justify-center gap-3 p-5">
                <Text accessibilityRole="alert" className="text-center text-[#b42318]">
                    Không tìm thấy mã đơn để hiển thị hóa đơn.
                </Text>
                <Pressable onPress={() => router.back()} className="items-center rounded-[10px] bg-[#80b5f8] p-3.5">
                    <Text className="text-base font-bold text-[#111111]">Quay lại</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    if (loading) {
        return (
            <SafeAreaView className="flex-1 items-center justify-center gap-3 p-5">
                <ActivityIndicator />
                <Text>Đang tải hóa đơn...</Text>
            </SafeAreaView>
        );
    }

    if (!order) {
        return (
            <SafeAreaView className="flex-1 items-center justify-center gap-3 p-5">
                <Text accessibilityRole="alert" className="text-center text-[#b42318]">{error}</Text>
                <Pressable onPress={() => router.back()} className="items-center rounded-[10px] bg-[#80b5f8] p-3.5">
                    <Text className="text-base font-bold text-[#111111]">Quay lại</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    const serviceName = order.serviceDetails.serviceName || order.serviceDetails.category || "Dịch vụ sửa xe";
    const total = order.totalPrice ?? order.estimatedPrice;
    // Chỉ cho đánh giá khách khi khách đã thanh toán (tiền mặt đã xác nhận, hoặc VNPay đã trả)
    const canShowRating =
        order.paymentMethod === "momo"
        || (order.paymentMethod === "cash" && Boolean(order.cashPaymentConfirmedAt))
        || (order.paymentMethod === "vnpay" && Boolean(order.onlinePayment?.paidAt));

    return (
        <SafeAreaView edges={["top"]} className="flex-1 bg-[#f5f5f5]">
            <View className="relative min-h-14 flex-row items-center justify-center bg-[#9dccf5] px-5">
                <BackButton style={{ position: "absolute", left: 10 }} />
                <Text className="text-lg font-bold text-[#111111]">Hóa đơn và đánh giá</Text>
            </View>
            {error ? <Text accessibilityRole="alert" className="text-center text-[#b42318]">{error}</Text> : null}
            <ScrollView contentContainerClassName="gap-3 p-3.5 pb-8" showsVerticalScrollIndicator={false}>
                <View className="gap-2.5 rounded-xl bg-white p-4">
                    <Text className="text-lg font-bold text-[#111111]">Chi tiết đơn</Text>
                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Mã đơn</Text>: {formatOrderId(order._id, order.displayId)}
                    </Text>
                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Dịch vụ</Text>: {serviceName}
                    </Text>

                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Xe</Text>: {[order.serviceDetails.vehicleType, order.serviceDetails.vehicleMake]
                            .filter(Boolean)
                            .join(" ") || "Chưa cung cấp"}
                    </Text>
                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Biển số</Text>: {order.serviceDetails.plate || "Chưa cung cấp"}
                    </Text>

                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Khách hàng</Text>: {order.customerId?.fullName || "Chưa có thông tin"}
                    </Text>

                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Số điện thoại</Text>: {order.customerId?.phone || "Chưa cung cấp"}
                    </Text>
                </View>

                <View className="gap-2.5 rounded-xl bg-white p-4">
                    <Text className="text-lg font-bold text-[#111111]">Chi tiết giá</Text>
                    <View className="flex-row justify-between gap-3">
                        <Text className="text-[15px] text-[#444444]">Phí dịch vụ cơ bản</Text>
                        <Text className="text-[15px] text-[#444444]">{formatCurrency(order.estimatedPrice)}</Text>
                    </View>
                    {order.additionalParts?.map((part, index) => (
                        <View key={`${part.name}-${index}`} className="flex-row justify-between gap-3">
                            <Text className="text-[15px] text-[#444444]">
                                {part.name} x {part.quantity}
                            </Text>
                            <Text className="text-[15px] text-[#444444]">{formatCurrency(part.unitPrice * part.quantity)}</Text>
                        </View>
                    ))}
                    <View className="mt-1.5 flex-row justify-between gap-3 border-t border-[#dddddd] pt-3">
                        <Text className="text-[17px] font-bold text-[#111111]">Tổng cộng</Text>
                        <Text className={`text-lg font-bold ${canShowRating ? "text-[#027a48]" : "text-[#d92d20]"}`}>
                            {formatCurrency(total)}
                        </Text>
                    </View>
                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Phương thức thanh toán</Text>: {paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod}
                    </Text>

                    <Text className="text-[15px] text-[#444444]">
                        <Text className="font-bold">Trạng thái đơn</Text>: {order.status === "COMPLETED" ? "Hoàn thành" : order.status}
                    </Text>

                    {order.completedAt ? (
                        <Text className="text-[15px] text-[#444444]">
                            <Text className="font-bold">Thời gian hoàn thành</Text>: {new Date(order.completedAt).toLocaleString("vi-VN")}
                        </Text>
                    ) : null}

                    {order.paymentMethod === "vnpay" ? (
                        <>
                            <Text className="text-[15px] text-[#444444]">
                                <Text className="font-bold">Trạng thái thanh toán</Text>: {order.onlinePayment?.paidAt ? "Khách đã thanh toán VNPay" : "Chờ khách thanh toán VNPay"}
                            </Text>
                            {order.status === "COMPLETED" && !order.onlinePayment?.paidAt ? (
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={switchingToCash}
                                    onPress={switchToCash}
                                    className={`items-center rounded-[10px] p-3.5 ${switchingToCash ? "bg-[#b8d5f3]" : "bg-[#80b5f8]"}`}
                                >
                                    <Text className="text-base font-bold text-[#111111]">
                                        {switchingToCash ? "Đang thay đổi..." : "Thay đổi qua tiền mặt"}
                                    </Text>
                                </Pressable>
                            ) : null}
                        </>
                    ) : null}

                    {order.paymentMethod === "cash" ? (
                        <>
                            <Text className="text-[15px] text-[#444444]">
                                Trạng thái thanh toán: {order.cashPaymentConfirmedAt ? "Đã xác nhận nhận tiền mặt" : "Chưa xác nhận nhận tiền mặt"}
                            </Text>
                            {order.status === "COMPLETED" && !order.cashPaymentConfirmedAt ? (
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={confirmingCashPayment}
                                    onPress={confirmCashPayment}
                                    className={`items-center rounded-[10px] p-3.5 ${confirmingCashPayment ? "bg-[#b8d5f3]" : "bg-[#80b5f8]"}`}
                                >
                                    <Text className="text-base font-bold text-[#111111]">
                                        {confirmingCashPayment ? "Đang xác nhận..." : "Xác nhận đã nhận tiền mặt"}
                                    </Text>
                                </Pressable>
                            ) : null}
                        </>
                    ) : null}

                </View>
                {canShowRating ? (
                    <View className="gap-2.5 rounded-xl bg-white p-4">
                        <Text className="text-lg font-bold text-[#111111]">Đánh giá khách hàng</Text>
                        {order.technicianRating?.score ? (
                            <>
                                <Text className="text-[15px] text-[#444444]">Bạn đã đánh giá {order.technicianRating.score}/5 sao.</Text>
                                {order.technicianRating.comment ? (
                                    <Text className="text-[15px] text-[#444444]">Nhận xét: {order.technicianRating.comment}</Text>
                                ) : null}
                            </>
                        ) : order.status !== "COMPLETED" ? (
                            <Text className="text-[15px] text-[#444444]">Bạn có thể đánh giá sau khi đơn hoàn thành.</Text>
                        ) : (
                            <>
                                <View className="flex-row justify-center gap-2">
                                    {Array.from({ length: 5 }, (_, index) => {
                                        const score = index + 1;
                                        return (
                                            <Pressable
                                                key={score}
                                                accessibilityRole="button"
                                                accessibilityLabel={`${score} sao`}
                                                onPress={() => setRating(score)}
                                            >
                                                <Text className={`text-4xl ${score <= rating ? "text-[#ffb900]" : "text-[#999999]"}`}>★</Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                                <TextInput
                                    accessibilityLabel="Nhận xét về dịch vụ"
                                    value={review}
                                    onChangeText={setReview}
                                    placeholder="Nhận xét (không bắt buộc)"
                                    multiline
                                    className="min-h-[100px] rounded-[10px] border border-[#d0d5dd] p-3"
                                />
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={submittingRating}
                                    onPress={() => void submitRating()}
                                    className="items-center rounded-[10px] bg-[#80b5f8] p-3.5"
                                >
                                    <Text className="text-base font-bold text-[#111111]">
                                        {submittingRating ? "Đang gửi..." : "Gửi đánh giá"}
                                    </Text>
                                </Pressable>
                            </>
                        )}
                    </View>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
};

export default Bill;
