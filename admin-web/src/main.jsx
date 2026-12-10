import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CssBaseline, ThemeProvider } from "@mui/material";
import App from "./App.jsx";
import theme from "./theme.js";
import ConfirmProvider from "./components/ConfirmProvider.jsx";
// Font Be Vietnam Pro (cài bằng npm, không phụ thuộc mạng): 4 độ đậm dùng trong theme
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";

// Gắn ứng dụng React vào thẻ <div id="root"> trong index.html
createRoot(document.getElementById("root")).render(
  <StrictMode>
    {/* ThemeProvider: áp màu, font, bo góc chung (src/theme.js) cho mọi trang */}
    <ThemeProvider theme={theme}>
      {/* CssBaseline: xóa lề mặc định của trình duyệt, đặt nền và font thống nhất */}
      <CssBaseline />
      {/* ConfirmProvider: hộp xác nhận dùng chung (khóa, xóa, hủy...) thay cho window.confirm */}
      <ConfirmProvider>
        <App />
      </ConfirmProvider>
    </ThemeProvider>
  </StrictMode>
);