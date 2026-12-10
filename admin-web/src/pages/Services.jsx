import { useCallback, useEffect, useState } from "react";
import {
  Box,
  Typography,
  Button,
  TextField,
  MenuItem,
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
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import TwoWheelerIcon from "@mui/icons-material/TwoWheeler";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import serviceApi from "../api/serviceApi";
import ServiceFormDialog from "../components/ServiceFormDialog";
import PageHeader from "../components/PageHeader";
import SearchBox from "../components/SearchBox";
import useConfirm from "../hooks/useConfirm";

// Đổi mã loại xe sang tiếng Việt để hiển thị
const VEHICLE_LABELS = { motorbike: "Xe máy", car: "Ô tô" };

// Định dạng tiền: 120000 → "120.000 đ"
const formatPrice = (value) => `${value.toLocaleString("vi-VN")} đ`;

export default function Services() {
  const [services, setServices] = useState([]); // dữ liệu bảng
  const [loading, setLoading] = useState(true); // đang tải lần đầu
  const [loadError, setLoadError] = useState(""); // lỗi khi tải danh sách

  // Bộ lọc
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState(""); // "" = tất cả loại xe

  // Hộp thoại: dialogOpen bật/tắt, editing = dịch vụ đang sửa (null = thêm mới)
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  // Thông báo nhỏ góc màn hình: { message, severity } hoặc null
  const [toast, setToast] = useState(null);
  const confirm = useConfirm(); // hộp xác nhận dùng chung

  // Gọi API lấy danh sách theo bộ lọc hiện tại
  // useCallback: chỉ tạo lại hàm khi search/filterType đổi → useEffect bên dưới tự gọi lại
  const loadServices = useCallback(async () => {
    try {
      const res = await serviceApi.getAll({
        all: true, // admin xem cả dịch vụ đã ẩn
        search: search || undefined, // rỗng thì không gửi
        vehicleType: filterType || undefined,
      });
      setServices(res.data.data); // server trả { success, data }
      setLoadError("");
    } catch {
      setLoadError("Không tải được danh sách. Kiểm tra server (cổng 5000) đã chạy chưa.");
    } finally {
      setLoading(false);
    }
  }, [search, filterType]);

  // Chạy khi mở trang và mỗi khi bộ lọc thay đổi
  useEffect(() => {
    loadServices();
  }, [loadServices]);

  // Mở hộp thoại thêm mới
  const handleAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  // Mở hộp thoại sửa, truyền dịch vụ của dòng được bấm
  const handleEdit = (service) => {
    setEditing(service);
    setDialogOpen(true);
  };

  // Lưu từ hộp thoại. Nếu lỗi thì KHÔNG bắt ở đây
  // để lỗi chạy ngược về hộp thoại hiển thị
  const handleSave = async (data) => {
    if (editing) {
      await serviceApi.update(editing._id, data);
    } else {
      await serviceApi.create(data);
    }
    setDialogOpen(false);
    setToast({ message: editing ? "Đã cập nhật dịch vụ" : "Đã thêm dịch vụ", severity: "success" });
    loadServices(); // tải lại bảng
  };

  // Xóa: hỏi xác nhận trước
  const handleDelete = async (service) => {
    const ok = await confirm({
      title: "Xóa dịch vụ?",
      message: `Dịch vụ "${service.name}" sẽ bị xóa khỏi danh sách trên ứng dụng khách hàng.`,
      confirmText: "Xóa dịch vụ",
      color: "error",
    });
    if (!ok) return;
    try {
      await serviceApi.remove(service._id);
      setToast({ message: "Đã xóa dịch vụ", severity: "success" });
      loadServices();
    } catch (err) {
      setToast({ message: err.response?.data?.message || "Không xóa được dịch vụ", severity: "error" });
    }
  };

    return (
    <Box>
      {/* Tiêu đề + nút thêm */}
      <PageHeader
        title="Dịch vụ"
        subtitle={`${services.length} dịch vụ · giá niêm yết hiển thị trên ứng dụng khách hàng`}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleAdd}>
            Thêm dịch vụ
          </Button>
        }
      />

      {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

      {/* Thanh lọc và bảng nằm chung một khung trắng */}
      <Paper>
        <Box sx={{ display: "flex", gap: 2, p: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm theo tên dịch vụ" width={280} />
          <TextField
            select
            size="small"
            label="Loại xe"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            sx={{ width: 180 }}
          >
            <MenuItem value="">Tất cả</MenuItem>
            <MenuItem value="motorbike">Xe máy</MenuItem>
            <MenuItem value="car">Ô tô</MenuItem>
          </TextField>
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Tên dịch vụ</TableCell>
                <TableCell>Loại xe</TableCell>
                <TableCell align="right">Giá</TableCell>
                <TableCell align="right">Thời gian</TableCell>
                <TableCell>Trạng thái</TableCell>
                <TableCell align="center">Thao tác</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {/* Đang tải */}
              {loading && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 6 }}>
                    <CircularProgress size={28} />
                  </TableCell>
                </TableRow>
              )}

              {/* Tải xong nhưng không có dữ liệu */}
              {!loading && services.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 6, color: "text.secondary" }}>
                    Chưa có dịch vụ nào
                  </TableCell>
                </TableRow>
              )}

              {/* Mỗi dịch vụ một dòng; key giúp React phân biệt các dòng */}
              {services.map((s) => (
                <TableRow key={s._id} hover>
                  {/* Tên dịch vụ đậm, mô tả nhỏ màu xám bên dưới; dịch vụ mặc định có nhãn riêng */}
                  <TableCell>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{s.name}</Typography>
                      {s.isDefaultInspection && <Chip size="small" label="Mặc định" color="info" sx={{ height: 20 }} />}
                    </Box>
                    {s.description && (
                      <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{s.description}</Typography>
                    )}
                  </TableCell>
                  {/* Loại xe kèm biểu tượng xe máy / ô tô */}
                  <TableCell>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, color: "text.secondary" }}>
                      {s.vehicleType === "car" ? <DirectionsCarIcon sx={{ fontSize: 18 }} /> : <TwoWheelerIcon sx={{ fontSize: 18 }} />}
                      <Typography sx={{ fontSize: 14, color: "text.primary" }}>{VEHICLE_LABELS[s.vehicleType]}</Typography>
                    </Box>
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    {formatPrice(s.price)}
                  </TableCell>
                  <TableCell align="right">{s.estimatedMinutes} phút</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={s.isActive ? "Đang hiển thị" : "Đã ẩn"}
                      color={s.isActive ? "success" : "default"}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Tooltip title="Sửa">
                      <IconButton onClick={() => handleEdit(s)}>
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                    {/* Dịch vụ kiểm tra mặc định không được xóa → khóa nút */}
                    <Tooltip title={s.isDefaultInspection ? "Dịch vụ mặc định, không thể xóa" : "Xóa"}>
                      <span>
                        <IconButton
                          color="error"
                          onClick={() => handleDelete(s)}
                          disabled={s.isDefaultInspection}
                        >
                          <DeleteIcon />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      {dialogOpen && (
        <ServiceFormDialog service={editing} onClose={() => setDialogOpen(false)} onSubmit={handleSave} />
      )}

      {/* Thông báo góc dưới, tự tắt sau 3 giây */}
      <Snackbar
        open={!!toast}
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