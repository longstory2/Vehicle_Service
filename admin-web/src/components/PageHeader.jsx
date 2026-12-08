import { Box, Typography } from "@mui/material";

// Tiêu đề đầu mỗi trang: tên trang, dòng mô tả nhỏ, nút hành động bên phải (nếu có)
// Props: title, subtitle (không bắt buộc), action (ví dụ nút "Thêm ...", không bắt buộc)
export default function PageHeader({ title, subtitle, action }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3, gap: 2 }}>
      <Box>
        <Typography variant="h5">{title}</Typography>
        {subtitle && (
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {action}
    </Box>
  );
}