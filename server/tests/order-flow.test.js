// Kiểm thử vòng đời một đơn qua API: đặt đơn, từ chối, hết 60 giây, nhận đơn, kiểm tra, phụ tùng, sửa, hoàn thành,
// thanh toán tiền mặt, đánh giá; và các thao tác sai trạng thái phải bị chặn
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import Order from "../src/models/order.js";
import { expireTimedOutCustomerSelectedOffers } from "../src/services/orderOfferTimeout.js";
import { startDb, stopDb, clearDb, createUser, createTechnician, createServices, auth, orderBody } from "./helpers.js";

// Chuẩn bị: một khách, hai kỹ thuật viên A (gần) và B (xa hơn), cùng làm được "Vá lốp"
const setup = async () => {
  const { tire } = await createServices();
  const customer = await createUser({ fullName: "Khách" });
  const A = await createTechnician({ kmNorth: 1, skills: [tire._id], user: { fullName: "A" } });
  const B = await createTechnician({ kmNorth: 2, skills: [tire._id], user: { fullName: "B" } });
  return { customer, A, B };
};

// Khách đặt đơn chọn kỹ thuật viên tech; trả về mã đơn
const placeOrder = async (customer, tech) => {
  const res = await request(app)
    .post("/api/orders")
    .set(auth(customer.token))
    .send({ ...orderBody(), technicianId: String(tech.user._id) });
  assert.equal(res.status, 201, res.body.message);
  return res.body.data._id;
};

// Gọi PUT /api/orders/:id/<action> với token, trả về response
const put = (token, id, action, body = {}) => request(app).put(`/api/orders/${id}/${action}`).set(auth(token)).send(body);

describe("Vòng đời đơn dịch vụ", () => {
  before(startDb);
  after(stopDb);
  beforeEach(clearDb);

  it("danh sách đề xuất trả về theo điểm SAW, không lộ số điện thoại kỹ thuật viên", async () => {
    const { customer } = await setup();
    const res = await request(app).post("/api/orders/candidates").set(auth(customer.token)).send(orderBody());
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.map((c) => c.fullName), ["A", "B"]);
    assert.equal(res.body.data[0].phone, undefined);
  });

  it("dữ liệu đơn không hợp lệ bị từ chối (400), chọn người ngoài danh sách bị từ chối (409)", async () => {
    const { customer } = await setup();
    const bad = await request(app)
      .post("/api/orders")
      .set(auth(customer.token))
      .send({ ...orderBody(), location: { latitude: 200, longitude: 106 } });
    assert.equal(bad.status, 400);

    const outsider = await createTechnician({ kmNorth: 30, radiusKm: 50 }); // ngoài 10 km
    const res = await request(app)
      .post("/api/orders")
      .set(auth(customer.token))
      .send({ ...orderBody(), technicianId: String(outsider.user._id) });
    assert.equal(res.status, 409);
  });

  it("trọn vòng đời: nhận → kiểm tra → phụ tùng → sửa → hoàn thành → thu tiền mặt → đánh giá", async () => {
    const { customer, A } = await setup();
    const id = await placeOrder(customer, A);

    assert.equal((await put(A.token, id, "accept")).body.data.status, "ACCEPTED");
    assert.equal((await put(A.token, id, "inspect")).body.data.status, "INSPECTING");

    // Đề xuất phụ tùng sai dữ liệu → 400; đúng → chờ khách duyệt
    assert.equal((await put(A.token, id, "parts/propose", { name: "Ruột xe", quantity: 0, unitPrice: 30000 })).status, 400);
    const proposed = await put(A.token, id, "parts/propose", { name: "Ruột xe", quantity: 2, unitPrice: 30000 });
    assert.equal(proposed.body.data.status, "AWAITING_PARTS_APPROVAL");

    // Khách đồng ý → đang sửa, tổng tiền = 50.000 + 2 × 30.000
    const approved = await put(customer.token, id, "parts/respond", { accepted: true });
    assert.equal(approved.body.data.status, "REPAIRING");
    assert.equal(approved.body.data.totalPrice, 110000);

    const done = await put(A.token, id, "complete");
    assert.equal(done.body.data.status, "COMPLETED");
    assert.equal(done.body.data.totalPrice, 110000);

    // Chưa xác nhận nhận tiền mặt thì chưa đánh giá được
    assert.equal((await put(customer.token, id, "customer-rating", { score: 5, comment: "Tốt" })).status, 409);
    assert.equal((await put(A.token, id, "confirm-cash-payment")).status, 200);
    assert.equal((await put(customer.token, id, "customer-rating", { score: 5, comment: "Tốt" })).status, 200);
    assert.equal((await put(A.token, id, "technician-rating", { score: 4 })).status, 200);

    // Không đánh giá lại lần hai, điểm ngoài 1 đến 5 bị từ chối
    assert.equal((await put(customer.token, id, "customer-rating", { score: 4 })).status, 409);
    assert.equal((await put(A.token, id, "technician-rating", { score: 6 })).status, 400);
  });

  it("khách từ chối phụ tùng thì đơn quay lại bước kiểm tra, giá không đổi", async () => {
    const { customer, A } = await setup();
    const id = await placeOrder(customer, A);
    await put(A.token, id, "accept");
    await put(A.token, id, "inspect");
    await put(A.token, id, "parts/propose", { name: "Lốp", quantity: 1, unitPrice: 200000 });
    const res = await put(customer.token, id, "parts/respond", { accepted: false });
    assert.equal(res.body.data.status, "INSPECTING");
    assert.equal(res.body.data.totalPrice, 50000);
  });

  it("thao tác sai trạng thái hoặc sai người bị chặn", async () => {
    const { customer, A, B } = await setup();
    const id = await placeOrder(customer, A);

    assert.equal((await put(B.token, id, "accept")).status, 409); // B không được mời
    await put(A.token, id, "accept");
    assert.equal((await put(A.token, id, "complete")).status, 409); // chưa sửa đã hoàn thành
    assert.equal((await put(B.token, id, "inspect")).status, 409); // không phải đơn của B
    assert.equal((await put(A.token, id, "repair")).status, 409); // chưa kiểm tra đã sửa

    // Khách khác không xem được đơn
    const other = await createUser();
    assert.equal((await request(app).get(`/api/orders/${id}`).set(auth(other.token))).status, 404);

    // Đã vào kiểm tra thì khách không hủy được
    await put(A.token, id, "inspect");
    assert.equal((await put(customer.token, id, "cancel")).status, 409);
  });

  it("TC12: kỹ thuật viên từ chối → khách chọn người khác → người đó nhận", async () => {
    const { customer, A, B } = await setup();
    const id = await placeOrder(customer, A);

    assert.equal((await put(A.token, id, "reject")).status, 200);
    assert.equal((await put(A.token, id, "accept")).status, 409); // đã từ chối thì không nhận lại
    assert.equal((await put(customer.token, id, "select-technician", { technicianId: String(A.user._id) })).status, 400);
    assert.equal((await put(customer.token, id, "select-technician", { technicianId: String(B.user._id) })).status, 200);
    const res = await put(B.token, id, "accept");
    assert.equal(res.body.data.status, "ACCEPTED");
    assert.equal(String(res.body.data.technicianId), String(B.user._id));
  });

  it("TC13: quá 60 giây không phản hồi → lượt mời hết hạn → khách chọn người khác", async () => {
    const { customer, A, B } = await setup();
    const id = await placeOrder(customer, A);

    // Trong 60 giây: khách chưa được chọn người khác
    assert.equal((await put(customer.token, id, "select-technician", { technicianId: String(B.user._id) })).status, 409);

    // Lượt mời có hạn chót đúng 60 giây (cấu hình mặc định)
    const created = await Order.findById(id);
    assert.equal(created.offers[0].expiresAt - created.offers[0].offeredAt, 60_000);

    // Giả lập đồng hồ đã qua 61 giây (không phải chờ thật)
    await Order.updateOne(
      { _id: id },
      { $set: { "offers.0.offeredAt": new Date(Date.now() - 61_000), "offers.0.expiresAt": new Date(Date.now() - 1_000) } }
    );
    assert.equal(await expireTimedOutCustomerSelectedOffers(id), 1);
    const order = await Order.findById(id);
    assert.equal(order.offers[0].response, "EXPIRED");

    assert.equal((await put(A.token, id, "accept")).status, 409); // nhận trễ bị từ chối
    assert.equal((await put(customer.token, id, "select-technician", { technicianId: String(B.user._id) })).status, 200);
    assert.equal((await put(B.token, id, "accept")).body.data.status, "ACCEPTED");
  });

  it("thời gian chờ do quản trị viên cấu hình (90 giây): sau 61 giây lượt mời vẫn còn hạn", async () => {
    const { customer, A } = await setup();
    const admin = await createUser({ role: "admin" });
    const cfg = (await request(app).get("/api/admin/matching-config").set(auth(admin.token))).body.data.config;
    delete cfg.onlineWindowMs;
    const saved = await request(app)
      .put("/api/admin/matching-config")
      .set(auth(admin.token))
      .send({ ...cfg, offerTimeoutSeconds: 90 });
    assert.equal(saved.status, 200);

    const id = await placeOrder(customer, A);
    const order = await Order.findById(id);
    assert.equal(order.offers[0].expiresAt - order.offers[0].offeredAt, 90_000);

    // Sau 61 giây: chưa hết hạn, kỹ thuật viên vẫn nhận được
    assert.equal(await expireTimedOutCustomerSelectedOffers(id, new Date(Date.now() + 61_000)), 0);
    // Sau 91 giây: hết hạn
    assert.equal(await expireTimedOutCustomerSelectedOffers(id, new Date(Date.now() + 91_000)), 1);
  });

  it("bấm nhận đơn hai lần cùng lúc: chỉ một lần thành công", async () => {
    const { customer, A } = await setup();
    const id = await placeOrder(customer, A);
    const results = await Promise.all([put(A.token, id, "accept"), put(A.token, id, "accept")]);
    const codes = results.map((r) => r.status).sort();
    assert.deepEqual(codes, [200, 409]);
  });

  it("kỹ thuật viên đang giữ lượt mời không xuất hiện trong danh sách đề xuất của đơn khác", async () => {
    const { customer, A } = await setup();
    await placeOrder(customer, A);
    const other = await createUser();
    const res = await request(app).post("/api/orders/candidates").set(auth(other.token)).send(orderBody());
    assert.deepEqual(res.body.data.map((c) => c.fullName), ["B"]);
  });
});
