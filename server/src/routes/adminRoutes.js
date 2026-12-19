import { Router } from "express";
import {
  getOrders,
  getOrderById,
  getOrderCandidates,
  cancelOrder,
  getStats,
} from "../controllers/adminOrderController.js";
import {
  getPayments,
  getReviews,
  setReviewHidden,
  getTechnicianPerformance,
} from "../controllers/adminReportController.js";
import {
  getMatchingConfigHandler,
  updateMatchingConfig,
  previewMatching,
} from "../controllers/adminConfigController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = Router();

// Toàn bộ /api/admin/... chỉ dành cho admin
router.use(protect, authorize("admin"));

router.get("/stats", getStats); //                          GET /api/admin/stats?days=7
router.get("/orders", getOrders); //                        GET /api/admin/orders?status=&search=&page=&limit=
router.get("/orders/:id/candidates", getOrderCandidates); // GET /api/admin/orders/:id/candidates?all=true
router.get("/orders/:id", getOrderById); //                 GET /api/admin/orders/:id
router.put("/orders/:id/cancel", cancelOrder); //           PUT /api/admin/orders/:id/cancel
router.patch("/orders/:id/review", setReviewHidden); //     PATCH /api/admin/orders/:id/review
router.get("/payments", getPayments); //                    GET /api/admin/payments?method=&paid=&from=&to=
router.get("/reviews", getReviews); //                      GET /api/admin/reviews?type=&hidden=&maxScore=
router.get("/technician-performance", getTechnicianPerformance); // GET /api/admin/technician-performance?days=30
router.get("/matching-config", getMatchingConfigHandler); //          GET /api/admin/matching-config
router.put("/matching-config", updateMatchingConfig); //              PUT /api/admin/matching-config
router.post("/matching-config/preview", previewMatching); //        POST /api/admin/matching-config/preview

export default router;
