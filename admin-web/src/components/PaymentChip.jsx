import { Box, Chip, Typography } from "@mui/material";
import { PAYMENT_LABELS } from "../utils/orderFormat";

// Ô thanh toán trong bảng đơn: phương thức + đã thanh toán hay chưa
// Đơn chưa hoàn thành thì chưa tới bước thanh toán → chỉ hiện phương thức
export default function PaymentChip({ order }) {
  const method = PAYMENT_LABELS[order.paymentMethod] || "—";
  // Tiền mặt: KTV đã xác nhận thu; VNPay: server đã nhận IPN thành công
  const paid = Boolean(order.cashPaymentConfirmedAt || order.onlinePayment?.paidAt);
  return (
    <Box>
      <Typography sx={{ fontSize: 14 }}>{method}</Typography>
      {order.status === "COMPLETED" && (
        <Chip size="small" label={paid ? "Đã thanh toán" : "Chưa thanh toán"} color={paid ? "success" : "warning"} sx={{ mt: 0.5, height: 22 }} />
      )}
    </Box>
  );
}