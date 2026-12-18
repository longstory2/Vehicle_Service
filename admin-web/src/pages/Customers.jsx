import { useCallback, useEffect, useState } from "react";
import {
  Box,
  Paper,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  Chip,
  IconButton,
  Tooltip,
  Alert,
  Snackbar,
  CircularProgress,
  Button,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import LockIcon from "@mui/icons-material/Lock";
import LockOpenIcon from "@mui/icons-material/LockOpen";
import userApi from "../api/userApi";
import PageHeader from "../components/PageHeader";
import SearchBox from "../components/SearchBox";
import PersonCell from "../components/PersonCell";
import useConfirm from "../hooks/useConfirm";
import CustomerFormDialog from "../components/CustomerFormDialog";

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState(null); // { message, severity } hoặc null
  const confirm = useConfirm(); // hộp xác nhận dùng chung
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null); // null = thêm mới, object = đang sửa

  // Tải danh sách khách hàng theo ô tìm kiếm
  const loadCustomers = useCallback(async () => {
    try {
      const res = await userApi.getCustomers({ search: search || undefined });
      setCustomers(res.data.data);
      setLoadError("");
    } catch (err) {
      // Hiện câu báo lỗi thật từ server (nếu có) để dễ tìm nguyên nhân
      setLoadError(
        err.response?.data?.message ||
          "Không tải được danh sách khách hàng. Kiểm tra server (cổng 5000) đã chạy chưa."
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  // Mở hộp thoại thêm mới / sửa
  const handleAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const handleEdit = (customer) => {
    setEditing(customer);
    setDialogOpen(true);
  };

  // Lưu từ hộp thoại: lỗi thì để hộp thoại tự hiện câu báo, thành công thì đóng và tải lại
  const handleSave = async (data) => {
    const res = editing ? await userApi.updateCustomer(editing._id, data) : await userApi.createCustomer(data);
    setDialogOpen(false);
    setToast({ message: res.data.message, severity: "success" });
    loadCustomers();
  };

  // Khóa / mở khóa tài khoản khách hàng
  const handleToggleLock = async (customer) => {
    const willLock = !customer.isLocked;
    const ok = await confirm(
      willLock
        ? {
            title: "Khóa tài khoản?",
            message: `"${customer.fullName}" sẽ không đăng nhập và đặt đơn được nữa.`,
            confirmText: "Khóa tài khoản",
            color: "error",
          }
        : {
            title: "Mở khóa tài khoản?",
            message: `"${customer.fullName}" sẽ đăng nhập và đặt đơn lại bình thường.`,
            confirmText: "Mở khóa",
            color: "success",
          }
    );
    if (!ok) return;

    try {
      const res = await userApi.setLock(customer._id, willLock);
      setToast({ message: res.data.message, severity: "success" });
      loadCustomers();
    } catch (err) {
      setToast({ message: err.response?.data?.message || "Không thực hiện được", severity: "error" });
    }
  };

    return (
    <Box>
      <PageHeader
        title="Khách hàng"
        subtitle={`${customers.length} khách hàng đã đăng ký`}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleAdd}>
            Thêm khách hàng
          </Button>
        }
      />

      {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

      {/* Ô tìm kiếm và bảng nằm chung một khung trắng */}
      <Paper>
        <Box sx={{ p: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm theo tên, SĐT, email" />
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Khách hàng</TableCell>
                <TableCell>Số điện thoại</TableCell>
                <TableCell>Ngày đăng ký</TableCell>
                <TableCell>Trạng thái</TableCell>
                <TableCell align="center">Thao tác</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                    <CircularProgress size={28} />
                  </TableCell>
                </TableRow>
              )}

              {!loading && customers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 6, color: "text.secondary" }}>
                    Chưa có khách hàng nào
                  </TableCell>
                </TableRow>
              )}

              {customers.map((c) => (
                <TableRow key={c._id} hover>
                  {/* Ảnh đại diện + họ tên + email */}
                  <TableCell>
                    <PersonCell name={c.fullName} secondary={c.email || "Chưa có email"} />
                  </TableCell>
                  <TableCell>{c.phone || "—"}</TableCell>
                  {/* createdAt do timestamps: true tự tạo; hiện dạng 08/12/2026 */}
                  <TableCell>
                    {new Date(c.createdAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={c.isLocked ? "Đã khóa" : "Hoạt động"}
                      color={c.isLocked ? "error" : "success"}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Tooltip title="Sửa">
                      <IconButton onClick={() => handleEdit(c)}>
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={c.isLocked ? "Mở khóa" : "Khóa tài khoản"}>
                      <IconButton color={c.isLocked ? "success" : "error"} onClick={() => handleToggleLock(c)}>
                        {c.isLocked ? <LockOpenIcon /> : <LockIcon />}
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {dialogOpen && (
        <CustomerFormDialog customer={editing} onClose={() => setDialogOpen(false)} onSubmit={handleSave} />
      )}

      {/* Thông báo góc phải dưới sau khi lưu, khóa / mở khóa */}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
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
