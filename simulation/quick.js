// Chạy thử 1 ngày (seed 1) với cả 5 chiến lược để kiểm tra nhanh
import { createScenario } from "./scenario.js";
import { runSimulation, STRATEGIES } from "./simulator.js";
import { computeMetrics } from "./metrics.js";

const scenario = createScenario(1);
for (const key of Object.keys(STRATEGIES)) {
  const m = computeMetrics(runSimulation(scenario, key));
  console.log(key.padEnd(10), `nhận ${(100 * m.matchedRate).toFixed(1)}%`, `chờ ${m.waitSec.toFixed(0)}s`, `đi ${m.distanceKm.toFixed(2)}km`, `đúng KN ${(100 * m.skillMatch).toFixed(1)}%`);
}