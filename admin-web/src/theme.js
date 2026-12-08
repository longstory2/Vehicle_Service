import { createTheme, alpha } from "@mui/material/styles";

// Bảng màu chung của web quản trị: 1 màu thương hiệu + các màu theo ý nghĩa
const brand = "#2563eb"; // xanh dương, cùng tông nút chính trên app khách hàng
const ink = "#0f172a"; // màu chữ chính
const line = "#e5e9f2"; // màu viền, đường kẻ

const theme = createTheme({
  palette: {
    primary: { main: brand, dark: "#1d4ed8", light: "#dbeafe", contrastText: "#fff" },
    success: { main: "#16a34a" },
    warning: { main: "#d97706" },
    error: { main: "#dc2626" },
    info: { main: "#0284c7" },
    secondary: { main: "#7c3aed" },
    background: { default: "#f5f7fb", paper: "#ffffff" },
    text: { primary: ink, secondary: "#64748b" },
    divider: line,
  },
  shape: { borderRadius: 10 },
  typography: {
    // Be Vietnam Pro: font thiết kế cho tiếng Việt, dấu hiển thị rõ
    fontFamily: '"Be Vietnam Pro", "Segoe UI", Roboto, Arial, sans-serif',
    h5: { fontWeight: 700, letterSpacing: "-0.01em" },
    h6: { fontWeight: 600 },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: "none", fontWeight: 600 }, // bỏ chữ IN HOA mặc định của MUI
  },
  components: {
    // Nút: không đổ bóng, bo góc vừa phải
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 8, paddingInline: 16 } },
    },
    // Khung trắng (thẻ, bảng): viền mảnh + bóng rất nhẹ thay cho bóng đậm mặc định
    MuiPaper: {
      styleOverrides: {
        elevation1: { boxShadow: "0 1px 2px rgba(15,23,42,0.04), 0 1px 3px rgba(15,23,42,0.06)", border: `1px solid ${line}` },
      },
    },
    // Tiêu đề cột bảng: chữ nhỏ, đậm, nền xám nhạt
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 600, fontSize: 13, color: "#475569", backgroundColor: "#f8fafc" },
        root: { borderColor: line, fontSize: 14 },
      },
    },
    // Dòng bảng: đổi nền khi rê chuột
    MuiTableRow: {
      styleOverrides: { root: { "&.MuiTableRow-hover:hover": { backgroundColor: alpha(brand, 0.04) } } },
    },
    // Ô nhập liệu và chữ trong bảng: cỡ 14 cho gọn
    MuiInputBase: { styleOverrides: { root: { fontSize: 14 } } },
    MuiInputLabel: { styleOverrides: { root: { fontSize: 14 } } },
    // Chip có màu: đổi từ nền đặc sang nền nhạt + chữ đậm cùng màu (đỡ chói, dễ đọc)
    MuiChip: {
      styleOverrides: {
        root: ({ ownerState, theme }) => {
          const base = { fontWeight: 600, borderRadius: 6 };
          if (ownerState.variant === "outlined" || !ownerState.color || ownerState.color === "default") return base;
          const main = theme.palette[ownerState.color].main;
          return { ...base, backgroundColor: alpha(main, 0.12), color: theme.palette[ownerState.color].dark };
        },
      },
    },
    // Nút biểu tượng có màu (xóa, khóa): xám khi bình thường, hiện màu khi rê chuột → tránh bấm nhầm
    MuiIconButton: {
      styleOverrides: {
        root: ({ ownerState, theme }) => {
          if (!ownerState.color || ownerState.color === "default" || ownerState.color === "inherit") {
            return { color: theme.palette.grey[600], "& svg": { fontSize: 20 } };
          }
          const main = theme.palette[ownerState.color].main;
          return { color: theme.palette.grey[600], "& svg": { fontSize: 20 }, "&:hover": { color: main, backgroundColor: alpha(main, 0.1) } };
        },
      },
    },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 700 } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: "none", fontWeight: 600 } } },
    MuiTab: { styleOverrides: { root: { textTransform: "none", fontWeight: 600, fontSize: 15 } } },
  },
});

export default theme;