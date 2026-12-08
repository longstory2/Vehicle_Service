// Tính các chỉ số đánh giá cho một lần chạy

const mean = (arr) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : NaN);
const std = (arr) => {
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((x) => (x - m) ** 2)));
};
const quantile = (arr, q) => {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

export const computeMetrics = ({ orders, techs }) => {
  const done = orders.filter((o) => o.state === "ASSIGNED");
  const online = techs.filter((t) => t.online);
  const loads = online.map((t) => t.ordersToday);
  return {
    orders: orders.length,
    matchedRate: done.length / orders.length, // tỉ lệ đơn có người nhận
    waitSec: mean(done.map((o) => o.waitSec)), // thời gian chờ có người nhận (giây)
    waitP90Sec: quantile(done.map((o) => o.waitSec), 0.9),
    distanceKm: mean(done.map((o) => o.distanceKm)), // quãng đường kỹ thuật viên đi
    etaMin: mean(done.map((o) => o.etaMin)), // từ lúc đặt đến lúc kỹ thuật viên tới
    quality: mean(done.map((o) => o.tech.quality)), // chất lượng thật (sao) của người được giao
    skillMatch: mean(done.map((o) => (o.skillMatch ? 1 : 0))), // tỉ lệ đúng kỹ năng
    candidates: mean(orders.filter((o) => o.firstCandidates).map((o) => o.firstCandidates)), // số ứng viên trung bình
    offersPerOrder: mean(orders.map((o) => o.offers)), // số lời mời gửi cho mỗi đơn
    loadCV: std(loads) / mean(loads), // hệ số biến thiên số đơn giữa các kỹ thuật viên (càng nhỏ càng đều)
  };
};