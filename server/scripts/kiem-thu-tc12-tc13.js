// Kiểm thử lại TC12 (kỹ thuật viên từ chối đơn) và TC13 (kỹ thuật viên không phản hồi trong 60 giây)
// với HAI kỹ thuật viên trực tuyến cùng lúc.
//
// Cách chạy (trong thư mục server, cần Node 18 trở lên):
//   node scripts/kiem-thu-tc12-tc13.js                      → chạy với server local (http://localhost:5000/api)
//   node scripts/kiem-thu-tc12-tc13.js https://.../api      → chạy với server đã triển khai (Render)
//
// Tài khoản mặc định là tài khoản mẫu do "npm run seed" tạo. Muốn dùng tài khoản khác thì đặt biến môi trường:
//   KHACH=... KHACH_PASS=... KTV_A=... KTV_B=... KTV_PASS=...
// Kết quả in ra màn hình và lưu vào file ket-qua-tc12-tc13.txt cùng thư mục chạy lệnh.

import fs from "node:fs";

const BASE = (process.argv[2] || "http://localhost:5000/api").replace(/\/$/, "");
const ACC = {
  khach: { account: process.env.KHACH || "khach@vehicle.vn", password: process.env.KHACH_PASS || "Khach@123" },
  ktvA: { account: process.env.KTV_A || "ktv.a@vehicle.vn", password: process.env.KTV_PASS || "Ktv@123" },
  ktvB: { account: process.env.KTV_B || "ktv.b@vehicle.vn", password: process.env.KTV_PASS || "Ktv@123" },
};
// Vị trí đơn thử (Quận 1); hai kỹ thuật viên được đặt cách đơn khoảng 1 km và 2 km về phía Bắc
const CENTER = { latitude: 10.776889, longitude: 106.700981 };
const TIMEOUT_S = 60; // thời gian chờ kỹ thuật viên phản hồi (TECHNICIAN_OFFER_TIMEOUT_MS)

// ----- Ghi log ra màn hình và file -----
const lines = [];
const log = (text = "") => {
  console.log(text);
  lines.push(text);
};
const results = []; // { tc, buoc, mongDoi, thucTe, dat }
const check = (tc, buoc, mongDoi, thucTe, dat, message = "") => {
  results.push({ tc, buoc, mongDoi, thucTe, dat });
  log(`  ${dat ? "ĐẠT " : "LỖI "} ${buoc}: mong đợi ${mongDoi}, thực tế ${thucTe}${!dat && message ? ` (${message})` : ""}`);
  return dat;
};

// ----- Gọi API, trả về { status, body } -----
const api = async (method, path, token, body) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null; // trả về không phải JSON (ví dụ trang lỗi của Render)
  }
  return { status: res.status, body: json };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Đăng nhập, dừng hẳn nếu không được (không có tài khoản thì không kiểm thử tiếp được)
const login = async (name, acc) => {
  const r = await api("POST", "/auth/login", null, acc);
  if (r.status !== 200) {
    log(`Không đăng nhập được ${name} (${acc.account}): HTTP ${r.status} ${r.body?.message || ""}`);
    log("Hãy chạy 'npm run seed' trên database này hoặc đặt biến môi trường KHACH, KTV_A, KTV_B.");
    process.exit(1);
  }
  const data = r.body.data || r.body;
  return { token: data.token, id: String(data._id || data.user?._id || data.id), name: data.fullName || data.user?.fullName };
};

// Kỹ thuật viên "mở app": bật nhận đơn và gửi vị trí (đồng thời đánh dấu đang trực tuyến)
const goOnline = async (tech, kmNorth) => {
  await api("PUT", "/technicians/availability", tech.token, { isAcceptingOrders: true });
  const r = await api("PUT", "/technicians/location", tech.token, {
    latitude: CENTER.latitude + kmNorth / 111, // 1 km ≈ 1/111 độ vĩ
    longitude: CENTER.longitude,
  });
  return r.status;
};

// Nội dung đơn thử: dịch vụ kiểm tra tại chỗ cho xe máy, ai cũng làm được
const orderBody = (note) => ({
  serviceDetails: {
    category: "Kiểm tra",
    serviceName: "Kiểm tra, chẩn đoán tại chỗ",
    vehicleType: "Xe máy",
    description: `Đơn kiểm thử ${note}, sẽ được hủy tự động`,
  },
  address: "Đơn kiểm thử tự động, Quận 1, TP.HCM",
  location: CENTER,
  estimatedPrice: 50000,
  paymentMethod: "cash",
});

// Lấy lượt mời cuối cùng của đơn (khách xem đơn)
const lastOffer = async (khach, orderId) => {
  const r = await api("GET", `/orders/${orderId}`, khach.token);
  const offers = r.body?.data?.offers || [];
  return offers.at(-1);
};

// Khách đặt đơn chọn kỹ thuật viên A; trả về mã đơn hoặc null
const createOrderFor = async (tc, khach, tech, note) => {
  const cand = await api("POST", "/orders/candidates", khach.token, orderBody(note));
  const list = (cand.body?.data || []).map((c) => c.fullName);
  log(`  Danh sách đề xuất: ${list.join(", ") || "(trống)"}`);
  const r = await api("POST", "/orders", khach.token, { ...orderBody(note), technicianId: tech.id });
  check(tc, "Khách đặt đơn chọn KTV A", "201", r.status, r.status === 201);
  return r.status === 201 ? r.body.data._id : null;
};

const main = async () => {
  log(`Kiểm thử TC12, TC13 trên ${BASE}`);
  log(`Thời điểm: ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`);
  log("");

  // Render gói miễn phí có thể đang ngủ → gọi health trước, chờ tối đa khoảng 90 giây
  for (let i = 0; i < 10; i++) {
    try {
      const h = await api("GET", "/health");
      if (h.status === 200) break;
    } catch {
      // chưa thức dậy
    }
    log("Đang chờ server khởi động...");
    await sleep(9000);
  }

  const khach = await login("khách hàng", ACC.khach);
  const A = await login("kỹ thuật viên A", ACC.ktvA);
  const B = await login("kỹ thuật viên B", ACC.ktvB);
  log(`Khách: ${khach.name}; KTV A: ${A.name}; KTV B: ${B.name}`);

  // Chuẩn bị: hai kỹ thuật viên cùng trực tuyến gần vị trí đơn
  log("");
  log("Chuẩn bị: hai kỹ thuật viên bật nhận đơn và gửi vị trí");
  let s0 = await goOnline(A, 1);
  check("Chuẩn bị", "KTV A gửi vị trí", "200", s0, s0 === 200);
  s0 = await goOnline(B, 2);
  check("Chuẩn bị", "KTV B gửi vị trí", "200", s0, s0 === 200);
  const cand = await api("POST", "/orders/candidates", khach.token, orderBody("chuẩn bị"));
  const ids = (cand.body?.data || []).map((c) => c.technicianId);
  const bothIn = ids.includes(A.id) && ids.includes(B.id);
  check("Chuẩn bị", "Cả A và B có trong top-5", "có", bothIn ? "có" : "không", bothIn);
  if (!bothIn) {
    log("A hoặc B không có trong danh sách đề xuất (có thể đang bận đơn khác hoặc bị khóa). Dừng kiểm thử.");
    return;
  }

  // ===== TC12: kỹ thuật viên từ chối đơn =====
  log("");
  log("TC12: Kỹ thuật viên từ chối đơn mới");
  let id = await createOrderFor("TC12", khach, A, "TC12");
  if (id) {
    let r = await api("PUT", `/orders/${id}/reject`, A.token);
    check("TC12", "KTV A từ chối", "200", r.status, r.status === 200, r.body?.message);
    const off = await lastOffer(khach, id);
    check("TC12", "Lượt mời của A trên đơn", "REJECTED", off?.response, off?.response === "REJECTED");
    r = await api("PUT", `/orders/${id}/accept`, A.token);
    check("TC12", "KTV A cố nhận lại sau khi từ chối", "409", r.status, r.status === 409, r.body?.message);
    r = await api("PUT", `/orders/${id}/select-technician`, khach.token, { technicianId: A.id });
    check("TC12", "Khách chọn lại chính A", "400", r.status, r.status === 400, r.body?.message);
    r = await api("PUT", `/orders/${id}/select-technician`, khach.token, { technicianId: B.id });
    check("TC12", "Khách chọn KTV B", "200", r.status, r.status === 200, r.body?.message);
    r = await api("PUT", `/orders/${id}/accept`, B.token);
    const st = r.body?.data?.status;
    check("TC12", "KTV B nhận đơn", "200, ACCEPTED", `${r.status}, ${st}`, r.status === 200 && st === "ACCEPTED", r.body?.message);
    r = await api("PUT", `/orders/${id}/cancel`, khach.token);
    log(`  (Dọn dẹp: khách hủy đơn thử → HTTP ${r.status})`);
  }

  // ===== TC13: kỹ thuật viên không phản hồi trong 60 giây =====
  log("");
  log("TC13: Kỹ thuật viên không phản hồi trong 60 giây");
  await goOnline(A, 1);
  await goOnline(B, 2);
  id = await createOrderFor("TC13", khach, A, "TC13");
  if (id) {
    let r = await api("PUT", `/orders/${id}/select-technician`, khach.token, { technicianId: B.id });
    check("TC13", "Khách chọn B khi A còn đang trong 60 giây", "409", r.status, r.status === 409, r.body?.message);
    log(`  Chờ ${TIMEOUT_S + 3} giây, KTV A không phản hồi...`);
    for (let s = TIMEOUT_S + 3; s > 0; s -= 10) {
      await sleep(Math.min(10, s) * 1000);
      // Giữ hai kỹ thuật viên "trực tuyến" như app đang gửi vị trí định kỳ
      await goOnline(A, 1);
      await goOnline(B, 2);
      process.stdout.write(`  còn ${Math.max(0, s - 10)} giây\r`);
    }
    log("");
    const off = await lastOffer(khach, id);
    check("TC13", "Lượt mời của A sau 60 giây", "EXPIRED", off?.response, off?.response === "EXPIRED");
    r = await api("PUT", `/orders/${id}/accept`, A.token);
    check("TC13", "KTV A nhận trễ", "409", r.status, r.status === 409, r.body?.message);
    r = await api("PUT", `/orders/${id}/select-technician`, khach.token, { technicianId: B.id });
    check("TC13", "Khách chọn KTV B", "200", r.status, r.status === 200, r.body?.message);
    r = await api("PUT", `/orders/${id}/accept`, B.token);
    const st = r.body?.data?.status;
    check("TC13", "KTV B nhận đơn", "200, ACCEPTED", `${r.status}, ${st}`, r.status === 200 && st === "ACCEPTED", r.body?.message);
    r = await api("PUT", `/orders/${id}/cancel`, khach.token);
    log(`  (Dọn dẹp: khách hủy đơn thử → HTTP ${r.status})`);
  }

  // ----- Tổng kết -----
  log("");
  for (const tc of ["TC12", "TC13"]) {
    const rows = results.filter((x) => x.tc === tc);
    const ok = rows.length > 0 && rows.every((x) => x.dat);
    log(`${tc}: ${ok ? "ĐẠT" : "CHƯA ĐẠT"} (${rows.filter((x) => x.dat).length}/${rows.length} bước)`);
  }
};

main()
  .catch((error) => log(`Lỗi khi chạy kiểm thử: ${error.message}`))
  .finally(() => fs.writeFileSync("ket-qua-tc12-tc13.txt", lines.join("\n"), "utf8"));
