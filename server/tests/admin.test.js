// Kiểm thử các chức năng quản trị: cấu hình ghép cặp, xem thử xếp hạng, ẩn đánh giá, thống kê thanh toán, quản lý khách hàng
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import Order from "../src/models/order.js";
import { DEFAULT_MATCHING_CONFIG } from "../src/services/matchingConfig.js";
import {
  startDb,
  stopDb,
  clearDb,
  createUser,
  createTechnician,
  createServices,
  auth,
  orderBody,
  CENTER,
} from "./helpers.js";

// Cấu hình mặc định dạng gửi lên API
const defaults = () => JSON.parse(JSON.stringify(DEFAULT_MATCHING_CONFIG));

describe("Chức năng quản trị", () => {
  let admin;
  before(startDb);
  after(stopDb);
  beforeEach(async () => {
    await clearDb();
    admin = await createUser({ role: "admin", fullName: "Quản trị viên" });
  });

  it("xem cấu hình ghép cặp: chưa lưu thì trả giá trị mặc định", async () => {
    const res = await request(app).get("/api/admin/matching-config").set(auth(admin.token));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.config.weights, DEFAULT_MATCHING_CONFIG.weights);
    assert.equal(res.body.data.updatedAt, null);
    assert.equal(res.body.data.config.offerTimeoutSeconds, 60);
  });

  it("lưu cấu hình sai bị từ chối (400), cấu hình đang dùng không đổi", async () => {
    const res = await request(app)
      .put("/api/admin/matching-config")
      .set(auth(admin.token))
      .send({ ...defaults(), weights: { distance: 0.9, rating: 0.3, skill: 0.2, load: 0.1 } });
    assert.equal(res.status, 400);
    const now = await request(app).get("/api/admin/matching-config").set(auth(admin.token));
    assert.deepEqual(now.body.data.config.weights, DEFAULT_MATCHING_CONFIG.weights);
  });

  it("lưu cấu hình đúng thì áp dụng ngay: topK = 1 → khách chỉ thấy 1 người", async () => {
    await createServices();
    await createTechnician({ kmNorth: 1 });
    await createTechnician({ kmNorth: 2 });
    const customer = await createUser();

    const before = await request(app).post("/api/orders/candidates").set(auth(customer.token)).send(orderBody());
    assert.equal(before.body.data.length, 2);

    const saved = await request(app).put("/api/admin/matching-config").set(auth(admin.token)).send({ ...defaults(), topK: 1 });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.data.updatedBy.fullName, "Quản trị viên");

    const after = await request(app).post("/api/orders/candidates").set(auth(customer.token)).send(orderBody());
    assert.equal(after.body.data.length, 1);
  });

  it("xem thử với cấu hình nháp không làm thay đổi cấu hình đã lưu", async () => {
    const { tire } = await createServices();
    await createTechnician({ kmNorth: 1.2, skills: [tire._id], ratings: [4, 4, 5, 4, 4], user: { fullName: "A" } });
    await createTechnician({ kmNorth: 0.8, ratings: [4, 3, 4, 4, 3], user: { fullName: "C" } });
    const customer = await createUser();
    const order = await Order.create({
      customerId: customer.user._id,
      serviceDetails: { serviceName: "Vá lốp", vehicleType: "Xe máy" },
      address: "x",
      location: CENTER,
    });

    const draft = { ...defaults(), weights: { distance: 1, rating: 0, skill: 0, load: 0 } };
    const res = await request(app)
      .post("/api/admin/matching-config/preview")
      .set(auth(admin.token))
      .send({ orderId: String(order._id), config: draft, all: true });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.candidates[0].fullName, "C"); // chỉ xét khoảng cách → C gần nhất

    const now = await request(app).get("/api/admin/matching-config").set(auth(admin.token));
    assert.equal(now.body.data.updatedAt, null); // chưa lưu gì
    const real = await request(app).get(`/api/admin/orders/${order._id}/candidates?all=true`).set(auth(admin.token));
    assert.equal(real.body.data.candidates[0].fullName, "A"); // cấu hình thật vẫn xếp A đầu
  });

  it("ẩn đánh giá: điểm trung bình của kỹ thuật viên bỏ qua đánh giá đó, hiện lại thì tính lại", async () => {
    await createServices();
    const tech = await createTechnician({ kmNorth: 1, ratings: [5, 1] });
    const low = await Order.findOne({ technicianId: tech.user._id, "customerRating.score": 1 });
    const customer = await createUser();
    const avg = async () =>
      (await request(app).post("/api/orders/candidates").set(auth(customer.token)).send(orderBody())).body.data[0].ratingAvg;

    assert.equal(await avg(), 3);
    const hide = await request(app)
      .patch(`/api/admin/orders/${low._id}/review`)
      .set(auth(admin.token))
      .send({ type: "customer", hidden: true });
    assert.equal(hide.status, 200);
    assert.equal(await avg(), 5);

    await request(app).patch(`/api/admin/orders/${low._id}/review`).set(auth(admin.token)).send({ type: "customer", hidden: false });
    assert.equal(await avg(), 3);

    const bad = await request(app).patch(`/api/admin/orders/${low._id}/review`).set(auth(admin.token)).send({ type: "x", hidden: true });
    assert.equal(bad.status, 400);
  });

  it("thống kê thanh toán tách đã thu và chưa thu", async () => {
    const customer = await createUser();
    const tech = await createTechnician();
    const done = (extra) => ({
      customerId: customer.user._id,
      technicianId: tech.user._id,
      address: "x",
      location: CENTER,
      status: "COMPLETED",
      completedAt: new Date(),
      paymentMethod: "cash",
      ...extra,
    });
    await Order.insertMany([
      done({ totalPrice: 100000, cashPaymentConfirmedAt: new Date() }),
      done({ totalPrice: 50000 }), // chưa xác nhận thu tiền
      done({ totalPrice: 200000, paymentMethod: "vnpay", onlinePayment: { paidAt: new Date() } }),
    ]);
    const res = await request(app).get("/api/admin/payments").set(auth(admin.token));
    assert.equal(res.status, 200);
    const { summary } = res.body.data;
    assert.equal(summary.orders, 3);
    assert.equal(summary.amount, 350000);
    assert.equal(summary.paidOrders, 2);
    assert.equal(summary.paidAmount, 300000);
  });

  it("quản trị viên thêm khách hàng: trùng số điện thoại bị từ chối, khách mới đăng nhập được", async () => {
    const body = { fullName: "Khách gọi tổng đài", phone: "0911222333", password: "MatKhau@1" };
    const created = await request(app).post("/api/users/customers").set(auth(admin.token)).send(body);
    assert.equal(created.status, 201);
    const dup = await request(app).post("/api/users/customers").set(auth(admin.token)).send({ ...body, fullName: "Khác" });
    assert.ok(dup.status >= 400 && dup.status < 500);
    const login = await request(app).post("/api/auth/login").send({ account: "0911222333", password: "MatKhau@1" });
    assert.equal(login.status, 200);
  });
});
