import dayjs from "dayjs";
import { ORDER_STATUS as S, TRACKING_EVENT_LABEL } from "@/constants/order";
import { toDate } from "./time";

// MỌI điều kiện hiện nút của đơn đặt ở đây (giống getProductView Phase 2). Màn hình chỉ gọi hàm.

export const secondsUntil = (v) =>
  v ? Math.max(0, toDate(v).diff(dayjs(), "second")) : 0;

export const canPay = (o) =>
  o.status === S.PENDING_PAYMENT && secondsUntil(o.paymentDeadline) > 0;
export const canCancel = (o) => o.status === S.PAID; // API 65: chỉ khi kho chưa đóng gói
// Đổi địa chỉ giao (hướng A, như Shopee): trước khi kho đóng gói, mỗi đơn 1 lần (addressChangedAt = đã đổi)
export const canChangeAddress = (o) =>
  (o.status === S.PENDING_PAYMENT || o.status === S.PAID) &&
  !o.addressChangedAt;
export const canConfirm = (o) => o.status === S.DELIVERED; // [CHỜ BE] có cho SHIPPING không (câu 9)
export const canRate = (o) =>
  o.status === S.COMPLETED && o.serviceRating == null; // API 67
// Có vận đơn GHN → xem được hành trình từ lúc đóng gói xong (PACKED đã có mã, chờ GHN lấy): đang giao,
// đã giao, hoàn thành, và đơn bị huỷ do giao thất bại (vẫn có mã). BE trả /orders/{id}/tracking ở mọi trạng thái
export const canTrack = (o) =>
  !!o?.ghnTrackingCode &&
  [S.PACKED, S.SHIPPING, S.DELIVERED, S.COMPLETED, S.CANCELLED].includes(
    o.status,
  );

// Đơn huỷ có hoàn tiền (đã từng trả) — đơn huỷ vì hết hạn thanh toán thì không
export const wasRefunded = (o) =>
  o.status === S.CANCELLED && (o.refundAmount ?? 0) > 0;

// Phase 5 dùng: hạn trả hàng tính theo MỐC giao, không theo trạng thái.
// BE trả returnDeadline ở cả chi tiết lẫn danh sách đơn, tính theo cấu hình Admin (return_request_window_days)
// → luôn dùng nó. `days` chỉ là dự phòng cho dữ liệu cũ thiếu returnDeadline
export const returnDeadlineOf = (o, days = 3) =>
  o.returnDeadline
    ? toDate(o.returnDeadline)
    : o.deliveredAt
      ? toDate(o.deliveredAt).add(days, "day")
      : null;

// Chỉ số bước ĐÃ XONG cuối cùng trên ORDER_STEPS (bước kế = đang diễn ra). Đã huỷ → -1 (không vẽ thanh bước)
export const orderStepOf = (o) =>
  ({
    PENDING_PAYMENT: 0, // xong Đặt hàng → đang chờ Thanh toán
    PAID: 1, // xong Thanh toán → chờ Kho đóng gói
    PACKING: 1, // đang Kho đóng gói
    PACKED: 2, // xong đóng gói → chờ GHN tới lấy (bước Đang giao sắp diễn ra)
    SHIPPING: 2, // xong đóng gói → đang giao
    DELIVERED: 3, // đã giao tới nơi → chờ Hoàn thành
    COMPLETED: 4,
  })[o.status] ?? -1;

// "2 ngày 7 giờ" / "5 giờ" / "30 phút" — thời gian còn lại tới mốc (tự hoàn thành…)
export function formatTimeLeft(v) {
  const s = secondsUntil(v);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  if (d > 0) return h > 0 ? `${d} ngày ${h} giờ` : `${d} ngày`;
  if (h > 0) return `${h} giờ`;
  return `${Math.max(1, Math.floor(s / 60))} phút`;
}
// Link tra cứu công khai của GHN. TẮT vì BE dùng GHN sandbox: mã vận đơn sandbox / demo không tra được trên
// donhang.ghn.vn → bấm ra trang "không tìm thấy". Lên GHN thật thì bật lại (3 chỗ dùng: BR-11, BR-12, RT-02)
export const GHN_PUBLIC_TRACKING = false;
// [KIỂM TRA] trang tra cứu công khai của GHN (PHASE4_GUIDE câu 7)
export const ghnTrackingUrl = (code) =>
  `https://donhang.ghn.vn/?order_code=${encodeURIComponent(code)}`;

// "Hôm nay 08:15" / "Hôm qua 22:10" / "08/10 16:30" — thời điểm của mốc hành trình
// Chữ cho một mốc hành trình GHN (BR-11 chi tiết đơn, BR-12 theo dõi vận chuyển).
// Ưu tiên câu mô tả tiếng Việt GHN gửi (chi tiết hơn, vd "Tạo đơn hàng"). Mô tả chỉ là mã máy
// ("delivered", "ready_to_pick" — BE lưu nguyên mã khi GHN không gửi mô tả) hoặc trống → dịch theo bảng
const isRawCode = (s) => !s || /^[a-z_]+$/i.test(s.trim());
const labelOfCode = (s) =>
  s ? TRACKING_EVENT_LABEL[s.trim().toLowerCase()] : null;
export const trackingEventLabel = (e) => {
  const text = e.label ?? e.description;
  if (!isRawCode(text)) return text;
  return labelOfCode(e.status) ?? labelOfCode(text) ?? text ?? e.status;
};

export function formatEventTime(v) {
  const t = toDate(v);
  if (t.isSame(dayjs(), "day")) return `Hôm nay ${t.format("HH:mm")}`;
  if (t.isSame(dayjs().subtract(1, "day"), "day"))
    return `Hôm qua ${t.format("HH:mm")}`;
  return t.format("DD/MM HH:mm");
}
