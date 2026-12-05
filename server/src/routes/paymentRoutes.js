import { Router } from "express";
import { createVnpayPayment, vnpayIpn, vnpayReturn } from "../controllers/paymentController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = Router();

router.post("/vnpay/create", protect, authorize("customer"), createVnpayPayment); // khách tạo link thanh toán
router.get("/vnpay/ipn", vnpayIpn); // VNPay gọi tới (không có token, xác thực bằng chữ ký)
router.get("/vnpay/return", vnpayReturn); // trình duyệt khách quay về (không có token)

export default router;