import { Router } from "express";
import { getCustomers, createCustomer, updateCustomer, setLockStatus } from "../controllers/userController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = Router();

// Tất cả route quản lý người dùng chỉ dành cho admin
router.use(protect, authorize("admin"));

router.get("/customers", getCustomers); //          GET   /api/users/customers
router.post("/customers", createCustomer); //      POST  /api/users/customers
router.put("/customers/:id", updateCustomer); //   PUT   /api/users/customers/:id
router.patch("/:id/lock", setLockStatus); // PATCH /api/users/:id/lock

export default router;