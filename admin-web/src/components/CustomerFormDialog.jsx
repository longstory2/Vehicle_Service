import { useState } from "react";
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Stack, Alert } from "@mui/material";

// Hộp thoại thêm / sửa khách hàng
// Props:
//  - customer: null (thêm mới) hoặc object khách hàng từ GET /api/users/customers (sửa)
//  - onClose: đóng hộp thoại
//  - onSubmit: hàm lưu do trang cha truyền vào, trả về Promise
export default function CustomerFormDialog({ customer, onClose, onSubmit }) {
  const isEdit = Boolean(customer);

  const [form, setForm] = useState({
    fullName: customer?.fullName || "",
    phone: customer?.phone || "",
    email: customer?.email || "",
    password: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Dùng chung cho các ô nhập (dựa vào thuộc tính name)
  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    setSaving(true);
    setError("");
    try {
      const data = { fullName: form.fullName, phone: form.phone, email: form.email };
      if (!isEdit) data.password = form.password; // mật khẩu chỉ gửi khi thêm mới
      await onSubmit(data);
      // Lưu thành công: trang cha tự đóng hộp thoại
    } catch (err) {
      // Câu báo lỗi tiếng Việt từ server (SĐT không hợp lệ, đã được sử dụng...)
      setError(err.response?.data?.message || "Không lưu được khách hàng");
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{isEdit ? "Sửa khách hàng" : "Thêm khách hàng"}</DialogTitle>

      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}

          <TextField label="Họ tên" name="fullName" value={form.fullName} onChange={handleChange} required />

          <Stack direction="row" spacing={2}>
            <TextField label="Số điện thoại" name="phone" value={form.phone} onChange={handleChange} fullWidth />
            <TextField label="Email" name="email" value={form.email} onChange={handleChange} fullWidth />
          </Stack>

          {/* Mật khẩu: chỉ khi thêm mới; khách có thể đổi lại trong app */}
          {!isEdit && (
            <TextField
              label="Mật khẩu (ít nhất 6 ký tự)"
              name="password"
              value={form.password}
              onChange={handleChange}
              required
              helperText="Báo mật khẩu này cho khách; khách có thể đổi trong mục Tài khoản của app"
            />
          )}

          <Alert severity="info" variant="outlined">
            Cần có số điện thoại hoặc email để khách đăng nhập.
          </Alert>
        </Stack>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={saving}>
          {saving ? "Đang lưu..." : "Lưu"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
