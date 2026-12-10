import { createContext, useContext } from "react";

// Context chứa hàm confirm do ConfirmProvider cung cấp
export const ConfirmContext = createContext(null);

// Hook lấy hàm confirm trong các trang. Cách dùng:
//   const confirm = useConfirm();
//   const ok = await confirm({ title, message, confirmText, cancelText, color });
//   if (!ok) return; // người dùng bấm "Hủy bỏ" hoặc bấm ra ngoài
export default function useConfirm() {
  return useContext(ConfirmContext);
}
