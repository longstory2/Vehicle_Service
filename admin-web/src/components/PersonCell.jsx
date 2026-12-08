import { Box, Avatar, Typography } from "@mui/material";

// Bảng màu cho ảnh đại diện; mỗi người luôn ra cùng một màu nhờ tính theo tên
const AVATAR_COLORS = [
  ["#dbeafe", "#1d4ed8"],
  ["#dcfce7", "#15803d"],
  ["#fef3c7", "#b45309"],
  ["#ede9fe", "#6d28d9"],
  ["#fce7f3", "#be185d"],
  ["#cffafe", "#0e7490"],
];

// Cộng mã ký tự của tên để chọn 1 màu trong bảng
const pickColor = (name = "") => AVATAR_COLORS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];

// Chữ cái đầu của tên (tên tiếng Việt lấy chữ cuối: "Nguyễn Văn Long" → "L")
const initial = (name = "") => (name.trim().split(" ").pop()?.[0] || "?").toUpperCase();

// Ô trong bảng: ảnh đại diện + họ tên + dòng phụ (SĐT hoặc email)
export default function PersonCell({ name, secondary }) {
  const [bg, fg] = pickColor(name);
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
      <Avatar sx={{ width: 36, height: 36, bgcolor: bg, color: fg, fontSize: 15, fontWeight: 700 }}>{initial(name)}</Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{name || "—"}</Typography>
        {secondary && <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{secondary}</Typography>}
      </Box>
    </Box>
  );
}