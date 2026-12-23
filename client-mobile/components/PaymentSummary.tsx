// Khối "Thanh toán" dùng chung cho khách hàng và kỹ thuật viên
import { Image, Text, View } from "react-native";
import { icons } from "../constants/icon";

type Part = { name: string; quantity: number; unitPrice: number };
type PaymentSummaryProps = {
    order: {
        paymentMethod: string;
        estimatedPrice: number;
        totalPrice?: number;
        additionalParts?: Part[];
    };
};

const PaymentSummary = ({ order }: PaymentSummaryProps) => (
    <View className="mb-3 rounded-xl">
        <View className="mb-2 flex-row items-center gap-2">
            <Image source={icons.total} resizeMode="contain" className="h-6 w-6" />
            <Text className="text-lg font-jakarta-bold text-[#111111]">Thanh toán</Text>
        </View>
        <View className="min-h-[30px] flex-row items-center justify-between gap-3">
            <Text className="flex-1 text-[15px] font-jakarta-semibold text-[#858585]">Phương thức</Text>
            <Text className="flex-1 text-right text-[15px] font-jakarta-bold text-[#111111]">
                {order.paymentMethod === "cash" || order.paymentMethod === "momo"
                    ? "Tiền mặt"
                    : order.paymentMethod === "vnpay"
                        ? "VNPay"
                        : order.paymentMethod}
            </Text>
        </View>
        <View className="min-h-[30px] flex-row items-center justify-between gap-3">
            <Text className="flex-1 text-[15px] font-jakarta-semibold text-[#858585]">Giá ước tính</Text>
            <Text className="flex-1 text-right text-[15px] font-jakarta-bold text-[#111111]">
                {order.estimatedPrice.toLocaleString("vi-VN")}đ
            </Text>
        </View>
        {order.additionalParts?.length ? (
            <View className="mt-2 border-t border-[#e1e6eb] pt-2">
                <Text className="mb-1 text-base font-jakarta-bold text-[#111111]">Chi phí phát sinh</Text>
                {order.additionalParts.map((part, index) => (
                    <View
                        key={`${part.name}-${index}`}
                        className="flex-row items-center justify-between border-b border-[#e1e6eb] py-2">
                        <View className="flex-1 pr-3">
                            <Text className="text-[15px] font-jakarta-semibold text-[#111111]">{part.name}</Text>
                            <Text className="mt-0.5 text-[13px] text-[#666666] font-jakarta">
                                {part.quantity} x {part.unitPrice.toLocaleString("vi-VN")}đ
                            </Text>
                        </View>
                        <Text className="text-[15px] font-jakarta-bold text-[#24527a]">
                            {(part.quantity * part.unitPrice).toLocaleString("vi-VN")}đ
                        </Text>
                    </View>
                ))}
                <View className="mt-2 flex-row items-center justify-between">
                    <Text className="text-[14px] font-jakarta-semibold text-[#555555]">Tổng phát sinh</Text>
                    <Text className="text-base font-jakarta-bold text-[#16835d]">
                        {order.additionalParts
                            .reduce((total, part) => total + part.quantity * part.unitPrice, 0)
                            .toLocaleString("vi-VN")}đ
                    </Text>
                </View>
            </View>
        ) : null}
        <View className="mt-2 flex-row items-center justify-between border-t border-[#d5dce2] pt-2">
            <Text className="text-[15px] font-jakarta-bold text-[#111111]">Tổng tiền</Text>
            <Text className="text-base font-jakarta-bold text-[#16835d]">
                {(order.totalPrice ?? order.estimatedPrice).toLocaleString("vi-VN")}đ
            </Text>
        </View>
    </View>
);

export default PaymentSummary;
