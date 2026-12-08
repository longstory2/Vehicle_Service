// Chấm điểm SAW giống hàm rankTechnicians trên server
import { MATCHING } from "./config.js";

// candidate: { tech, distanceKm }, radiusKm: bán kính tìm hiện tại
export const sawScore = (candidate, order, radiusKm, weights = MATCHING.weights) => {
  const { tech, distanceKm } = candidate;
  const sDistance = 1 - distanceKm / radiusKm; // càng gần càng cao
  const sRating = tech.ratingAvg == null ? 0.5 : (tech.ratingAvg - 1) / 4; // chưa có đánh giá → 0,5
  const sSkill = tech.skills.has(order.serviceId) ? 1 : 0; // có kỹ năng dịch vụ của đơn
  const sLoad = Math.max(0, 1 - tech.ordersToday / MATCHING.maxOrdersPerShift); // càng ít đơn càng cao
  return (
    weights.distance * sDistance + weights.rating * sRating + weights.skill * sSkill + weights.load * sLoad
  );
};