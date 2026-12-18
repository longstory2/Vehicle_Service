import { useEffect, useState } from "react";
import {
  Paper,
  Typography,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  Alert,
  Box,
  LinearProgress,
} from "@mui/material";
import StarIcon from "@mui/icons-material/Star";
import adminApi from "../api/adminApi";
import PersonCell from "./PersonCell";
import { formatPrice } from "../utils/orderFormat";

// Bảng hiệu suất kỹ thuật viên trên trang Tổng quan
// Props: days, khoảng thống kê (7 hoặc 30 ngày), dùng chung với nút chọn của Dashboard
export default function TechnicianPerformance({ days }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi
      .getTechnicianPerformance({ days })
      .then((res) => {
        setRows(res.data.data.items);
        setError("");
      })
      .catch((err) => setError(err.response?.data?.message || "Không tải được hiệu suất kỹ thuật viên"));
  }, [days]);

  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="subtitle1">Hiệu suất kỹ thuật viên ({days} ngày gần nhất)</Typography>
      <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
        Tỉ lệ nhận = số lời mời đã nhận / số lời mời được gửi; điểm đánh giá tính trên toàn bộ lịch sử
      </Typography>

      {error && <Alert severity="error">{error}</Alert>}

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Kỹ thuật viên</TableCell>
              <TableCell align="right">Lời mời</TableCell>
              <TableCell sx={{ width: 150 }}>Tỉ lệ nhận</TableCell>
              <TableCell align="right">Hoàn thành</TableCell>
              <TableCell align="right">Doanh thu</TableCell>
              <TableCell align="right">Đánh giá</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && !error && (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  Chưa có kỹ thuật viên nào
                </TableCell>
              </TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.technicianId} hover>
                <TableCell>
                  <PersonCell name={r.fullName} secondary={r.isAcceptingOrders ? "Đang bật nhận đơn" : "Đang tắt nhận đơn"} />
                </TableCell>
                {/* Từ chối / hết giờ hiện nhỏ bên dưới để biết lý do tỉ lệ thấp */}
                <TableCell align="right">
                  {r.offers}
                  {r.offers > 0 && (
                    <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                      {r.rejected} từ chối · {r.expired} hết giờ
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  {r.acceptRate === null ? (
                    <Typography sx={{ fontSize: 14, color: "text.disabled" }}>Chưa có lời mời</Typography>
                  ) : (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <LinearProgress
                        variant="determinate"
                        value={r.acceptRate * 100}
                        color={r.acceptRate >= 0.7 ? "success" : r.acceptRate >= 0.4 ? "warning" : "error"}
                        sx={{ flex: 1, height: 6, borderRadius: 3 }}
                      />
                      <Typography sx={{ fontSize: 13, width: 38, textAlign: "right" }}>{Math.round(r.acceptRate * 100)}%</Typography>
                    </Box>
                  )}
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>
                  {r.completed}
                </TableCell>
                <TableCell align="right">{formatPrice(r.revenue)}</TableCell>
                <TableCell align="right">
                  {r.ratingAvg === null ? (
                    <Typography sx={{ fontSize: 14, color: "text.disabled" }}>Chưa có</Typography>
                  ) : (
                    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                      <StarIcon sx={{ fontSize: 16, color: "#eab308" }} />
                      {String(r.ratingAvg).replace(".", ",")}
                      <Typography component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
                        ({r.ratingCount})
                      </Typography>
                    </Box>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}
