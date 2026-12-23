// Định dạng và nhãn dùng chung cho nhiều màn hình
export const formatCurrency = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;

export const statusLabels: Record<string, string> = {
    PENDING: "Đang tìm kỹ thuật viên",
    ACCEPTED: "Đã xác nhận",
    ARRIVED: "Đã đến nơi",
    INSPECTING: "Đang kiểm tra",
    AWAITING_PARTS_APPROVAL: "Chờ duyệt phụ tùng",
    REPAIRING: "Đang sửa chữa",
    COMPLETED: "Hoàn thành",
    CANCELLED: "Đã hủy",
};

export const paymentMethodLabels: Record<string, string> = {
    cash: "Tiền mặt",
    momo: "MoMo",
    vnpay: "VNPay",
};
