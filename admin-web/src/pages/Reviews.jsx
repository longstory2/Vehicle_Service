import { useCallback, useEffect, useState } from "react";
import {
  Box,
  Typography,
  TextField,
  MenuItem,
  Paper,
  Tabs,
  Tab,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  TablePagination,
  Chip,
  Rating,
  IconButton,
  Tooltip,
  Alert,
  Snackbar,
  CircularProgress,
} from "@mui/material";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import VisibilityIcon from "@mui/icons-material/Visibility";
import adminApi from "../api/adminApi";
import PageHeader from "../components/PageHeader";
import PersonCell from "../components/PersonCell";
import useConfirm from "../hooks/useConfirm";
import { formatDateTime, shortOrderId } from "../utils/orderFormat";

// Hai loại đánh giá: khớp REVIEW_FIELDS ở server/src/controllers/adminReportController.js
const TYPES = [
  { value: "customer", label: "Khách chấm kỹ thuật viên" },
  { value: "technician", label: "Kỹ thuật viên nhận xét khách" },
];

export default function Reviews() {
  const [type, setType] = useState("customer");
  const [hidden, setHidden] = useState(""); // "" tất cả, "false" đang hiện, "true" đã ẩn
  const [maxScore, setMaxScore] = useState(""); // "" tất cả, 2 = từ 2 sao trở xuống...
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [toast, setToast] = useState(null);
  const confirm = useConfirm();

  const loadReviews = useCallback(async () => {
    try {
      const res = await adminApi.getReviews({
        type,
        hidden: hidden || undefined,
        maxScore: maxScore || undefined,
        page: page + 1,
        limit: rowsPerPage,
      });
      setItems(res.data.data.items);
      setTotal(res.data.data.total);
      setLoadError("");
    } catch (err) {
      setLoadError(err.response?.data?.message || "Không tải được đánh giá. Kiểm tra server đã chạy chưa.");
    } finally {
      setLoading(false);
    }
  }, [type, hidden, maxScore, page, rowsPerPage]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  // Ẩn / hiện lại một đánh giá
  const handleToggle = async (row) => {
    const willHide = !row.hidden;
    const ok = await confirm(
      willHide
        ? {
            title: "Ẩn đánh giá này?",
            message:
              type === "customer"
                ? "Đánh giá sẽ không được tính vào điểm trung bình của kỹ thuật viên và không dùng khi ghép cặp."
                : "Nhận xét sẽ được đánh dấu đã ẩn.",
            confirmText: "Ẩn đánh giá",
            color: "error",
          }
        : { title: "Hiện lại đánh giá?", message: "Đánh giá sẽ được tính lại như bình thường.", confirmText: "Hiện lại", color: "success" }
    );
    if (!ok) return;
    try {
      const res = await adminApi.setReviewHidden(row.orderId, type, willHide);
      setToast({ message: res.data.message, severity: "success" });
      loadReviews();
    } catch (err) {
      setToast({ message: err.response?.data?.message || "Không thực hiện được", severity: "error" });
    }
  };

  // Đổi bộ lọc hoặc thẻ thì quay về trang đầu
  const changeFilter = (setter) => (value) => {
    setter(value);
    setPage(0);
  };

  return (
    <Box>
      <PageHeader title="Đánh giá" subtitle="Xem đánh giá sau mỗi đơn, ẩn đánh giá vi phạm" />

      {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

      <Paper>
        <Tabs value={type} onChange={(e, v) => changeFilter(setType)(v)} sx={{ px: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          {TYPES.map((t) => (
            <Tab key={t.value} value={t.value} label={t.label} />
          ))}
        </Tabs>

        <Box sx={{ display: "flex", gap: 2, p: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <TextField select size="small" label="Trạng thái" value={hidden} onChange={(e) => changeFilter(setHidden)(e.target.value)} sx={{ width: 170 }}>
            <MenuItem value="">Tất cả</MenuItem>
            <MenuItem value="false">Đang hiện</MenuItem>
            <MenuItem value="true">Đã ẩn</MenuItem>
          </TextField>
          <TextField select size="small" label="Số sao" value={maxScore} onChange={(e) => changeFilter(setMaxScore)(e.target.value)} sx={{ width: 170 }}>
            <MenuItem value="">Tất cả</MenuItem>
            <MenuItem value="2">Từ 2 sao trở xuống</MenuItem>
            <MenuItem value="3">Từ 3 sao trở xuống</MenuItem>
          </TextField>
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Đơn</TableCell>
                <TableCell>{type === "customer" ? "Khách hàng (người chấm)" : "Kỹ thuật viên (người chấm)"}</TableCell>
                <TableCell>{type === "customer" ? "Kỹ thuật viên" : "Khách hàng"}</TableCell>
                <TableCell>Số sao</TableCell>
                <TableCell>Nhận xét</TableCell>
                <TableCell>Trạng thái</TableCell>
                <TableCell align="center">Thao tác</TableCell>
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
                    Chưa có đánh giá nào khớp bộ lọc
                  </TableCell>
                </TableRow>
              )}

              {items.map((r) => {
                // Người chấm và người được chấm đổi chỗ theo loại đánh giá
                const rater = type === "customer" ? r.customer : r.technician;
                const rated = type === "customer" ? r.technician : r.customer;
                return (
                  <TableRow key={r.orderId} hover sx={{ opacity: r.hidden ? 0.6 : 1 }}>
                    <TableCell>
                      <Typography sx={{ fontFamily: "monospace", fontWeight: 700, color: "primary.main", fontSize: 14 }}>
                        {shortOrderId(r.orderId)}
                      </Typography>
                      <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{r.serviceName}</Typography>
                      <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{formatDateTime(r.completedAt)}</Typography>
                    </TableCell>
                    <TableCell>
                      <PersonCell name={rater?.fullName} secondary={rater?.phone} />
                    </TableCell>
                    <TableCell>{rated?.fullName || "—"}</TableCell>
                    <TableCell>
                      <Rating value={r.score} readOnly size="small" />
                    </TableCell>
                    <TableCell sx={{ maxWidth: 320 }}>
                      {r.comment || <Typography sx={{ fontSize: 14, color: "text.disabled" }}>Không có nhận xét</Typography>}
                    </TableCell>
                    <TableCell>
                      <Chip size="small" label={r.hidden ? "Đã ẩn" : "Đang hiện"} color={r.hidden ? "default" : "success"} />
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title={r.hidden ? "Hiện lại" : "Ẩn đánh giá"}>
                        <IconButton color={r.hidden ? "success" : "error"} onClick={() => handleToggle(r)}>
                          {r.hidden ? <VisibilityIcon /> : <VisibilityOffIcon />}
                        </IconButton>
                      </Tooltip>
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
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} trên ${count}`}
        />
      </Paper>

      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>
            {toast.message}
          </Alert>
        ) : (
          <span />
        )}
      </Snackbar>
    </Box>
  );
}
