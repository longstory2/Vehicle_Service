import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { Box, Typography, Button, Chip, Avatar } from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import Sidebar from "../components/Sidebar";
import { getUser, clearAuth } from "../utils/authStorage";
import { getSocket, disconnectSocket } from "../api/socket";

// Khung chung cho mọi trang quản trị: Sidebar bên trái, bên phải gồm thanh trên + nội dung
export default function AdminLayout() {
  const navigate = useNavigate();
  const user = getUser(); // thông tin admin đã lưu lúc đăng nhập
  // Trạng thái kết nối thời gian thực (hiện chip xanh/xám trên thanh trên)
  const [online, setOnline] = useState(() => getSocket().connected);
  useEffect(() => {
    const socket = getSocket();
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    socket.on("connect", handleOnline);
    socket.on("disconnect", handleOffline);
    socket.on("connect_error", handleOffline);
    return () => {
      socket.off("connect", handleOnline);
      socket.off("disconnect", handleOffline);
      socket.off("connect_error", handleOffline);
    };
  }, []);
  // Đăng xuất: xóa token rồi về trang đăng nhập
  const handleLogout = () => {
    disconnectSocket(); // đóng kết nối thời gian thực
    clearAuth();
    navigate("/login", { replace: true });
  };

  return (
    <Box sx={{ display: "flex" }}>
      <Sidebar />

      <Box sx={{ flex: 1, minWidth: 0, bgcolor: "background.default", minHeight: "100vh" }}>
        {/* Thanh trên: trạng thái kết nối bên trái, người đăng nhập + đăng xuất bên phải */}
        <Box
          component="header"
          sx={{
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: 2,
            px: 4,
            py: 1.5,
            bgcolor: "rgba(255,255,255,0.85)",
            backdropFilter: "blur(8px)", // nền mờ khi nội dung cuộn bên dưới
            borderBottom: "1px solid",
            borderColor: "divider",
            position: "sticky", // thanh trên luôn hiện khi cuộn
            top: 0,
            zIndex: 10,
          }}
        >
          {/* Chấm tròn nhỏ trước chữ: xanh = đang kết nối, xám = mất kết nối; mr: "auto" đẩy chip sang trái */}
          <Chip
            size="small"
            label={online ? "Cập nhật trực tiếp" : "Mất kết nối thời gian thực"}
            icon={<Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: online ? "success.main" : "grey.400", ml: "8px !important" }} />}
            sx={{ bgcolor: online ? "#ecfdf3" : "grey.100", color: online ? "success.dark" : "text.secondary", mr: "auto" }}
          />

          {/* Ảnh đại diện = chữ cái đầu của tên (tên tiếng Việt lấy chữ cuối, ví dụ "Long" → L) */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
            <Avatar sx={{ width: 34, height: 34, bgcolor: "primary.light", color: "primary.dark", fontSize: 15, fontWeight: 700 }}>
              {(user?.fullName?.trim().split(" ").pop()?.[0] || "A").toUpperCase()}
            </Avatar>
            <Box sx={{ lineHeight: 1.2 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{user?.fullName}</Typography>
              <Typography sx={{ fontSize: 12, color: "text.secondary" }}>Quản trị viên</Typography>
            </Box>
          </Box>
          <Button size="small" color="inherit" startIcon={<LogoutIcon />} onClick={handleLogout} sx={{ color: "text.secondary" }}>
            Đăng xuất
          </Button>
        </Box>

        {/* Outlet: nơi hiển thị trang con; maxWidth giữ nội dung không quá rộng trên màn hình lớn */}
        <Box component="main" sx={{ p: 4, maxWidth: 1440, mx: "auto" }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}