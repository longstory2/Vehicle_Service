import { useCallback, useEffect, useState } from "react";
import {
  Box,
  Typography,
  TextField,
  MenuItem,
  Paper,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  TablePagination,
  Chip,
  Alert,
  CircularProgress,
} from "@mui/material";
import PaymentsIcon from "@mui/icons-material/Payments";
import PendingActionsIcon from "@mui/icons-material/PendingActions";
import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import adminApi from "../api/adminApi";
import PageHeader from "../components/PageHeader";
import PersonCell from "../components/PersonCell";
import StatCard from "../components/StatCard";
import OrderDetailDialog from "../components/OrderDetailDialog";
import useOrderUpdates from "../hooks/useOrderUpdates";
import { PAYMENT_LABELS, formatPrice, formatDateTime, shortOrderId } from "../utils/orderFormat";

// Thời điểm đã thanh toán của một đơn: tiền mặt lấy lúc KTV xác nhận, VNPay lấy lúc server nhận IPN
const paidTime = (order) => order.cashPaymentConfirmedAt || order.onlinePayment?.paidAt || null;

export default function Payments() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null); // tổng hợp theo bộ lọc hiện tại
  const [byMethod, setByMethod] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Bộ lọc: phương thức, đã/chưa thanh toán, khoảng ngày hoàn thành
  const [method, setMethod] = useState("");
  const [paid, setPaid] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Phân trang: MUI đếm trang từ 0, server đếm từ 1
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selectedId, setSelectedId] = useState(null); // đơn đang xem chi tiết

  const loadPayments = useCallback(async () => {
    try {
      const res = await adminApi.getPayments({
        method: method || undefined,
        paid: paid || undefined,
        from: from || undefined,
        to: to || undefined,
        page: page + 1,
        limit: rowsPerPage,
      });
      setItems(res.data.data.items);
      setTotal(res.data.data.total);
      setSummary(res.data.data.summary);
      setByMethod(res.data.data.byMethod);
      setLoadError("");
    } catch (err) {
      setLoadError(err.response?.data?.message || "Không tải được danh sách thanh toán. Kiểm tra server đã chạy chưa.");
    } finally {
      setLoading(false);
    }
  }, [method, paid, from, to, page, rowsPerPage]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  // Thời gian thực: đơn đổi trạng thái (ví dụ vừa thanh toán) → tải lại
  useOrderUpdates(() => loadPayments());

  // Đổi bộ lọc thì quay về trang đầu
  const changeFilter = (setter) => (e) => {
    setter(e.target.value);
    setPage(0);
  };

  // "Tiền mặt: 20 · VNPay: 7"
  const methodText = byMethod.map((m) => `${PAYMENT_LABELS[m.method] || m.method}: ${m.orders}`).join(" · ");

  return (
    <Box>
      <PageHeader title="Thanh toán" subtitle="Thanh toán của các đơn đã hoàn thành · bấm vào một dòng để xem chi tiết đơn" />

      {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

      {/* Ba thẻ số liệu tính theo bộ lọc đang chọn */}
      {summary && (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" }, gap: 2, mb: 2 }}>
          <StatCard
            title="Đã thu"
            value={formatPrice(summary.paidAmount)}
            icon={<PaymentsIcon />}
            color="#22c55e"
            subtitle={`${summary.paidOrders} đơn đã thanh toán`}
          />
          <StatCard
            title="Chưa thu"
            value={formatPrice(summary.amount - summary.paidAmount)}
            icon={<PendingActionsIcon />}
            color={summary.orders - summary.paidOrders > 0 ? "#f59e0b" : "#94a3b8"}
            subtitle={`${summary.orders - summary.paidOrders} đơn chưa thanh toán`}
          />
          <StatCard
            title="Theo phương thức"
            value={`${summary.orders} đơn`}
            icon={<AccountBalanceIcon />}
            color="#2563eb"
            subtitle={methodText || "Chưa có đơn"}
          />
        </Box>
      )}

      <Paper>
        {/* Thanh lọc */}
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, p: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <TextField select size="small" label="Phương thức" value={method} onChange={changeFilter(setMethod)} sx={{ width: 170 }}>
            <MenuItem value="">Tất cả</MenuItem>
            <MenuItem value="cash">Tiền mặt</MenuItem>
            <MenuItem value="vnpay">VNPay</MenuItem>
          </TextField>
          <TextField select size="small" label="Trạng thái" value={paid} onChange={changeFilter(setPaid)} sx={{ width: 190 }}>
            <MenuItem value="">Tất cả</MenuItem>
            <MenuItem value="true">Đã thanh toán</MenuItem>
            <MenuItem value="false">Chưa thanh toán</MenuItem>
          </TextField>
          {/* Lọc theo ngày hoàn thành đơn */}
          <TextField
            type="date"
            size="small"
            label="Hoàn thành từ ngày"
            value={from}
            onChange={changeFilter(setFrom)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            type="date"
            size="small"
            label="Đến ngày"
            value={to}
            onChange={changeFilter(setTo)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Mã đơn</TableCell>
                <TableCell>Khách hàng</TableCell>
                <TableCell>Kỹ thuật viên</TableCell>
                <TableCell>Thanh toán</TableCell>
                <TableCell>Thanh toán lúc</TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>Mã GD VNPay</TableCell>
                <TableCell align="right">Số tiền</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                    <CircularProgress size={28} />
                  </TableCell>
                </TableRow>
              )}

              {!loading && items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 6, color: "text.secondary" }}>
                    Không có giao dịch nào khớp bộ lọc
                  </TableCell>
                </TableRow>
              )}

              {items.map((o) => {
                const paidAt = paidTime(o);
                return (
                  <TableRow key={o._id} hover sx={{ cursor: "pointer" }} onClick={() => setSelectedId(o._id)}>
                    {/* Mã đơn + thời điểm hoàn thành */}
                    <TableCell>
                      <Typography sx={{ fontFamily: "monospace", fontWeight: 700, color: "primary.main", fontSize: 14 }}>
                        {shortOrderId(o._id)}
                      </Typography>
                      <Typography sx={{ fontSize: 13, color: "text.secondary", whiteSpace: "nowrap" }}>{formatDateTime(o.completedAt)}</Typography>
                    </TableCell>
                    <TableCell>
                      <PersonCell name={o.customerId?.fullName} secondary={o.customerId?.phone} />
                    </TableCell>
                    <TableCell>{o.technicianId?.fullName || "—"}</TableCell>
                    {/* Phương thức + trạng thái gộp một ô cho gọn */}
                    <TableCell>
                      <Typography sx={{ fontSize: 14 }}>{PAYMENT_LABELS[o.paymentMethod] || o.paymentMethod}</Typography>
                      <Chip
                        size="small"
                        label={paidAt ? "Đã thanh toán" : "Chưa thanh toán"}
                        color={paidAt ? "success" : "warning"}
                        sx={{ mt: 0.5, height: 22 }}
                      />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTime(paidAt)}</TableCell>
                    {/* Mã giao dịch phía VNPay; đơn tiền mặt không có */}
                    <TableCell sx={{ fontFamily: "monospace", fontSize: 13 }}>{o.onlinePayment?.transactionNo || "—"}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                      {formatPrice(o.totalPrice)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>

        <TablePagination
          component="div"
          count={total}
          page={page}
          onPageChange={(e, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(Number(e.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={[10, 20, 50]}
          labelRowsPerPage="Số dòng mỗi trang:"
          labelDisplayedRows={({ from: a, to: b, count }) => `${a}–${b} trên ${count}`}
        />
      </Paper>

      {selectedId && <OrderDetailDialog orderId={selectedId} onClose={() => setSelectedId(null)} onCancelled={loadPayments} />}
    </Box>
  );
}
