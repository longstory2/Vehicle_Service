// Bộ sinh số ngẫu nhiên có seed (Mulberry32) để chạy lại được đúng kết quả

// Tạo hàm sinh số thực trong [0, 1) từ một seed nguyên
export const createRng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Gộp nhiều số nguyên thành một seed (dùng cho cặp đơn – kỹ thuật viên)
export const hashSeed = (...nums) => {
  let h = 2166136261;
  for (const n of nums) {
    h ^= n;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
};

// Số thực đều trong [min, max)
export const uniform = (rng, min, max) => min + (max - min) * rng();

// Phân phối mũ với trung bình mean (khoảng thời gian giữa hai đơn của quá trình Poisson)
export const exponential = (rng, mean) => -mean * Math.log(1 - rng());

// Phân phối chuẩn (Box–Muller)
export const normal = (rng, mean, sd) => {
  const u = 1 - rng();
  const v = rng();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

// Chọn ngẫu nhiên một phần tử
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];