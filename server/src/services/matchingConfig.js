import Setting from "../models/Setting.js";

// ===== Tham số mặc định của thuật toán ghép cặp (theo mục thiết kế ghép cặp trong đề cương) =====
// Quản trị viên có thể đổi các giá trị này ở trang "Cấu hình ghép cặp"; khi chưa ai đổi thì dùng mặc định
export const DEFAULT_MATCHING_CONFIG = Object.freeze({
  // Trọng số SAW: khoảng cách, đánh giá, kỹ năng, khối lượng công việc (tổng = 1)
  weights: Object.freeze({ distance: 0.4, rating: 0.3, skill: 0.2, load: 0.1 }),
  initialRadiusKm: 5, // bán kính tìm ban đầu
  radiusStepKm: 2.5, // mỗi vòng không có ai thì mở rộng thêm
  maxRadiusKm: 10, // bán kính tối đa
  maxOrdersPerShift: 8, // số đơn tối đa một kỹ thuật viên nhận trong ngày
  topK: 5, // số kỹ thuật viên đề xuất cho khách chọn
  offerTimeoutSeconds: 60, // thời gian kỹ thuật viên được mời có để nhận hoặc từ chối
});

// Không cho chỉnh: cửa sổ "đang trực"
export const FIXED_MATCHING_CONFIG = Object.freeze({
  onlineWindowMs: 2 * 60 * 1000, // coi là "đang trực" nếu gửi vị trí trong 2 phút gần nhất
});

const SETTING_KEY = "matching";

// Giới hạn hợp lệ của từng tham số số (min, max) để quản trị viên không nhập giá trị làm hỏng ghép cặp
const LIMITS = {
  initialRadiusKm: [1, 30],
  radiusStepKm: [0.5, 10],
  maxRadiusKm: [1, 50],
  maxOrdersPerShift: [1, 30],
  topK: [1, 10],
  offerTimeoutSeconds: [30, 300],
};
const WEIGHT_KEYS = ["distance", "rating", "skill", "load"];

// Bộ nhớ đệm: tránh đọc database mỗi lần chấm điểm; xóa khi quản trị viên lưu cấu hình mới
let cached = null;
export const clearMatchingConfigCache = () => {
  cached = null;
};

// Ghép cấu hình đã lưu với mặc định (bản ghi cũ thiếu trường nào thì lấy trường đó từ mặc định)
const withDefaults = (value = {}) => ({
  ...DEFAULT_MATCHING_CONFIG,
  ...value,
  weights: { ...DEFAULT_MATCHING_CONFIG.weights, ...(value.weights || {}) },
  ...FIXED_MATCHING_CONFIG,
});

// Cấu hình đang dùng (kèm thông tin người sửa và thời điểm sửa)
export const getMatchingSetting = async () => {
  const setting = await Setting.findOne({ key: SETTING_KEY }).populate("updatedBy", "fullName email").lean();
  return {
    config: withDefaults(setting?.value),
    updatedAt: setting?.updatedAt ?? null,
    updatedBy: setting?.updatedBy ?? null,
  };
};

// Cấu hình đang dùng, có bộ nhớ đệm (matching.js gọi hàm này mỗi lần xếp hạng)
export const getMatchingConfig = async () => {
  if (!cached) cached = (await getMatchingSetting()).config;
  return cached;
};

// Kiểm tra dữ liệu quản trị viên gửi lên; trả về { data } hoặc { error }
export const validateMatchingConfig = (input) => {
  if (!input || typeof input !== "object") return { error: "Dữ liệu cấu hình không hợp lệ" };

  // ----- Trọng số: mỗi trọng số từ 0 đến 1, tổng bằng 1 -----
  const weights = {};
  for (const key of WEIGHT_KEYS) {
    const value = Number(input.weights?.[key]);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      return { error: "Mỗi trọng số phải là số từ 0 đến 1" };
    }
    weights[key] = Math.round(value * 1000) / 1000; // giữ 3 chữ số thập phân
  }
  const sum = WEIGHT_KEYS.reduce((total, key) => total + weights[key], 0);
  if (Math.abs(sum - 1) > 0.001) {
    return { error: `Tổng bốn trọng số phải bằng 1 (hiện là ${sum.toFixed(3)})` };
  }

  // ----- Các tham số số khác: nằm trong giới hạn -----
  const data = { weights };
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < min || value > max) {
      return { error: `Giá trị "${key}" phải từ ${min} đến ${max}` };
    }
    data[key] = value;
  }
  // Số đơn tối đa, số người đề xuất và thời gian chờ (giây) phải là số nguyên
  if (!Number.isInteger(data.maxOrdersPerShift) || !Number.isInteger(data.topK) || !Number.isInteger(data.offerTimeoutSeconds)) {
    return { error: "Số đơn tối đa, số kỹ thuật viên đề xuất và thời gian chờ phải là số nguyên" };
  }
  if (data.initialRadiusKm > data.maxRadiusKm) {
    return { error: "Bán kính ban đầu không được lớn hơn bán kính tối đa" };
  }

  return { data };
};

// Lưu cấu hình mới (đã kiểm tra hợp lệ), trả về cấu hình sau khi lưu
export const saveMatchingConfig = async (data, adminId) => {
  await Setting.findOneAndUpdate(
    { key: SETTING_KEY },
    { $set: { value: data, updatedBy: adminId } },
    { upsert: true } // chưa có bản ghi thì tạo mới
  );
  clearMatchingConfigCache();
  return getMatchingSetting();
};

// Dùng cho bản xem thử: cấu hình nháp (chưa lưu) đã qua kiểm tra, ghép thêm phần cố định
export const toRuntimeConfig = (data) => withDefaults(data);
