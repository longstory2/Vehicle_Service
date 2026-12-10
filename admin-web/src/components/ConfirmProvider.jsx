import { useCallback, useRef, useState } from "react";
import { Dialog, DialogContent, DialogActions, Button, Box, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import { ConfirmContext } from "../hooks/useConfirm";

// Hộp xác nhận dùng chung cho cả web quản trị, thay cho window.confirm của trình duyệt
// Bọc quanh <App /> trong main.jsx; các trang gọi qua hook useConfirm (src/hooks/useConfirm.js)
export default function ConfirmProvider({ children }) {
  // options: nội dung hộp đang mở; null = đang đóng
  const [options, setOptions] = useState(null);
  // Lưu hàm resolve của Promise để trả kết quả true/false khi người dùng bấm nút
  const resolveRef = useRef(null);

  // Mở hộp và trả về Promise, trang gọi chỉ cần await
  const confirm = useCallback((opts) => {
    setOptions(opts);
    return new Promise((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  // Đóng hộp và trả kết quả cho trang đã gọi
  const close = (result) => {
    resolveRef.current?.(result);
    resolveRef.current = null;
    setOptions(null);
  };

  // Màu nút xác nhận: "error" cho thao tác nguy hiểm (khóa, xóa, hủy), mặc định "primary"
  const color = options?.color || "primary";
  const Icon = color === "error" || color === "warning" ? WarningAmberRoundedIcon : HelpOutlineRoundedIcon;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      <Dialog open={Boolean(options)} onClose={() => close(false)} maxWidth="xs" fullWidth>
        <DialogContent sx={{ pt: 3, textAlign: "center" }}>
          {/* Biểu tượng trong vòng tròn nền nhạt cùng màu nút */}
          <Box
            sx={(theme) => ({
              width: 56,
              height: 56,
              mx: "auto",
              mb: 2,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: theme.palette[color].main,
              backgroundColor: alpha(theme.palette[color].main, 0.12),
            })}
          >
            <Icon sx={{ fontSize: 30 }} />
          </Box>
          <Typography variant="h6" sx={{ mb: 1 }}>
            {options?.title}
          </Typography>
          <Typography sx={{ color: "text.secondary", fontSize: 14 }}>{options?.message}</Typography>
        </DialogContent>

        {/* Hai nút chia đều chiều ngang; nút xác nhận nằm bên phải */}
        <DialogActions sx={{ px: 3, pb: 3, gap: 1, "& > *": { flex: 1 } }}>
          <Button variant="outlined" color="inherit" onClick={() => close(false)} sx={{ borderColor: "divider" }}>
            {options?.cancelText || "Hủy bỏ"}
          </Button>
          <Button variant="contained" color={color} onClick={() => close(true)}>
            {options?.confirmText || "Đồng ý"}
          </Button>
        </DialogActions>
      </Dialog>
    </ConfirmContext.Provider>
  );
}
