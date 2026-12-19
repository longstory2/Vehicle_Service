import { NavLink } from "react-router-dom";
import { Box, List, ListItemButton, ListItemIcon, ListItemText, Typography } from "@mui/material";
import DashboardIcon from "@mui/icons-material/SpaceDashboardOutlined";
import PeopleIcon from "@mui/icons-material/PeopleAltOutlined";
import EngineeringIcon from "@mui/icons-material/EngineeringOutlined";
import BuildIcon from "@mui/icons-material/HandymanOutlined";
import ReceiptIcon from "@mui/icons-material/ReceiptLongOutlined";
import PaymentsIcon from "@mui/icons-material/PaymentsOutlined";
import ReviewsIcon from "@mui/icons-material/RateReviewOutlined";
import TuneIcon from "@mui/icons-material/TuneOutlined";

// Danh sách menu: muốn thêm/bớt mục chỉ cần sửa mảng này
const menuItems = [
  { text: "Tổng quan", path: "/", icon: <DashboardIcon /> },
  { text: "Đơn hàng", path: "/orders", icon: <ReceiptIcon /> },
  { text: "Thanh toán", path: "/payments", icon: <PaymentsIcon /> },
  { text: "Đánh giá", path: "/reviews", icon: <ReviewsIcon /> },
  { text: "Khách hàng", path: "/customers", icon: <PeopleIcon /> },
  { text: "Kỹ thuật viên", path: "/technicians", icon: <EngineeringIcon /> },
  { text: "Dịch vụ", path: "/services", icon: <BuildIcon /> },
  { text: "Cấu hình ghép cặp", path: "/matching-config", icon: <TuneIcon /> },
];

export default function Sidebar() {
  return (
    <Box
      component="nav"
      sx={{
        width: 248,
        flexShrink: 0,
        bgcolor: "#0f172a",
        color: "#fff",
        // Giữ menu cố định khi cuộn trang dài
        position: "sticky",
        top: 0,
        height: "100vh",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Logo + tên hệ thống */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2.5, py: 2.5 }}>
        <Box component="img" src="/favicon.svg" alt="" sx={{ width: 36, height: 36 }} />
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: 16, lineHeight: 1.2 }}>Sửa Xe Tại Nhà</Typography>
          <Typography sx={{ fontSize: 12, color: "#94a3b8" }}>Trang quản trị</Typography>
        </Box>
      </Box>

      <Typography sx={{ px: 2.5, pt: 1, pb: 1, fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", color: "#64748b" }}>
        QUẢN LÝ
      </Typography>

      <List sx={{ px: 1.5 }}>
        {menuItems.map((item) => (
          <ListItemButton
            key={item.path}
            component={NavLink} // dùng NavLink để chuyển trang không tải lại
            to={item.path}
            end={item.path === "/"} // "/" chỉ được tô sáng khi đúng trang chủ
            sx={{
              borderRadius: 2,
              mb: 0.5,
              py: 1,
              color: "#cbd5e1",
              "&:hover": { bgcolor: "rgba(255,255,255,0.06)", color: "#fff" },
              // NavLink tự gắn class "active" cho mục đang chọn → nền xanh thương hiệu
              "&.active": { bgcolor: "primary.main", color: "#fff", boxShadow: "0 4px 12px rgba(37,99,235,0.35)" },
            }}
          >
            <ListItemIcon sx={{ color: "inherit", minWidth: 38 }}>{item.icon}</ListItemIcon>
            <ListItemText primary={item.text} slotProps={{ primary: { sx: { fontSize: 14.5, fontWeight: 500 } } }} />
          </ListItemButton>
        ))}
      </List>

      {/* Chân menu: tên đồ án */}
      <Typography sx={{ mt: "auto", p: 2.5, fontSize: 12, color: "#64748b" }}>
        Đồ án tốt nghiệp · Văn Lang
      </Typography>
    </Box>
  );
}