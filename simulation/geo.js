// Tính khoảng cách và sinh vị trí ngẫu nhiên trong khu vực mô phỏng
import { uniform } from "./rng.js";

const R_EARTH_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

// Công thức Haversine: khoảng cách (km) giữa hai điểm {lat, lng}
export const haversineKm = (a, b) => {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.sqrt(h));
};

// Khung nội thành TP. Hồ Chí Minh (khoảng 14 km x 14 km quanh Quận 1)
export const AREA = { latMin: 10.71, latMax: 10.84, lngMin: 106.63, lngMax: 106.76 };

// Điểm ngẫu nhiên phân bố đều trong khung
export const randomPoint = (rng) => ({
  lat: uniform(rng, AREA.latMin, AREA.latMax),
  lng: uniform(rng, AREA.lngMin, AREA.lngMax),
});