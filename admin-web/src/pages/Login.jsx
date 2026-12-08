import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Box, Typography, TextField, Button, Alert } from "@mui/material";
import authApi from "../api/authApi";
import { saveAuth, isAdminLoggedIn } from "../utils/authStorage";

export default function Login() {
  const navigate = useNavigate();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Đã đăng nhập rồi thì vào thẳng trang chủ
  if (isAdminLoggedIn()) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault(); // chặn trình duyệt tải lại trang khi submit form
    setError("");
    setLoading(true);
    try {
      const res = await authApi.login(account, password);
      const { token, user } = res.data.data; // server trả { success, data: { token, user } }

      // Admin Web chỉ dành cho quản trị viên
      if (user.role !== "admin") {
        setError("Tài khoản này không có quyền quản trị");
        setLoading(false);
        return;
      }

      saveAuth(token, user);
      navigate("/", { replace: true });
    } catch (err) {
      // Sai mật khẩu → câu báo từ server; server tắt → không có response
      setError(err.response?.data?.message || "Không kết nối được server");
      setLoading(false);
    }
  };

  return (
    // Chia đôi màn hình: bên trái giới thiệu hệ thống, bên phải là form đăng nhập
    <Box sx={{ minHeight: "100vh", display: "grid", gridTemplateColumns: { xs: "1fr", md: "1.1fr 1fr" } }}>
      {/* Bên trái: nền xanh chuyển màu, chỉ hiện trên màn hình rộng (md trở lên) */}
      <Box
        sx={{
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
          justifyContent: "space-between", // logo trên cùng, câu giới thiệu giữa, tên đồ án dưới cùng
          p: 6,
          color: "#fff",
          background: "linear-gradient(145deg, #0f172a 0%, #1e3a8a 55%, #2563eb 100%)",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Box component="img" src="/favicon.svg" alt="" sx={{ width: 40, height: 40 }} />
          <Typography sx={{ fontWeight: 700, fontSize: 18 }}>Sửa Xe Tại Nhà</Typography>
        </Box>
        <Box sx={{ maxWidth: 440 }}>
          <Typography sx={{ fontSize: 34, fontWeight: 700, lineHeight: 1.25, mb: 2 }}>
            Quản lý đơn sửa xe, kỹ thuật viên và doanh thu ở một nơi
          </Typography>
          <Typography sx={{ color: "rgba(255,255,255,0.75)", fontSize: 15 }}>
            Theo dõi đơn theo thời gian thực, duyệt hồ sơ kỹ thuật viên và xem xếp hạng ghép cặp của từng đơn.
          </Typography>
        </Box>
        <Typography sx={{ color: "rgba(255,255,255,0.55)", fontSize: 13 }}>Đồ án tốt nghiệp · Trường Đại học Văn Lang</Typography>
      </Box>

      {/* Bên phải: form đăng nhập, căn giữa theo cả chiều dọc và ngang */}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", p: 3, bgcolor: "background.paper" }}>
        <Box sx={{ width: "100%", maxWidth: 380 }}>
          <Typography variant="h5" sx={{ mb: 0.5 }}>
            Đăng nhập
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mb: 3 }}>
            Dành cho quản trị viên hệ thống
          </Typography>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {/* Dùng thẻ form để bấm Enter cũng đăng nhập được */}
          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              label="Email hoặc số điện thoại"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              fullWidth
              required
              autoFocus
              sx={{ mb: 2 }}
            />
            <TextField
              label="Mật khẩu"
              type="password" // ẩn ký tự khi gõ
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              fullWidth
              required
              sx={{ mb: 3 }}
            />
            <Button type="submit" variant="contained" fullWidth size="large" disabled={loading} sx={{ py: 1.25 }}>
              {loading ? "Đang đăng nhập..." : "Đăng nhập"}
            </Button>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}