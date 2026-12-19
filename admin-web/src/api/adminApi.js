import axiosClient from "./axiosClient";

// Các API dành riêng cho admin (server/src/routes/adminRoutes.js)
const adminApi = {
  // Danh sách đơn; params ví dụ { status: "ACTIVE", search: "nhớt", page: 1, limit: 10 }
  getOrders: (params) => axiosClient.get("/admin/orders", { params }),

  // Chi tiết 1 đơn
  getOrder: (id) => axiosClient.get(`/admin/orders/${id}`),

  // Admin hủy đơn
  cancelOrder: (id) => axiosClient.put(`/admin/orders/${id}/cancel`),

  // Số liệu Dashboard; params ví dụ { days: 7 }
  getStats: (params) => axiosClient.get("/admin/stats", { params }),
  // Bảng xếp hạng kỹ thuật viên cho 1 đơn; params ví dụ { all: true } để xem cả người offline
  getCandidates: (id, params) => axiosClient.get(`/admin/orders/${id}/candidates`, { params }),

  // Thanh toán của các đơn hoàn thành; params ví dụ { method: "vnpay", paid: "false", from, to, page, limit }
  getPayments: (params) => axiosClient.get("/admin/payments", { params }),

  // Đánh giá; params ví dụ { type: "customer", hidden: "false", maxScore: 2, page, limit }
  getReviews: (params) => axiosClient.get("/admin/reviews", { params }),

  // Ẩn (true) hoặc hiện lại (false) một đánh giá; type: "customer" | "technician"
  setReviewHidden: (orderId, type, hidden) => axiosClient.patch(`/admin/orders/${orderId}/review`, { type, hidden }),

  // Hiệu suất kỹ thuật viên trong N ngày; params ví dụ { days: 30 }
  getTechnicianPerformance: (params) => axiosClient.get("/admin/technician-performance", { params }),

  // Cấu hình thuật toán ghép cặp: xem, lưu, và xếp hạng thử một đơn bằng cấu hình nháp (không lưu)
  getMatchingConfig: () => axiosClient.get("/admin/matching-config"),
  updateMatchingConfig: (config) => axiosClient.put("/admin/matching-config", config),
  previewMatching: (orderId, config, all) => axiosClient.post("/admin/matching-config/preview", { orderId, config, all }),
};

export default adminApi;