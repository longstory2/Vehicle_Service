import KeyboardScrollView from "../../../../components/KeyboardScrollView";
import { formatCurrency, paymentMethodLabels } from "../../../../utils/format";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { apiRequest } from "../../../../utils/api";
import { subscribeOrderUpdates } from "../../../../utils/socket";
import BackButton from "../../../../components/BackButton";
import { formatOrderId } from "../../../../utils/orderId";
import * as WebBrowser from "expo-web-browser";

type Order = {
  [x: string]: any;
  _id: string;
  displayId?: string;
  status: string;
  estimatedPrice: number;
  totalPrice?: number;
  completedAt?: string | null;
  paymentMethod: string;
  // Thanh toán = tiền mặt
  cashPaymentConfirmedAt?: string | null;
  // Thanh toán VNPay: paidAt khác null = đã trả tiền thành công
  onlinePayment?: { paidAt?: string | null; responseCode?: string | null } | null;
  serviceDetails: {
    category?: string;
    serviceName?: string;
    vehicleType?: string;
    vehicleMake?: string;
    plate?: string;
  };
  additionalParts?: { name: string; quantity: number; unitPrice: number }[];
  technicianId?: { fullName?: string; } | null;
  customerRating?: { score: number | null; comment: string };
};

// Khách: hóa đơn, trả VNPay, đánh giá
const Bill = () => {
  const params = useLocalSearchParams<{ orderId?: string | string[] }>();
  const orderId = Array.isArray(params.orderId) ? params.orderId[0] : params.orderId;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);
  const [payingVnpay, setPayingVnpay] = useState(false); // đang tạo link / đang mở trang VNPay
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

  // Đơn đã được thanh toán chưa (tiền mặt: kỹ thuật viên xác nhận; VNPay: có paidAt; MoMo chưa tích hợp nên coi như xong)
  const isPaid =
    order?.paymentMethod === "momo"
    || (order?.paymentMethod === "cash" && Boolean(order.cashPaymentConfirmedAt))
    || (order?.paymentMethod === "vnpay" && Boolean(order.onlinePayment?.paidAt));

  // Đơn hoàn thành mà chưa thanh toán → lắng nghe cập nhật (kỹ thuật viên xác nhận tiền mặt, hoặc VNPay báo đã trả)
  const awaitingPayment = order?.status === "COMPLETED" && !isPaid;

  useEffect(() => {
    if (!orderId || !awaitingPayment) return;

    let active = true;
    let isLoading = false;
    const refreshOrder = async () => {
      if (isLoading) return;
      isLoading = true;
      try {
        const latest = await apiRequest<Order>(`/orders/${orderId}`);
        if (active) {
          setOrder(latest);
          setError("");
        }
      } catch (refreshError) {
        if (active) {
          setError(
            refreshError instanceof Error
              ? refreshError.message
              : "Không cập nhật được trạng thái thanh toán.",
          );
        }
      } finally {
        isLoading = false;
      }
    };

    // Thời gian thực: kỹ thuật viên xác nhận đã nhận tiền → tải lại ngay
    const unsubscribe = subscribeOrderUpdates((event) => {
      if (event.orderId === orderId) void refreshOrder();
    });

    // Dự phòng khi mất kết nối Socket.IO
    const timer = setInterval(() => void refreshOrder(), 15000);
    return () => {
      active = false;
      unsubscribe();
      clearInterval(timer);
    };
  }, [awaitingPayment, orderId]);
  // Bấm "Thanh toán qua VNPay": xin server link thanh toán, mở trong trình duyệt của app,
  // đóng trình duyệt thì tải lại đơn (Socket.IO cũng tự báo khi VNPay xác nhận)
  const startVnpayPayment = async () => {
    if (!order || payingVnpay) return;
    setPayingVnpay(true);
    try {
      const { paymentUrl } = await apiRequest<{ paymentUrl: string }>("/payments/vnpay/create", {
        method: "POST",
        body: { orderId: order._id },
      });
      await WebBrowser.openBrowserAsync(paymentUrl);
      const latest = await apiRequest<Order>(`/orders/${order._id}`);
      setOrder(latest);
    } catch (payError) {
      Alert.alert(
        "Không thanh toán được",
        payError instanceof Error ? payError.message : "Vui lòng thử lại.",
      );
    } finally {
      setPayingVnpay(false);
    }
  };

  const submitRating = async () => {
    if (!order || submittingRating) return;
    setSubmittingRating(true);
    try {
      const updated = await apiRequest<Order>(`/orders/${order._id}/customer-rating`, {
        method: "PUT",
        body: { score: rating, comment: review },
      });
      setOrder(updated);
      Alert.alert("Cảm ơn bạn", "Đánh giá của bạn đã được lưu.");
    } catch (submitError) {
      Alert.alert(
        "Không gửi được đánh giá",
        submitError instanceof Error ? submitError.message : "Vui lòng thử lại.",
      );
    } finally {
      setSubmittingRating(false);
    }
  };

  if (!orderId) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-5">
        <Text accessibilityRole="alert" className="text-center text-[#b42318] font-jakarta">
          Không tìm thấy mã đơn để hiển thị hóa đơn.
        </Text>
        <Pressable onPress={() => router.back()} className="items-center rounded-[10px] bg-[#80b5f8] p-3.5">
          <Text className="text-base font-jakarta-bold text-[#111111]">Quay lại</Text>
        </Pressable>
      </View>
    );
  }

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-5">
        <ActivityIndicator />
        <Text className="font-jakarta">Đang tải hóa đơn...</Text>
      </View>
    );
  }

  if (!order) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-5">
        <Text accessibilityRole="alert" className="text-center text-[#b42318] font-jakarta">{error}</Text>
        <Pressable onPress={() => router.back()} className="items-center rounded-[10px] bg-[#80b5f8] p-3.5">
          <Text className="text-base font-jakarta-bold text-[#111111]">Quay lại</Text>
        </Pressable>
      </View>
    );
  }

  const serviceName = order.serviceDetails.serviceName || order.serviceDetails.category || "Dịch vụ sửa xe";
  const total = order.totalPrice ?? order.estimatedPrice;
  const canShowRating = isPaid; // chỉ cho đánh giá khi đã thanh toán

  return (
    <View className="flex-1 bg-[#f5f5f5]">
      <View className="min-h-14 flex-row items-center justify-center mt-10 bg-[#9dccf5]">
        <BackButton style={{ position: "absolute", left: 10 }} />
        <Text className="text-lg font-jakarta-bold text-[#111111]">Hóa đơn và đánh giá</Text>
      </View>
      {error ? <Text accessibilityRole="alert" className="text-center text-[#b42318] font-jakarta">{error}</Text> : null}
      <KeyboardScrollView contentContainerClassName="gap-3 p-3.5 pb-8" showsVerticalScrollIndicator={false}>
        <View className="gap-2.5 rounded-xl bg-white p-4">
          <Text className="text-lg font-jakarta-bold text-[#111111]">Chi tiết đơn</Text>

          <Text className="text-[15px] text-[#444444] font-jakarta">
            <Text className="font-jakarta-bold">Mã đơn</Text>: {formatOrderId(order._id, order.displayId)}
          </Text>

          <Text className="text-[15px] text-[#444444] font-jakarta">
            <Text className="font-jakarta-bold">Dịch vụ</Text>: {serviceName}
          </Text>

          <Text className="text-[15px] text-[#444444] font-jakarta">
            <Text className="font-jakarta-bold">Xe</Text>: {[order.serviceDetails.vehicleType, order.serviceDetails.vehicleMake]
              .filter(Boolean)
              .join(" ") || "Chưa cung cấp"}
          </Text>

          <Text className="text-[15px] text-[#444444] font-jakarta">
            <Text className="font-jakarta-bold">Biển số</Text>: {order.serviceDetails.plate || "Chưa cung cấp"}
          </Text>

          <Text className="text-[15px] text-[#444444] font-jakarta">
            <Text className="font-jakarta-bold">Kỹ thuật viên</Text>: {order.technicianId?.fullName || "Chưa có thông tin"}
          </Text>
        </View>

        <View className="gap-2.5 rounded-xl bg-white p-4">
          <Text className="text-lg font-jakarta-bold text-[#111111]">Chi tiết giá</Text>
          <View className="flex-row justify-between gap-3">
            <Text className="text-[15px] text-[#444444] font-jakarta">Phí dịch vụ cơ bản</Text>
            <Text className="text-[15px] text-[#444444] font-jakarta">{formatCurrency(order.estimatedPrice)}</Text>
          </View>
          {order.additionalParts?.map((part, index) => (
            <View key={`${part.name}-${index}`} className="flex-row justify-between gap-3">
              <Text className="text-[15px] text-[#444444] font-jakarta">
                {part.name} x {part.quantity}
              </Text>
              <Text className="text-[15px] text-[#444444] font-jakarta">{formatCurrency(part.unitPrice * part.quantity)}</Text>
            </View>
          ))}
          <View className="mt-1.5 flex-row justify-between gap-3 border-t border-[#dddddd] pt-3">
            <Text className="text-[17px] font-jakarta-bold text-[#111111]">Tổng cộng</Text>
            <Text className={`text-lg font-jakarta-bold ${isPaid ? "text-[#027a48]" : "text-[#d92d20]"}`}>
              {formatCurrency(total)}
            </Text>
          </View>

          <Text className="text-[15px] text-[#444444] font-jakarta">
            <Text className="font-jakarta-bold">Phương thức thanh toán</Text>: {paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod}
          </Text>

          <Text className="text-[15px] text-[#444444] font-jakarta">
            <Text className="font-jakarta-bold">Trạng thái đơn</Text>: {order.status === "COMPLETED" ? "Hoàn thành" : order.status}
          </Text>

          {order.completedAt ? (
            <Text className="text-[15px] text-[#444444] font-jakarta">
              <Text className="font-jakarta-bold">Thời gian hoàn thành</Text>: {new Date(order.completedAt).toLocaleString("vi-VN")}
            </Text>
          ) : null}

          {/* Trạng thái và nút thanh toán */}
          {order.status === "COMPLETED" && order.paymentMethod === "vnpay" && order.onlinePayment?.paidAt ? (
            <Text className="text-[15px] font-jakarta-bold text-[#027a48]">
              Đã thanh toán VNPay lúc {new Date(order.onlinePayment.paidAt).toLocaleString("vi-VN")}
            </Text>
          ) : null}
          {awaitingPayment && order.paymentMethod !== "momo" ? (
            <>
              {order.paymentMethod === "cash" ? (
                <Text className="text-[15px] text-[#b54708] font-jakarta">
                  Trả tiền mặt cho kỹ thuật viên, hoặc thanh toán qua VNPay bên dưới.
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={payingVnpay}
                onPress={() => void startVnpayPayment()}
                className="mt-1 items-center rounded-[10px] bg-[#005baa] p-3.5">
                <Text className="text-base font-jakarta-bold text-white">
                  {payingVnpay ? "Đang mở VNPay..." : `Thanh toán qua VNPay ${formatCurrency(total)}`}
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>
        {/* Đánh giá khách dành cho kỹ thuật viên */}
        {order.technicianRating?.score ? (
          <View className="gap-2.5 rounded-xl bg-white p-4">
            <Text className="text-lg font-jakarta-bold text-[#111111]">Đánh giá từ kỹ thuật viên</Text>
            <Text className="text-[15px] text-[#444444] font-jakarta">
              <Text className="font-jakarta-bold">Kỹ thuật viên đánh giá:</Text> {order.technicianRating.score}/5 sao.
            </Text>
            {order.technicianRating.comment ? (
              <Text className="text-[15px] text-[#444444] font-jakarta">
                <Text className="font-jakarta-bold">Nhận xét của kỹ thuật viên:</Text> {order.technicianRating.comment}
              </Text>
            ) : null}
          </View>
        ) : null}
        {/* Khách hàng đánh giá kỹ thuật viên*/}
        {canShowRating ? (
          <View className="gap-2.5 rounded-xl bg-white p-4">
            <Text className="text-lg font-jakarta-bold text-[#111111]">Đánh giá kỹ thuật viên</Text>
            {order.customerRating?.score ? (
              <>
                <Text className="text-[15px] text-[#444444] font-jakarta">
                  <Text className="font-jakarta-bold">Bạn đã đánh giá:</Text> {order.customerRating.score}/5 sao</Text>

                {order.customerRating.comment ? (
                  <Text className="text-[15px] text-[#444444] font-jakarta">
                    <Text className="font-jakarta-bold">Nhận xét:</Text> {order.customerRating.comment}
                  </Text>
                ) : null}
              </>
            ) : order.status !== "COMPLETED" ? (
              <Text className="text-[15px] text-[#444444] font-jakarta">Bạn có thể đánh giá sau khi đơn hoàn thành.</Text>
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
                        onPress={() => setRating(score)}>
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
                  className="min-h-[100px] rounded-[10px] border border-[#d0d5dd] p-3 font-jakarta" />
                <Pressable
                  accessibilityRole="button"
                  disabled={submittingRating}
                  onPress={() => void submitRating()}
                  className="items-center rounded-[10px] bg-[#80b5f8] p-3.5">
                  <Text className="text-base font-jakarta-bold text-[#111111]">
                    {submittingRating ? "Đang gửi..." : "Gửi đánh giá"}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        ) : null}
      </KeyboardScrollView>
    </View>
  );
};

export default Bill;
