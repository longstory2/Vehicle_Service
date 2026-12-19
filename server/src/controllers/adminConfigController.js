import mongoose from "mongoose";
import Order from "../models/order.js";
import { rankTechnicians } from "../services/matching.js";
import {
  DEFAULT_MATCHING_CONFIG,
  getMatchingSetting,
  saveMatchingConfig,
  toRuntimeConfig,
  validateMatchingConfig,
} from "../services/matchingConfig.js";

// GET /api/admin/matching-config - Cấu hình ghép cặp đang dùng, kèm giá trị mặc định
export const getMatchingConfigHandler = async (_req, res) => {
  const setting = await getMatchingSetting();
  res.json({
    success: true,
    data: { ...setting, defaults: DEFAULT_MATCHING_CONFIG },
  });
};

// PUT /api/admin/matching-config - Lưu cấu hình mới
// Body: { weights: { distance, rating, skill, load }, initialRadiusKm, radiusStepKm, maxRadiusKm, maxOrdersPerShift, topK, offerTimeoutSeconds }
export const updateMatchingConfig = async (req, res) => {
  const { data, error } = validateMatchingConfig(req.body);
  if (error) return res.status(400).json({ success: false, message: error });

  const setting = await saveMatchingConfig(data, req.user._id);
  console.log(`[Cấu hình ghép cặp] ${req.user.email} đã cập nhật: ${JSON.stringify(data)}`);
  res.json({
    success: true,
    message: "Đã lưu cấu hình ghép cặp, áp dụng cho các lượt xếp hạng tiếp theo",
    data: { ...setting, defaults: DEFAULT_MATCHING_CONFIG },
  });
};

// POST /api/admin/matching-config/preview - Xếp hạng thử một đơn bằng cấu hình nháp (KHÔNG lưu)
// Body: { orderId, config: {...}, all: true/false }  (all = true: tính cả người đang offline)
export const previewMatching = async (req, res) => {
  const { orderId, config, all } = req.body || {};
  if (!mongoose.isValidObjectId(orderId)) {
    return res.status(400).json({ success: false, message: "Vui lòng chọn một đơn để xem thử" });
  }
  const { data, error } = validateMatchingConfig(config);
  if (error) return res.status(400).json({ success: false, message: error });

  const order = await Order.findById(orderId);
  if (!order) return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });

  const runtime = toRuntimeConfig(data);
  // Xem thử nên không loại người đã được mời hay đang giữ lượt mời khác
  const result = await rankTechnicians(order, { onlyOnline: all !== true, config: runtime });
  res.json({
    success: true,
    data: {
      ...result,
      topK: runtime.topK, // khách sẽ chỉ thấy K người đầu
      weights: runtime.weights,
      maxRadiusKm: runtime.maxRadiusKm,
    },
  });
};
