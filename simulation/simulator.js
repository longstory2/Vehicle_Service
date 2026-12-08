// Mô phỏng sự kiện rời rạc một ngày vận hành với một chiến lược ghép cặp
import { createRng, hashSeed, uniform } from "./rng.js";
import { haversineKm } from "./geo.js";
import { sawScore } from "./scoring.js";
import { MATCHING, BEHAVIOR } from "./config.js";

// Các chiến lược được so sánh
export const STRATEGIES = {
  NEAREST: "Gần nhất",
  RANDOM: "Ngẫu nhiên",
  BROADCAST: "Gửi đồng thời",
  SAW_AUTO: "SAW tự gửi",
  SAW_TOP5: "SAW, khách chọn top-5",
};

// ---------- Hàng đợi sự kiện: luôn lấy sự kiện có thời điểm sớm nhất ----------
class EventQueue {
  constructor() {
    this.items = [];
  }
  push(event) {
    // chèn đúng vị trí để mảng luôn tăng dần theo time (tìm kiếm nhị phân)
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.items[mid].time <= event.time) lo = mid + 1;
      else hi = mid;
    }
    this.items.splice(lo, 0, event);
  }
  pop() {
    return this.items.shift();
  }
  get size() {
    return this.items.length;
  }
}

export const runSimulation = (scenario, strategy, options = {}) => {
  const matching = { ...MATCHING, ...options.matching };
  const behavior = { ...BEHAVIOR, ...options.behavior };
  const weights = options.weights || matching.weights;
  const T = matching.offerTimeoutSec;
  const { seed } = scenario;

  // Trạng thái kỹ thuật viên trong ngày (sao chép để không sửa dữ liệu kịch bản)
  const techs = scenario.technicians.map((t) => ({
    ...t,
    pos: t.home,
    busyUntil: 0, // bận đến thời điểm này
    holding: null, // đang giữ lời mời của đơn nào
    ordersToday: 0,
  }));
  const orders = scenario.orders.map((o) => ({
    ...o,
    state: "WAITING", // WAITING → SEARCHING → ASSIGNED | FAILED
    radiusKm: matching.initialRadiusKm,
    tried: new Set(), // kỹ thuật viên đã từ chối hoặc hết giờ
    offers: 0, // số lời mời đã gửi
    pending: 0, // số lời mời đang chờ (dùng cho gửi đồng thời)
    attempt: 0,
  }));
  const queue = new EventQueue();
  orders.forEach((o) => queue.push({ time: o.arrival, type: "ARRIVAL", order: o }));

  // Phản hồi của một cặp (đơn, kỹ thuật viên) cố định theo seed: mọi chiến lược thấy cùng hành vi
  const pairResponse = (order, tech, distanceKm) => {
    const r = createRng(hashSeed(seed, order.id, tech.id));
    const responds = r() >= behavior.noResponseRate;
    const delay = uniform(r, behavior.responseSec[0], behavior.responseSec[1]);
    const skillPenalty = tech.skills.has(order.serviceId) ? 0 : behavior.noSkillPenalty;
    const p = Math.min(0.98, Math.max(0.05, tech.acceptBase - behavior.distancePenalty * distanceKm - skillPenalty));
    const accept = r() < p;
    // không phản hồi hoặc phản hồi chậm hơn T → hết giờ
    if (!responds || delay > T) return { delay: T, accept: false, expired: true };
    return { delay, accept, expired: false };
  };

  // Bước 1: lọc ứng viên, mở rộng bán kính khi không có ai
  const findCandidates = (order, now) => {
    for (let R = order.radiusKm; R <= matching.maxRadiusKm; R += matching.radiusStepKm) {
      const list = [];
      for (const tech of techs) {
        if (!tech.online || tech.busyUntil > now || tech.holding !== null || order.tried.has(tech.id)) continue;
        if (tech.specialty !== "both" && tech.specialty !== order.vehicleType) continue;
        const distanceKm = haversineKm(tech.pos, order.location);
        if (distanceKm <= R && distanceKm <= tech.radiusKm) list.push({ tech, distanceKm });
      }
      if (list.length > 0) {
        order.radiusKm = R;
        return list;
      }
    }
    return [];
  };

  // Gửi lời mời cho một kỹ thuật viên, lên lịch sự kiện phản hồi
  const makeOffer = (order, cand, start) => {
    cand.tech.holding = order.id;
    order.offers += 1;
    order.pending += 1;
    const res = pairResponse(order, cand.tech, cand.distanceKm);
    queue.push({ time: start + res.delay, type: "RESPONSE", order, cand, accept: res.accept });
  };

  // Chọn và gửi lời mời theo chiến lược
  const dispatch = (order, now) => {
    if (now - order.arrival > behavior.maxWaitMin * 60) return fail(order, now, "CUSTOMER_LEFT");
    const cands = findCandidates(order, now);
    if (cands.length === 0) return fail(order, now, "NO_CANDIDATE");
    order.attempt += 1;
    if (order.attempt === 1) order.firstCandidates = cands.length; // số ứng viên ở lần tìm đầu
    const r = createRng(hashSeed(seed, order.id, 7919, order.attempt)); // ngẫu nhiên riêng của đơn
    const byScore = () =>
      cands
        .map((c) => ({ ...c, score: sawScore(c, order, order.radiusKm, weights) }))
        .sort((a, b) => b.score - a.score);

    switch (strategy) {
      case "NEAREST":
        return makeOffer(order, cands.reduce((a, b) => (b.distanceKm < a.distanceKm ? b : a)), now);
      case "RANDOM":
        return makeOffer(order, cands[Math.floor(r() * cands.length)], now);
      case "SAW_AUTO":
        return makeOffer(order, byScore()[0], now);
      case "SAW_TOP5": {
        // Khách xem tối đa 5 người, phần lớn chọn người đứng đầu
        const top = byScore().slice(0, matching.topK);
        const chosen = r() < behavior.customerPickTopRate || top.length === 1 ? top[0] : top[1 + Math.floor(r() * (top.length - 1))];
        const chooseSec = uniform(r, behavior.customerChooseSec[0], behavior.customerChooseSec[1]);
        return makeOffer(order, chosen, now + chooseSec);
      }
      case "BROADCAST":
        return cands.forEach((c) => makeOffer(order, c, now));
      default:
        throw new Error(`Chiến lược không hợp lệ: ${strategy}`);
    }
  };

  const fail = (order, now, reason) => {
    order.state = "FAILED";
    order.failReason = reason;
    order.endTime = now;
  };

  const assign = (order, cand, now) => {
    const tech = cand.tech;
    const travelSec = (cand.distanceKm / (options.speedKmh || scenario.cfg.speedKmh)) * 3600;
    order.state = "ASSIGNED";
    order.tech = tech;
    order.distanceKm = cand.distanceKm;
    order.waitSec = now - order.arrival; // từ lúc đặt đến lúc có người nhận
    order.etaMin = (order.waitSec + travelSec) / 60; // từ lúc đặt đến lúc kỹ thuật viên tới nơi
    order.skillMatch = tech.skills.has(order.serviceId);
    tech.busyUntil = now + travelSec + order.serviceMinutes * 60;
    tech.pos = order.location;
    tech.ordersToday += 1;
    // gửi đồng thời: thu hồi các lời mời còn lại của đơn này
    techs.forEach((t) => {
      if (t.holding === order.id) t.holding = null;
    });
  };

  // ---------- Vòng lặp sự kiện ----------
  while (queue.size > 0) {
    const ev = queue.pop();
    const { order } = ev;
    if (ev.type === "ARRIVAL") {
      order.state = "SEARCHING";
      dispatch(order, ev.time);
    } else if (ev.type === "RESPONSE") {
      if (ev.cand.tech.holding === order.id) ev.cand.tech.holding = null;
      if (order.state !== "SEARCHING") continue; // đơn đã có người nhận hoặc đã hủy
      order.pending -= 1;
      if (ev.accept) {
        assign(order, ev.cand, ev.time);
      } else {
        order.tried.add(ev.cand.tech.id);
        // tuần tự: mời người kế tiếp ngay; đồng thời: chờ hết các phản hồi rồi mới mở rộng
        if (order.pending === 0) dispatch(order, ev.time);
      }
    }
  }
  return { orders, techs };
};