import { Paper, Box, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";

// Thẻ hiển thị 1 con số trên trang Tổng quan
// Props:
//  - title: tên chỉ số, ví dụ "Tổng đơn"
//  - value: con số / chuỗi đã định dạng
//  - icon: biểu tượng MUI, ví dụ <ReceiptLongIcon />
//  - color: màu chủ đạo của thẻ (mã màu), nền ô biểu tượng là màu này pha nhạt
//  - subtitle: dòng chú thích nhỏ (không bắt buộc)
//  - onClick: bấm vào thẻ để chuyển trang (không bắt buộc)
export default function StatCard({ title, value, icon, color, subtitle, onClick }) {
  return (
    <Paper
      onClick={onClick}
      sx={{
        p: 2.5,
        display: "flex",
        alignItems: "center",
        gap: 2,
        cursor: onClick ? "pointer" : "default",
        transition: "transform .15s, box-shadow .15s",
        // Thẻ bấm được thì nhích lên và đổ bóng khi rê chuột
        "&:hover": onClick ? { transform: "translateY(-2px)", boxShadow: "0 8px 20px rgba(15,23,42,0.08)" } : {},
      }}
    >
      {/* Ô vuông chứa biểu tượng: nền nhạt, biểu tượng đậm cùng màu */}
      <Box
        sx={{
          width: 48,
          height: 48,
          borderRadius: 3,
          bgcolor: alpha(color, 0.12), // alpha: pha màu với độ trong 12%
          color: color,
          "& svg": { fontSize: 26 },
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {icon}
      </Box>

      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: "text.secondary", fontWeight: 500 }}>
          {title}
        </Typography>
        <Typography sx={{ fontSize: 26, fontWeight: 700, lineHeight: 1.25, letterSpacing: "-0.02em" }}>
          {value}
        </Typography>
        {subtitle && (
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            {subtitle}
          </Typography>
        )}
      </Box>
    </Paper>
  );
}