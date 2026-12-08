// Chạy thí nghiệm và ghi kết quả ra thư mục results/
//   node run.js compare      : so sánh 5 chiến lược ở 3 mức nhu cầu
//   node run.js fleet        : so sánh theo quy mô đội kỹ thuật viên
//   node run.js sensitivity  : độ nhạy của trọng số SAW và thời gian chờ T
//   node run.js all          : chạy cả ba
import fs from "node:fs";
import { createScenario } from "./scenario.js";
import { runSimulation, STRATEGIES } from "./simulator.js";
import { computeMetrics } from "./metrics.js";

const REPLICATIONS = 30; // số ngày mô phỏng cho mỗi cấu hình (seed 1..30)
const DEMANDS = [8, 12, 18]; // đơn/giờ: thấp, trung bình, cao điểm
const METRICS = ["matchedRate", "waitSec", "waitP90Sec", "distanceKm", "etaMin", "quality", "skillMatch", "candidates", "offersPerOrder", "loadCV"];
const FLEETS = [25, 40, 60]; // quy mô đội kỹ thuật viên

fs.mkdirSync("results", { recursive: true });

// Trung bình và nửa độ rộng khoảng tin cậy 95% qua các lần lặp
const summarize = (rows, key) => {
  const xs = rows.map((r) => r[key]);
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
  return { mean: m, half: (1.96 * sd) / Math.sqrt(xs.length) };
};

// Chạy một cấu hình qua tất cả seed, trả về danh sách chỉ số từng lần
const replicate = (strategy, scenarioOverrides, simOptions) => {
  const rows = [];
  for (let seed = 1; seed <= REPLICATIONS; seed++) {
    const scenario = createScenario(seed, scenarioOverrides);
    rows.push({ seed, ...computeMetrics(runSimulation(scenario, strategy, simOptions)) });
  }
  return rows;
};

const writeCsv = (file, header, lines) => {
  fs.writeFileSync(file, [header.join(","), ...lines.map((l) => l.join(","))].join("\n"));
  console.log(`Đã ghi ${file}`);
};

// ---------- Thí nghiệm 1: so sánh chiến lược ----------
const compare = () => {
  const raw = [];
  const summary = [];
  for (const demand of DEMANDS) {
    console.log(`\n=== Nhu cầu ${demand} đơn/giờ ===`);
    for (const strategy of Object.keys(STRATEGIES)) {
      const rows = replicate(strategy, { ordersPerHour: demand });
      rows.forEach((r) => raw.push([demand, strategy, r.seed, ...METRICS.map((k) => r[k].toFixed(4))]));
      const s = METRICS.map((k) => summarize(rows, k));
      summary.push([demand, strategy, ...s.flatMap((x) => [x.mean.toFixed(4), x.half.toFixed(4)])]);
      console.log(
        STRATEGIES[strategy].padEnd(22),
        `nhận ${(100 * s[0].mean).toFixed(1)}%`,
        `chờ ${s[1].mean.toFixed(0)}±${s[1].half.toFixed(0)}s`,
        `đi ${s[3].mean.toFixed(2)}km`,
        `tới nơi ${s[4].mean.toFixed(1)}ph`,
        `sao ${s[5].mean.toFixed(2)}`,
        `đúng KN ${(100 * s[6].mean).toFixed(1)}%`,
        `lời mời ${s[8].mean.toFixed(2)}`,
        `CV ${s[9].mean.toFixed(2)}`
      );
    }
  }
  writeCsv("results/compare_raw.csv", ["demand", "strategy", "seed", ...METRICS], raw);
  writeCsv("results/compare_summary.csv", ["demand", "strategy", ...METRICS.flatMap((k) => [k, `${k}_ci95`])], summary);
};

// ---------- Thí nghiệm 1b: quy mô đội kỹ thuật viên (12 đơn/giờ) ----------
const fleet = () => {
  const lines = [];
  console.log("\n=== Quy mô đội kỹ thuật viên (12 đơn/giờ) ===");
  for (const n of FLEETS) {
    for (const strategy of Object.keys(STRATEGIES)) {
      const rows = replicate(strategy, { ordersPerHour: 12, technicians: n });
      const s = METRICS.map((k) => summarize(rows, k));
      lines.push([n, strategy, ...s.flatMap((x) => [x.mean.toFixed(4), x.half.toFixed(4)])]);
      console.log(`${n} KTV`.padEnd(8), STRATEGIES[strategy].padEnd(22), `nhận ${(100 * s[0].mean).toFixed(1)}%`, `đi ${s[3].mean.toFixed(2)}km`, `đúng KN ${(100 * s[6].mean).toFixed(1)}%`, `ứng viên ${s[7].mean.toFixed(1)}`);
    }
  }
  writeCsv("results/fleet.csv", ["technicians", "strategy", ...METRICS.flatMap((k) => [k, `${k}_ci95`])], lines);
};

// ---------- Thí nghiệm 2: độ nhạy trọng số và thời gian chờ ----------
const WEIGHT_SETS = {
  "Mặc định (0,4; 0,3; 0,2; 0,1)": { distance: 0.4, rating: 0.3, skill: 0.2, load: 0.1 },
  "Ưu tiên khoảng cách (0,7; 0,1; 0,1; 0,1)": { distance: 0.7, rating: 0.1, skill: 0.1, load: 0.1 },
  "Ưu tiên đánh giá (0,2; 0,5; 0,2; 0,1)": { distance: 0.2, rating: 0.5, skill: 0.2, load: 0.1 },
  "Ưu tiên kỹ năng (0,2; 0,2; 0,5; 0,1)": { distance: 0.2, rating: 0.2, skill: 0.5, load: 0.1 },
  "Ưu tiên chia đều (0,3; 0,2; 0,2; 0,3)": { distance: 0.3, rating: 0.2, skill: 0.2, load: 0.3 },
  "Bằng nhau (0,25 mỗi tiêu chí)": { distance: 0.25, rating: 0.25, skill: 0.25, load: 0.25 },
};
const TIMEOUTS = [30, 60, 90];

const sensitivity = () => {
  const lines = [];
  console.log("\n=== Độ nhạy trọng số (SAW top-5, 12 đơn/giờ, T = 60 giây) ===");
  for (const [name, weights] of Object.entries(WEIGHT_SETS)) {
    const rows = replicate("SAW_TOP5", { ordersPerHour: 12 }, { weights });
    const s = METRICS.map((k) => summarize(rows, k));
    lines.push(["weights", `"${name}"`, ...s.flatMap((x) => [x.mean.toFixed(4), x.half.toFixed(4)])]);
    console.log(name.padEnd(42), `chờ ${s[1].mean.toFixed(0)}s`, `đi ${s[3].mean.toFixed(2)}km`, `sao ${s[5].mean.toFixed(2)}`, `đúng KN ${(100 * s[6].mean).toFixed(1)}%`, `CV ${s[9].mean.toFixed(2)}`);
  }
  console.log("\n=== Độ nhạy thời gian chờ T (SAW top-5, 12 đơn/giờ) ===");
  for (const T of TIMEOUTS) {
    const rows = replicate("SAW_TOP5", { ordersPerHour: 12 }, { matching: { offerTimeoutSec: T } });
    const s = METRICS.map((k) => summarize(rows, k));
    lines.push(["timeout", T, ...s.flatMap((x) => [x.mean.toFixed(4), x.half.toFixed(4)])]);
    console.log(`T = ${T} giây`.padEnd(42), `nhận ${(100 * s[0].mean).toFixed(1)}%`, `chờ ${s[1].mean.toFixed(0)}s`, `P90 ${s[2].mean.toFixed(0)}s`, `lời mời ${s[8].mean.toFixed(2)}`);
  }
  writeCsv("results/sensitivity.csv", ["experiment", "setting", ...METRICS.flatMap((k) => [k, `${k}_ci95`])], lines);
};

// Đọc tham số dòng lệnh để chọn thí nghiệm cần chạy
const mode = process.argv[2] || "all";
if (mode === "compare" || mode === "all") compare();
if (mode === "fleet" || mode === "all") fleet();
if (mode === "sensitivity" || mode === "all") sensitivity();