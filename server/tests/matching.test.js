// Kiểm thử thuật toán ghép cặp SAW (services/matching.js) và cấu hình ghép cặp (services/matchingConfig.js)
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Order from "../src/models/order.js";
import { rankTechnicians, radiusSteps, getTechniciansHoldingOffer } from "../src/services/matching.js";
import {
  DEFAULT_MATCHING_CONFIG,
  validateMatchingConfig,
  toRuntimeConfig,
} from "../src/services/matchingConfig.js";
import { startDb, stopDb, clearDb, createTechnician, createServices, createUser, CENTER } from "./helpers.js";

// Đơn xe máy dịch vụ "Vá lốp" tại CENTER (chỉ cần các trường rankTechnicians đọc)
const tireOrder = { serviceDetails: { serviceName: "Vá lốp", vehicleType: "Xe máy" }, location: CENTER };

// So sánh số thực với sai số nhỏ (khoảng cách do MongoDB tính trên mặt cầu nên lệch rất ít)
const near = (actual, expected, eps = 0.005) =>
  assert.ok(Math.abs(actual - expected) <= eps, `mong đợi ≈ ${expected}, thực tế ${actual}`);

// Tạo bộ ba kỹ thuật viên A, B, C như ví dụ ở Bảng 3.26 của báo cáo
const createABC = async () => {
  const { tire } = await createServices();
  const A = await createTechnician({ kmNorth: 1.2, skills: [tire._id], ratings: [4, 4, 5, 4, 4], user: { fullName: "A" } });
  const B = await createTechnician({ kmNorth: 2.5, skills: [tire._id], ratings: [5, 5, 5, 5, 4], user: { fullName: "B" } });
  const C = await createTechnician({ kmNorth: 0.8, skills: [], ratings: [4, 3, 4, 4, 3], user: { fullName: "C" } });
  return { A, B, C, tire };
};

describe("Thuật toán ghép cặp SAW", () => {
  before(startDb);
  after(stopDb);
  beforeEach(clearDb);

  it("tính đúng điểm SAW và xếp A > B > C (C gần nhất nhưng không có kỹ năng)", async () => {
    await createABC();
    const { radiusKm, candidates } = await rankTechnicians(tireOrder);
    assert.equal(radiusKm, 5);
    assert.deepEqual(candidates.map((c) => c.fullName), ["A", "B", "C"]);
    // A: 0,4·(1 − 1,2/5) + 0,3·(4,2 − 1)/4 + 0,2·1 + 0,1·1 = 0,844
    near(candidates[0].score, 0.844);
    // B: 0,4·(1 − 2,5/5) + 0,3·(4,8 − 1)/4 + 0,2·1 + 0,1·1 = 0,785
    near(candidates[1].score, 0.785);
    // C: 0,4·(1 − 0,8/5) + 0,3·(3,6 − 1)/4 + 0,2·0 + 0,1·1 = 0,631
    near(candidates[2].score, 0.631);
    assert.equal(candidates[2].scores.skill, 0);
    // Nếu chỉ chọn người gần nhất thì sẽ chọn C
    const nearest = [...candidates].sort((a, b) => a.distanceKm - b.distanceKm)[0];
    assert.equal(nearest.fullName, "C");
  });

  it("dịch vụ kiểm tra mặc định: ai cũng được tính là có kỹ năng", async () => {
    await createABC();
    const order = { serviceDetails: { serviceName: "Kiểm tra, chẩn đoán tại chỗ", vehicleType: "Xe máy" }, location: CENTER };
    const { candidates } = await rankTechnicians(order);
    assert.ok(candidates.every((c) => c.scores.skill === 1));
  });

  it("chưa có đánh giá thì điểm đánh giá S = 0,5", async () => {
    await createServices();
    await createTechnician({ kmNorth: 1 });
    const { candidates } = await rankTechnicians(tireOrder);
    assert.equal(candidates[0].ratingAvg, null);
    assert.equal(candidates[0].scores.rating, 0.5);
  });

  it("đánh giá đã bị quản trị viên ẩn không được tính vào điểm trung bình", async () => {
    await createServices();
    const { user } = await createTechnician({ kmNorth: 1, ratings: [5, 5, 1] });
    await Order.updateOne({ technicianId: user._id, "customerRating.score": 1 }, { $set: { "customerRating.hidden": true } });
    const { candidates } = await rankTechnicians(tireOrder);
    assert.equal(candidates[0].ratingAvg, 5);
    assert.equal(candidates[0].ratingCount, 2);
  });

  it("loại người offline, bị khóa, tắt nhận đơn, chưa duyệt, sai chuyên môn, ngoài bán kính nhận việc", async () => {
    await createServices();
    await createTechnician({ kmNorth: 1, user: { fullName: "Hợp lệ" } });
    await createTechnician({ kmNorth: 1, online: false, user: { fullName: "Offline" } });
    await createTechnician({ kmNorth: 1, user: { fullName: "Bị khóa", isLocked: true } });
    await createTechnician({ kmNorth: 1, user: { fullName: "Tắt nhận đơn", isAcceptingOrders: false } });
    await createTechnician({ kmNorth: 1, user: { fullName: "Chờ duyệt", technicianApprovalStatus: "pending" } });
    await createTechnician({ kmNorth: 1, specialty: "car", user: { fullName: "Chỉ ô tô" } });
    await createTechnician({ kmNorth: 3, radiusKm: 2, user: { fullName: "Bán kính 2 km" } });

    const { candidates } = await rankTechnicians(tireOrder);
    assert.deepEqual(candidates.map((c) => c.fullName), ["Hợp lệ"]);

    // Quản trị viên xem thử (onlyOnline = false) thì thấy cả người offline
    const all = await rankTechnicians(tireOrder, { onlyOnline: false });
    assert.deepEqual(all.candidates.map((c) => c.fullName).sort(), ["Hợp lệ", "Offline"]);
  });

  it("loại người đang làm đơn khác và người trong danh sách loại trừ", async () => {
    await createServices();
    const busy = await createTechnician({ kmNorth: 1, user: { fullName: "Đang bận" } });
    const excluded = await createTechnician({ kmNorth: 1, user: { fullName: "Đã từ chối" } });
    await createTechnician({ kmNorth: 2, user: { fullName: "Rảnh" } });
    const { user: customer } = await createUser();
    await Order.create({
      customerId: customer._id,
      technicianId: busy.user._id,
      address: "x",
      location: CENTER,
      status: "REPAIRING",
    });
    const { candidates } = await rankTechnicians(tireOrder, { excludeIds: [excluded.user._id] });
    assert.deepEqual(candidates.map((c) => c.fullName), ["Rảnh"]);
  });

  it("mở rộng bán kính 5 → 7,5 → 10 km; ngoài 10 km thì không có ai", async () => {
    await createServices();
    await createTechnician({ kmNorth: 6.5, user: { fullName: "Cách 6,5 km" } });
    const found = await rankTechnicians(tireOrder);
    assert.equal(found.radiusKm, 7.5);
    assert.equal(found.candidates[0].fullName, "Cách 6,5 km");

    await clearDb();
    await createServices();
    await createTechnician({ kmNorth: 12, radiusKm: 20 });
    const none = await rankTechnicians(tireOrder);
    assert.equal(none.radiusKm, 10);
    assert.equal(none.candidates.length, 0);
  });

  it("điểm khối lượng giảm theo số đơn trong ngày, đủ 8 đơn thì bị loại", async () => {
    await createServices();
    const half = await createTechnician({ kmNorth: 1, user: { fullName: "4 đơn" } });
    const full = await createTechnician({ kmNorth: 1, user: { fullName: "8 đơn" } });
    const { user: customer } = await createUser();
    const today = (techId, n) =>
      Array.from({ length: n }, () => ({
        customerId: customer._id,
        technicianId: techId,
        address: "x",
        location: CENTER,
        status: "COMPLETED",
        acceptedAt: new Date(),
      }));
    await Order.insertMany([...today(half.user._id, 4), ...today(full.user._id, 8)]);
    const { candidates } = await rankTechnicians(tireOrder);
    assert.deepEqual(candidates.map((c) => c.fullName), ["4 đơn"]);
    assert.equal(candidates[0].scores.load, 0.5);
  });

  it("các tiêu chí khác như nhau thì người gần hơn xếp trên", async () => {
    await createServices();
    // Không ai có kỹ năng, không ai có đánh giá → chỉ khác khoảng cách
    await createTechnician({ kmNorth: 2, user: { fullName: "Xa" } });
    await createTechnician({ kmNorth: 1, user: { fullName: "Gần" } });
    const { candidates } = await rankTechnicians(tireOrder);
    assert.equal(candidates[0].fullName, "Gần");
  });

  it("cấu hình khác thì xếp hạng khác: chỉ xét khoảng cách → C lên đầu", async () => {
    await createABC();
    const config = toRuntimeConfig({
      ...DEFAULT_MATCHING_CONFIG,
      weights: { distance: 1, rating: 0, skill: 0, load: 0 },
    });
    const { candidates } = await rankTechnicians(tireOrder, { config });
    assert.deepEqual(candidates.map((c) => c.fullName), ["C", "A", "B"]);
  });

  it("lượt mời còn hạn giữ chân kỹ thuật viên, quá hạn thì không (kể cả lượt mời cũ chưa có expiresAt)", async () => {
    const fresh = await createTechnician({ kmNorth: 1 });
    const stale = await createTechnician({ kmNorth: 1 });
    const longWait = await createTechnician({ kmNorth: 1 });
    const { user: customer } = await createUser();
    const pendingOrder = (techId, offeredAt) => ({
      customerId: customer._id,
      address: "x",
      location: CENTER,
      status: "PENDING",
      offers: [{ technicianId: techId, offeredAt, response: "PENDING" }],
    });
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
    const withDeadline = pendingOrder(longWait.user._id, twoMinutesAgo);
    withDeadline.offers[0].expiresAt = new Date(Date.now() + 60 * 1000); // thời gian chờ 3 phút, còn 1 phút
    await Order.insertMany([
      pendingOrder(fresh.user._id, new Date()), // lượt mời cũ không có expiresAt, vừa gửi
      pendingOrder(stale.user._id, twoMinutesAgo), // lượt mời cũ từ 2 phút trước → hết hạn
      withDeadline,
    ]);
    const holding = (await getTechniciansHoldingOffer()).map(String).sort();
    assert.deepEqual(holding, [String(fresh.user._id), String(longWait.user._id)].sort());
  });
});

describe("Cấu hình ghép cặp", () => {
  it("các bán kính thử lần lượt luôn kết thúc ở bán kính tối đa", () => {
    assert.deepEqual(radiusSteps({ initialRadiusKm: 5, radiusStepKm: 2.5, maxRadiusKm: 10 }), [5, 7.5, 10]);
    assert.deepEqual(radiusSteps({ initialRadiusKm: 4, radiusStepKm: 2.5, maxRadiusKm: 10 }), [4, 6.5, 9, 10]);
    assert.deepEqual(radiusSteps({ initialRadiusKm: 10, radiusStepKm: 2.5, maxRadiusKm: 10 }), [10]);
  });

  it("chấp nhận cấu hình mặc định", () => {
    const { data, error } = validateMatchingConfig(DEFAULT_MATCHING_CONFIG);
    assert.equal(error, undefined);
    assert.deepEqual(data.weights, DEFAULT_MATCHING_CONFIG.weights);
  });

  it("từ chối tổng trọng số khác 1, trọng số âm, bán kính ban đầu lớn hơn tối đa, topK lẻ", () => {
    const base = { ...DEFAULT_MATCHING_CONFIG };
    assert.match(validateMatchingConfig({ ...base, weights: { distance: 0.5, rating: 0.3, skill: 0.2, load: 0.1 } }).error, /Tổng/);
    assert.ok(validateMatchingConfig({ ...base, weights: { distance: 1.2, rating: -0.2, skill: 0, load: 0 } }).error);
    assert.ok(validateMatchingConfig({ ...base, initialRadiusKm: 20, maxRadiusKm: 10 }).error);
    assert.ok(validateMatchingConfig({ ...base, topK: 2.5 }).error);
    assert.ok(validateMatchingConfig({ ...base, maxRadiusKm: 500 }).error);
    assert.ok(validateMatchingConfig({ ...base, offerTimeoutSeconds: 10 }).error); // dưới 30 giây
    assert.ok(validateMatchingConfig({ ...base, offerTimeoutSeconds: 45.5 }).error);
    assert.ok(validateMatchingConfig(null).error);
  });

  it("làm tròn trọng số tới 3 chữ số (0,1 + 0,2 không bị lỗi số thực)", () => {
    const { data, error } = validateMatchingConfig({
      ...DEFAULT_MATCHING_CONFIG,
      weights: { distance: 0.1 + 0.2, rating: 0.3, skill: 0.3, load: 0.1 },
    });
    assert.equal(error, undefined);
    assert.equal(data.weights.distance, 0.3);
  });
});
