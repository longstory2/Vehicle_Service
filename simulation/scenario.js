// Sinh dữ liệu một ngày: kỹ thuật viên và danh sách đơn đến theo thời gian
// Cùng một seed thì mọi chiến lược nhận đúng cùng dữ liệu (so sánh công bằng)
import { createRng, uniform, exponential, normal, pick } from "./rng.js";
import { randomPoint } from "./geo.js";
import { SCENARIO, SERVICES } from "./config.js";

export const createScenario = (seed, overrides = {}) => {
  const cfg = { ...SCENARIO, ...overrides };
  const rng = createRng(seed);

  // ----- Kỹ thuật viên -----
  const technicians = [];
  for (let i = 0; i < cfg.technicians; i++) {
    const r = rng();
    const specialty = r < 0.5 ? "motorbike" : r < 0.8 ? "car" : "both";
    // Kỹ năng: mỗi dịch vụ thuộc chuyên môn có xác suất skillRate
    const skills = new Set(
      SERVICES.filter((s) => specialty === "both" || s.vehicleType === specialty)
        .filter(() => rng() < cfg.skillRate)
        .map((s) => s.id)
    );
    // Chất lượng thật (sao) và điểm đánh giá hệ thống đang biết
    const quality = Math.min(5, Math.max(2.5, normal(rng, 4.2, 0.5)));
    const isNew = rng() < cfg.newTechRate;
    technicians.push({
      id: i,
      specialty,
      skills,
      quality,
      ratingAvg: isNew ? null : Math.min(5, Math.max(1, quality + normal(rng, 0, 0.2))),
      radiusKm: pick(rng, [5, 7.5, 10]), // bán kính nhận việc tự khai báo
      acceptBase: uniform(rng, 0.75, 0.95), // mức sẵn sàng nhận đơn của từng người
      online: rng() < cfg.onlineRate,
      home: randomPoint(rng), // vị trí đầu ngày
    });
  }

  // ----- Đơn dịch vụ đến theo quá trình Poisson -----
  const orders = [];
  const meanGapSec = 3600 / cfg.ordersPerHour;
  let t = exponential(rng, meanGapSec);
  while (t < cfg.hours * 3600) {
    const vehicleType = rng() < cfg.motorbikeRate ? "motorbike" : "car";
    const service = pick(rng, SERVICES.filter((s) => s.vehicleType === vehicleType));
    orders.push({
      id: orders.length,
      arrival: t, // giây kể từ đầu ngày
      vehicleType,
      serviceId: service.id,
      serviceMinutes: service.minutes * uniform(rng, 0.8, 1.3), // thời gian làm thực tế
      location: randomPoint(rng),
    });
    t += exponential(rng, meanGapSec);
  }
  return { seed, cfg, technicians, orders };
};