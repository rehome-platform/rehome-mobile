import dayjs from "dayjs";
import { PRODUCT_VIEW } from "@/constants/consignment";
import {
  commissionRates,
  getProductView,
  productTiming,
} from "@/utils/consignment";

// MỌI điều kiện / con số xem trước của rút hàng đặt ở đây. Màn hình chỉ gọi hàm.

// KG-09 nút "Rút hàng về": chỉ khi đang bán bình thường (không có đơn, không cuối kỳ, chưa có yêu cầu rút)
export const canWithdraw = (p) => getProductView(p) === PRODUCT_VIEW.SELLING;

// Cửa sổ miễn phí: termStartedAt (đầu kỳ đang chạy) + freeWithdrawalWindowDays (biên nhận)
export function freeWindowOf(p, now = dayjs()) {
  const windowDays = p.freeWithdrawalWindowDays ?? 0;
  const start = dayjs(p.termStartedAt);
  const endsAt = start.add(windowDays, "day");
  const isFree = now.isBefore(endsAt);
  return {
    isFree,
    endsAt,
    windowDays,
    dayOfTerm: now.startOf("day").diff(start.startOf("day"), "day") + 1, // "ngày 4 của kỳ 2"
    daysLeft: isFree
      ? Math.max(1, Math.ceil(endsAt.diff(now, "day", true)))
      : 0,
  };
}

// Chỉ để XEM TRƯỚC — số phí thật là feeCharged BE trả ở API 90
export const estimateFee = (p) =>
  freeWindowOf(p).isFree ? 0 : (p.withdrawalFee ?? 0);

// KG-13 "Có thể chờ để khỏi mất phí" — chỉ khi còn kỳ sau
export function nextFreeWindow(p) {
  const t = productTiming(p);
  if (t.isLastTerm) return null;
  return {
    term: p.currentTerm + 1,
    startsAt: dayjs(p.endOfTermDeadline),
    daysLeft: t.termDaysLeft,
    nextRate: commissionRates(p)[p.currentTerm], // hoa hồng kỳ sau
  };
}
// ---------- Hàng xuống cấp (KG-16) ----------
// Đền đủ = compensationAmount; nhận lại hàng = compensationAmount × tỷ lệ biên nhận, làm tròn xuống đồng
export const degradedAmount = (c, fullChoice) =>
  fullChoice
    ? c.compensationAmount
    : Math.floor(c.compensationAmount * (c.degradedCompensationRate ?? 0));

// Tiền đền 100% = giá bán − hoa hồng. BE trả basePrice + commissionRate [CHỜ BE B56] thì dùng luôn; chưa có thì
// thử giá + hoa hồng kỳ hiện tại của món (productPrice / productCommissionRate) và CHỈ dùng khi khớp đúng
// compensationAmount (lệch ≤ 1 đ) — không khớp (vd giá đã đổi) thì null, màn chỉ hiện số BE trả
export function compensationBasis(c) {
  if (!c) return null;
  if (c.basePrice != null && c.commissionRate != null)
    return { price: Number(c.basePrice), rate: Number(c.commissionRate) };
  const price = Number(c.productPrice);
  const rate = c.productCommissionRate;
  if (!price || rate == null) return null;
  return Math.abs(price - price * rate - c.compensationAmount) <= 1
    ? { price, rate }
    : null;
}
