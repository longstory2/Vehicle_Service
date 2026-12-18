import axiosClient from "./axiosClient";

// API quản lý người dùng chung (chỉ admin gọi được)
const userApi = {
  // Danh sách khách hàng; params ví dụ { search: "nguyễn" }
  getCustomers: (params) => axiosClient.get("/users/customers", { params }),

  // Admin tạo khách hàng; data: { fullName, phone, email, password }
  createCustomer: (data) => axiosClient.post("/users/customers", data),

  // Admin sửa họ tên, SĐT, email của khách hàng
  updateCustomer: (id, data) => axiosClient.put(`/users/customers/${id}`, data),

  // Khóa (true) hoặc mở khóa (false) tài khoản khách hàng / kỹ thuật viên
  setLock: (id, isLocked) => axiosClient.patch(`/users/${id}/lock`, { isLocked }),
};

export default userApi;