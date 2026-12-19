import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Typography,
  Paper,
  Grid,
  Slider,
  TextField,
  InputAdornment,
  Button,
  Chip,
  Alert,
  Snackbar,
  MenuItem,
  FormControlLabel,
  Switch,
  CircularProgress,
  Divider,
} from "@mui/material";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import SaveIcon from "@mui/icons-material/SaveOutlined";
import BalanceIcon from "@mui/icons-material/BalanceOutlined";
import adminApi from "../api/adminApi";
import PageHeader from "../components/PageHeader";
import { RankingTable } from "../components/CandidateRanking";
import useConfirm from "../hooks/useConfirm";
import { ORDER_STATUS, formatDateTime, shortOrderId } from "../utils/orderFormat";

// Bốn tiêu chí SAW: tên hiển thị và giải thích ngắn
const WEIGHTS = [
  { key: "distance", label: "Khoảng cách", hint: "Càng gần khách điểm càng cao" },
  { key: "rating", label: "Đánh giá", hint: "Điểm sao trung bình khách chấm" },
  { key: "skill", label: "Kỹ năng", hint: "Có kỹ năng làm dịch vụ khách đặt" },
  { key: "load", label: "Khối lượng việc", hint: "Càng ít đơn trong ngày điểm càng cao" },
];

// Các tham số số còn lại: tên, đơn vị, bước nhảy, giới hạn (khớp kiểm tra ở server/src/services/matchingConfig.js)
const NUMBERS = [
  { key: "initialRadiusKm", label: "Bán kính ban đầu", unit: "km", step: 0.5, min: 1, max: 30 },
  { key: "radiusStepKm", label: "Bước mở rộng", unit: "km", step: 0.5, min: 0.5, max: 10 },
  { key: "maxRadiusKm", label: "Bán kính tối đa", unit: "km", step: 0.5, min: 1, max: 50 },
  { key: "maxOrdersPerShift", label: "Số đơn tối đa/ngày", unit: "đơn", step: 1, min: 1, max: 30, integer: true },
  { key: "topK", label: "Số KTV đề xuất", unit: "người", step: 1, min: 1, max: 10, integer: true },
  { key: "offerTimeoutSeconds", label: "Thời gian chờ", unit: "giây", step: 5, min: 30, max: 300, integer: true },
];

// 0.4 → "0,40"
const formatWeight = (value) => Number(value).toFixed(2).replace(".", ",");

// Chỉ giữ các trường gửi lên server (bỏ onlineWindowMs là tham số cố định)
const pickEditable = (config) => ({
  weights: { ...config.weights },
  ...Object.fromEntries(NUMBERS.map((n) => [n.key, config[n.key]])),
});

// Danh sách bán kính sẽ thử, ví dụ "5 → 7,5 → 10 km" (cùng cách tính với radiusSteps ở server)
const radiusPath = (cfg) => {
  const { initialRadiusKm: start, radiusStepKm: step, maxRadiusKm: max } = cfg;
  if (!(start > 0 && step > 0 && max >= start)) return "";
  const steps = [];
  for (let r = start; r < max - 1e-9 && steps.length < 12; r += step) steps.push(r);
  steps.push(max);
  return `${steps.map((r) => String(Math.round(r * 100) / 100).replace(".", ",")).join(" → ")} km`;
};

export default function MatchingConfig() {
  const confirm = useConfirm();
  const [saved, setSaved] = useState(null); // { config, updatedAt, updatedBy, defaults } từ server
  const [draft, setDraft] = useState(null); // cấu hình đang chỉnh trên form
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // Xem thử: chọn một đơn, xếp hạng bằng cấu hình nháp
  const [orders, setOrders] = useState([]);
  const [orderId, setOrderId] = useState("");
  const [showAll, setShowAll] = useState(true);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState("");

  // Tải cấu hình đang dùng + 20 đơn gần nhất để chọn xem thử
  useEffect(() => {
    adminApi
      .getMatchingConfig()
      .then((res) => {
        setSaved(res.data.data);
        setDraft(pickEditable(res.data.data.config));
      })
      .catch((err) => setLoadError(err.response?.data?.message || "Không tải được cấu hình. Kiểm tra server đã chạy chưa."));
    adminApi
      .getOrders({ limit: 20 })
      .then((res) => {
        const items = res.data.data.items || [];
        setOrders(items);
        // Mặc định chọn đơn gần nhất chưa bị hủy (nếu có)
        const first = items.find((o) => o.status !== "CANCELLED") || items[0];
        if (first) setOrderId(first._id);
      })
      .catch(() => setOrders([]));
  }, []);

  // Tổng trọng số và các lỗi nhập liệu (kiểm tra ngay trên form, server kiểm tra lại khi lưu)
  const weightSum = draft ? WEIGHTS.reduce((total, w) => total + Number(draft.weights[w.key] || 0), 0) : 0;
  const sumOk = Math.abs(weightSum - 1) <= 0.001;
  const fieldErrors = useMemo(() => {
    if (!draft) return {};
    const errors = {};
    for (const n of NUMBERS) {
      const v = Number(draft[n.key]);
      if (!Number.isFinite(v) || v < n.min || v > n.max) errors[n.key] = `Từ ${n.min} đến ${n.max}`;
      else if (n.integer && !Number.isInteger(v)) errors[n.key] = "Phải là số nguyên";
    }
    if (!errors.initialRadiusKm && !errors.maxRadiusKm && Number(draft.initialRadiusKm) > Number(draft.maxRadiusKm)) {
      errors.maxRadiusKm = "Không nhỏ hơn bán kính ban đầu";
    }
    return errors;
  }, [draft]);
  const formOk = sumOk && Object.keys(fieldErrors).length === 0;
  const changed = saved && draft && JSON.stringify(pickEditable(saved.config)) !== JSON.stringify(draft);

  // Xếp hạng thử mỗi khi đổi cấu hình nháp, đơn hoặc công tắc (đợi 400 ms sau lần chỉnh cuối)
  const runPreview = useCallback(async () => {
    if (!orderId || !draft || !formOk) return;
    try {
      const res = await adminApi.previewMatching(orderId, draft, showAll);
      setPreview(res.data.data);
      setPreviewError("");
    } catch (err) {
      setPreviewError(err.response?.data?.message || "Không xếp hạng thử được");
    }
  }, [orderId, draft, showAll, formOk]);
  useEffect(() => {
    const timer = setTimeout(runPreview, 400);
    return () => clearTimeout(timer);
  }, [runPreview]);

  const setWeight = (key, value) => setDraft((d) => ({ ...d, weights: { ...d.weights, [key]: value } }));
  const setNumber = (key, value) => setDraft((d) => ({ ...d, [key]: value === "" ? "" : Number(value) }));

  // Chia lại bốn trọng số theo tỉ lệ để tổng bằng 1
  const normalize = () => {
    if (weightSum <= 0) return;
    const next = {};
    WEIGHTS.forEach((w) => {
      next[w.key] = Math.round((draft.weights[w.key] / weightSum) * 100) / 100;
    });
    // Làm tròn có thể lệch 0,01 → bù vào trọng số khoảng cách
    const rest = 1 - WEIGHTS.reduce((t, w) => t + next[w.key], 0);
    next.distance = Math.round((next.distance + rest) * 100) / 100;
    setDraft((d) => ({ ...d, weights: next }));
  };

  // Lưu cấu hình: hỏi xác nhận trước vì ảnh hưởng ngay tới các đơn khách đặt sau đó
  const handleSave = async () => {
    const ok = await confirm({
      title: "Lưu cấu hình ghép cặp?",
      message: "Các đơn khách đặt từ bây giờ sẽ được xếp hạng kỹ thuật viên theo cấu hình mới.",
      confirmText: "Lưu cấu hình",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const res = await adminApi.updateMatchingConfig(draft);
      setSaved(res.data.data);
      setDraft(pickEditable(res.data.data.config));
      setToast({ message: res.data.message, severity: "success" });
    } catch (err) {
      setToast({ message: err.response?.data?.message || "Không lưu được cấu hình", severity: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (loadError) return <Alert severity="error">{loadError}</Alert>;
  if (!draft) return <CircularProgress />;

  return (
    <Box>
      <PageHeader
        title="Cấu hình ghép cặp"
        subtitle={
          saved.updatedAt
            ? `Sửa lần cuối ${formatDateTime(saved.updatedAt)} bởi ${saved.updatedBy?.fullName || "quản trị viên"}`
            : "Đang dùng giá trị mặc định theo thiết kế"
        }
        action={
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<RestartAltIcon />}
              onClick={() => setDraft(pickEditable(saved.defaults))}
            >
              Khôi phục mặc định
            </Button>
            <Button variant="contained" startIcon={<SaveIcon />} disabled={!formOk || !changed || saving} onClick={handleSave}>
              Lưu cấu hình
            </Button>
          </Box>
        }
      />

      <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
        {/* ----- Trọng số SAW ----- */}
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper sx={{ p: 2.5, height: "100%" }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
              <Typography variant="subtitle1">Trọng số SAW</Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                {/* Có chữ, không chỉ dựa vào màu */}
                <Chip
                  size="small"
                  color={sumOk ? "success" : "error"}
                  label={`Tổng = ${formatWeight(weightSum)}${sumOk ? "" : " (cần bằng 1)"}`}
                />
                <Button size="small" startIcon={<BalanceIcon />} disabled={sumOk || weightSum <= 0} onClick={normalize}>
                  Chuẩn hóa
                </Button>
              </Box>
            </Box>
            <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
              Score = w₁·S khoảng cách + w₂·S đánh giá + w₃·S kỹ năng + w₄·S khối lượng, mỗi S từ 0 đến 1
            </Typography>
            {WEIGHTS.map((w) => (
              <Box key={w.key} sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1 }}>
                <Box sx={{ width: 210, flexShrink: 0 }}>
                  <Typography sx={{ fontWeight: 500 }}>{w.label}</Typography>
                  <Typography variant="body2" sx={{ color: "text.secondary", fontSize: 12 }}>
                    {w.hint}
                  </Typography>
                </Box>
                <Slider
                  value={Number(draft.weights[w.key])}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(_e, v) => setWeight(w.key, v)}
                  aria-label={`Trọng số ${w.label}`}
                />
                <Typography sx={{ width: 44, textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                  {formatWeight(draft.weights[w.key])}
                </Typography>
              </Box>
            ))}
          </Paper>
        </Grid>

        {/* ----- Bán kính và giới hạn ----- */}
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper sx={{ p: 2.5, height: "100%" }}>
            <Typography variant="subtitle1" sx={{ mb: 2 }}>
              Bán kính, giới hạn và thời gian chờ
            </Typography>
            <Grid container spacing={2}>
              {NUMBERS.map((n) => (
                // Ba ô một hàng: hàng trên là bán kính, hàng dưới là giới hạn và thời gian chờ
                <Grid key={n.key} size={4}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label={n.label}
                    value={draft[n.key]}
                    onChange={(e) => setNumber(n.key, e.target.value)}
                    error={Boolean(fieldErrors[n.key])}
                    helperText={fieldErrors[n.key] || " "}
                    slotProps={{
                      htmlInput: { step: n.step, min: n.min, max: n.max },
                      input: { endAdornment: <InputAdornment position="end">{n.unit}</InputAdornment> },
                    }}
                  />
                </Grid>
              ))}
            </Grid>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Thứ tự tìm: {radiusPath(draft) || "chưa hợp lệ"}. Kỹ thuật viên nhận tối đa {draft.maxOrdersPerShift} đơn mỗi
              ngày, khách thấy {draft.topK} người đứng đầu, mỗi lời mời chờ {draft.offerTimeoutSeconds} giây.
            </Typography>
            <Divider sx={{ my: 1.5 }} />
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Thời gian chờ mới áp dụng cho lời mời gửi sau khi lưu; lời mời đang chờ giữ nguyên hạn cũ. Ứng dụng kỹ thuật
              viên đếm ngược theo hạn server gửi về.
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* ----- Xem thử trên một đơn ----- */}
      <Paper sx={{ p: 2.5 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, mb: 2, flexWrap: "wrap" }}>
          <Box>
            <Typography variant="subtitle1">Xem thử xếp hạng</Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Dùng cấu hình đang chỉnh (chưa lưu) để xếp hạng kỹ thuật viên cho một đơn. Dòng mờ là người ngoài danh sách
              khách được thấy.
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <TextField
              select
              size="small"
              label="Đơn"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              sx={{ minWidth: 300 }}
            >
              {orders.map((o) => (
                <MenuItem key={o._id} value={o._id}>
                  {shortOrderId(o._id)} · {o.serviceDetails?.serviceName || "Dịch vụ"} · {ORDER_STATUS[o.status]?.label || o.status}
                </MenuItem>
              ))}
            </TextField>
            <FormControlLabel
              label="Gồm cả người đang offline"
              control={<Switch size="small" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />}
            />
          </Box>
        </Box>

        {!formOk && <Alert severity="warning">Sửa các giá trị chưa hợp lệ ở trên để xem thử.</Alert>}
        {formOk && previewError && <Alert severity="error">{previewError}</Alert>}
        {formOk && !previewError && preview && preview.candidates.length === 0 && (
          <Alert severity="info">Không có kỹ thuật viên phù hợp trong bán kính {preview.maxRadiusKm} km.</Alert>
        )}
        {formOk && !previewError && preview && preview.candidates.length > 0 && (
          <>
            <Typography variant="body2" sx={{ color: "text.secondary", mb: 1 }}>
              Tìm thấy ở bán kính {String(preview.radiusKm).replace(".", ",")} km, khách thấy {Math.min(preview.topK, preview.candidates.length)} người
              đầu
            </Typography>
            <RankingTable candidates={preview.candidates} topK={preview.topK} />
          </>
        )}
      </Paper>

      {/* Thông báo góc phải dưới sau khi lưu */}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>
            {toast.message}
          </Alert>
        ) : (
          <span />
        )}
      </Snackbar>
    </Box>
  );
}
