import mongoose from "mongoose";

// Collection settings: tham số hệ thống do quản trị viên chỉnh, mỗi nhóm tham số là một bản ghi (key)
// Hiện có một nhóm: key = "matching" (tham số thuật toán ghép cặp SAW)
const settingSchema = new mongoose.Schema(
  {
    // Tên nhóm tham số, ví dụ "matching"
    key: { type: String, required: true, unique: true },

    // Giá trị tham số (đối tượng JSON, kiểm tra hợp lệ ở services/matchingConfig.js trước khi lưu)
    value: { type: mongoose.Schema.Types.Mixed, required: true },

    // Quản trị viên sửa lần cuối
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true } // updatedAt = thời điểm sửa lần cuối
);

export default mongoose.model("Setting", settingSchema);
