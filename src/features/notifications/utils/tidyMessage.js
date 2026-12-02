import dayjs from "dayjs";
import { formatVnd } from "@/utils/money";

// Một số thông báo của BE ghi ngày giờ / tiền dạng máy (thông báo cũ vẫn còn dù BE đã sửa) → đổi sang dạng đọc được:
// "2026-12-31T08:29:11.745217010Z" → "15:29 31/12/2026" (giờ máy) · "200000.00đ" → "200.000 đ".
// "đến kho" → "đến điểm ký gửi" (giữ "nhập kho", "lưu kho"). ": lý do: " → ". Lý do: ".
// Tiền đã có dấu chấm ("200.000đ") giữ nguyên
const ISO_TIME = /(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d+)?Z/g;
const RAW_MONEY = /(^|[^\d.])(\d{4,})(?:\.\d{1,2})?\s?đ(?![A-Za-zÀ-ỹ])/g;

const AT_WAREHOUSE = /(đến|tới|tại) kho(?![A-Za-zÀ-ỹ])/g;

export const tidyMessage = (text) =>
  (text ?? "")
    .replace(ISO_TIME, (_, t) => dayjs(`${t}Z`).format("HH:mm DD/MM/YYYY"))
    .replace(RAW_MONEY, (_, pre, n) => pre + formatVnd(Number(n)))
    .replace(/Kho ReHome/g, "Điểm ký gửi ReHome")
    .replace(AT_WAREHOUSE, "$1 điểm ký gửi")
    // BE ghép "…Áo len Mango: lý do: Ảnh mờ…" (2 dấu hai chấm) → "…Áo len Mango. Lý do: Ảnh mờ…"
    .replace(/:\s*lý do:\s*/g, ". Lý do: ");
