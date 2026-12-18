import User from "../models/User.js";
import { normalizePhone } from "../utils/phone.js";
// GET /api/users/customers?search=... - Danh sách khách hàng, tìm theo tên / SĐT / email
export const getCustomers = async (req, res) => {
  const { search } = req.query;
  const filter = { role: "customer" };

  if (search) {
    const regex = { $regex: search, $options: "i" };
    filter.$or = [{ fullName: regex }, { phone: regex }, { email: regex }];
  }

  // passwordHash có select: false nên không bị trả về
  const customers = await User.find(filter).sort({ createdAt: -1 });
  res.json({ success: true, data: customers });
};

// PATCH /api/users/:id/lock - Khóa hoặc mở khóa tài khoản (khách hàng hoặc kỹ thuật viên)
// Body: { "isLocked": true } để khóa, { "isLocked": false } để mở khóa
// :id là _id trong collection users
export const setLockStatus = async (req, res) => {
  const { isLocked } = req.body;
  if (typeof isLocked !== "boolean") {
    return res.status(400).json({ success: false, message: "isLocked phải là true hoặc false" });
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: "Không tìm thấy tài khoản" });
  }
  // Không cho khóa admin (tránh tự khóa mình, mất quyền vào hệ thống)
  if (user.role === "admin") {
    return res.status(400).json({ success: false, message: "Không thể khóa tài khoản quản trị" });
  }

  user.isLocked = isLocked;
  await user.save();

  // Bị khóa → middleware protect từ chối mọi request kể cả khi token còn hạn; đăng nhập báo "Tài khoản đã bị khóa"
  res.json({
    success: true,
    data: { _id: user._id, isLocked: user.isLocked },
    message: isLocked ? "Đã khóa tài khoản" : "Đã mở khóa tài khoản",
  });
};

// POST /api/users/customers - Admin tạo tài khoản khách hàng (ví dụ khách gọi tổng đài nhờ đăng ký hộ)
// Body: { fullName, phone, email, password }; giống đăng ký trên app: cần SĐT hoặc email
export const createCustomer = async (req, res) => {
  const { fullName, phone, email, password } = req.body;

  if (!fullName || !String(fullName).trim()) {
    return res.status(400).json({ success: false, message: "Vui lòng nhập họ tên" });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ success: false, message: "Mật khẩu phải có ít nhất 6 ký tự" });
  }
  // Nhập SĐT thì phải đúng định dạng di động Việt Nam
  const normalizedPhone = normalizePhone(phone);
  if (phone && !normalizedPhone) {
    return res.status(400).json({ success: false, message: "Số điện thoại không hợp lệ" });
  }

  const user = new User({
    fullName,
    phone: normalizedPhone || undefined,
    email: email ? String(email).trim().toLowerCase() : undefined, // chuỗi rỗng → không lưu
    role: "customer",
  });
  await user.setPassword(password);
  await user.save(); // thiếu cả SĐT và email, hoặc bị trùng → errorHandler trả câu báo tiếng Việt

  res.status(201).json({ success: true, data: user, message: "Đã tạo khách hàng" });
};

// PUT /api/users/customers/:id - Admin sửa họ tên, SĐT, email của khách hàng
// Gửi trường nào thì sửa trường đó; không sửa mật khẩu ở đây
export const updateCustomer = async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: "customer" });
  if (!user) {
    return res.status(404).json({ success: false, message: "Không tìm thấy khách hàng" });
  }

  const { fullName, phone, email } = req.body;
  if (fullName !== undefined) {
    if (!String(fullName).trim()) {
      return res.status(400).json({ success: false, message: "Vui lòng nhập họ tên" });
    }
    user.fullName = fullName;
  }
  if (phone !== undefined) {
    const normalizedPhone = normalizePhone(phone);
    if (phone && !normalizedPhone) {
      return res.status(400).json({ success: false, message: "Số điện thoại không hợp lệ" });
    }
    user.phone = normalizedPhone || undefined; // xóa trống → bỏ SĐT
  }
  if (email !== undefined) user.email = email ? String(email).trim().toLowerCase() : undefined;

  await user.save(); // hook pre("validate") vẫn bắt phải còn SĐT hoặc email
  res.json({ success: true, data: user, message: "Đã cập nhật khách hàng" });
};
