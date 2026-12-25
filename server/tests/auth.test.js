// Kiểm thử xác thực và phân quyền: đăng ký, đăng nhập, khóa tài khoản, hồ sơ chờ duyệt, quyền admin
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { startDb, stopDb, clearDb, createUser, auth } from "./helpers.js";

describe("Xác thực và phân quyền", () => {
  before(startDb);
  after(stopDb);
  beforeEach(clearDb);

  it("khách đăng ký rồi đăng nhập được bằng số điện thoại dạng +84", async () => {
    const reg = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Khách A", phone: "0912345678", password: "MatKhau@1" });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.data.user.role, "customer");

    const login = await request(app).post("/api/auth/login").send({ account: "+84912345678", password: "MatKhau@1" });
    assert.equal(login.status, 200);
    assert.ok(login.body.data.token);
  });

  it("không cho tự đăng ký với vai trò admin (role trong body bị bỏ qua)", async () => {
    const reg = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Kẻ xấu", email: "x@test.local", password: "MatKhau@1", role: "admin" });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.data.user.role, "customer");
  });

  it("đăng ký trùng số điện thoại bị từ chối", async () => {
    await request(app).post("/api/auth/register").send({ fullName: "A", phone: "0912345678", password: "MatKhau@1" });
    const dup = await request(app).post("/api/auth/register").send({ fullName: "B", phone: "0912345678", password: "MatKhau@1" });
    assert.ok(dup.status >= 400 && dup.status < 500);
  });

  it("sai mật khẩu trả 401 và không nói rõ sai tài khoản hay mật khẩu", async () => {
    await createUser({ email: "khach@test.local", password: "Dung@123" });
    const res = await request(app).post("/api/auth/login").send({ account: "khach@test.local", password: "Sai@123" });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, "Sai tài khoản hoặc mật khẩu");
  });

  it("cập nhật tên, số điện thoại và email trong hồ sơ cá nhân", async () => {
    const { token } = await createUser({ phone: "0912345678" });
    const res = await request(app)
      .put("/api/auth/me")
      .set(auth(token))
      .send({ fullName: "Tên mới", phone: "0987654321", email: "NEW@TEST.LOCAL" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.fullName, "Tên mới");
    assert.equal(res.body.data.phone, "0987654321");
    assert.equal(res.body.data.email, "new@test.local");
  });

  it("tài khoản bị khóa không đăng nhập được (403) và token cũ hết hiệu lực (401)", async () => {
    const { user, token } = await createUser({ email: "khoa@test.local", password: "Dung@123" });
    user.isLocked = true;
    await user.save();
    const login = await request(app).post("/api/auth/login").send({ account: "khoa@test.local", password: "Dung@123" });
    assert.equal(login.status, 403);
    const me = await request(app).get("/api/auth/me").set(auth(token));
    assert.equal(me.status, 401);
  });

  it("hồ sơ kỹ thuật viên chưa duyệt không đăng nhập được", async () => {
    const reg = await request(app)
      .post("/api/auth/register-technician")
      .send({ fullName: "KTV mới", phone: "0987654321", email: "ktv@test.local", password: "MatKhau@1" });
    assert.equal(reg.status, 201);
    const login = await request(app).post("/api/auth/login").send({ account: "ktv@test.local", password: "MatKhau@1" });
    assert.equal(login.status, 403);
  });

  it("chưa đăng nhập gọi API cần token trả 401", async () => {
    const res = await request(app).get("/api/auth/me");
    assert.equal(res.status, 401);
  });

  it("khách và kỹ thuật viên không gọi được API quản trị (403), admin gọi được", async () => {
    const { token: customer } = await createUser();
    const { token: tech } = await createUser({ role: "technician" });
    const { token: admin } = await createUser({ role: "admin" });
    assert.equal((await request(app).get("/api/admin/stats").set(auth(customer))).status, 403);
    assert.equal((await request(app).get("/api/admin/matching-config").set(auth(tech))).status, 403);
    assert.equal((await request(app).get("/api/admin/stats").set(auth(admin))).status, 200);
  });

  it("khách không nhận đơn được (API chỉ dành cho kỹ thuật viên)", async () => {
    const { token } = await createUser();
    const res = await request(app).put("/api/orders/000000000000000000000001/accept").set(auth(token));
    assert.equal(res.status, 403);
  });
});
