import { StatusChip } from "@/components/ui/StatusChip";
import {
  FORM_STATUS,
  FORM_STATUS_LABEL,
  isReturnedAtCounter,
} from "@/constants/consignment";

// Trạng thái yêu cầu ký gửi. Đã duyệt = CẦN BẠN mang đồ tới → warning; ReHome đang duyệt / kiểm định → info
const TONE = {
  [FORM_STATUS.PENDING]: "info",
  [FORM_STATUS.APPROVED]: "warning",
  [FORM_STATUS.INSPECTING]: "info",
  [FORM_STATUS.REJECTED]: "danger",
  [FORM_STATUS.EXPIRED]: "neutral",
  [FORM_STATUS.CANCELLED]: "neutral",
};

// form: BE giữ INSPECTING cả sau khi lập biên nhận → có biên nhận chưa xác nhận thì hiện "Chờ xác nhận biên nhận"
// (CẦN BẠN làm → warning) thay vì "Đang kiểm định"
export function StatusBadge({ form }) {
  // Đã xác nhận biên nhận, ReHome chưa nhập kho (useMyConsignItems gắn cờ) → chưa có sản phẩm trên sàn
  if (form.awaitingListing)
    return <StatusChip label="Chờ lên sàn" tone="info" />;
  // Màn chi tiết đã tìm được sản phẩm sinh ra từ yêu cầu này → đã nhập kho, đang trên sàn
  if (form.listedProduct)
    return <StatusChip label="Đã lên sàn" tone="success" />;
  if (form.receiptId && !form.receiptConfirmed)
    return <StatusChip label="Chờ xác nhận biên nhận" tone="warning" />;
  if (form.receiptConfirmed)
    return <StatusChip label="Đã nhận hàng" tone="success" />;
  // Trả đồ tại quầy: khách đã mang tới, nhân viên trả lại ngay → không phải "bị từ chối" lúc duyệt online
  if (isReturnedAtCounter(form))
    return <StatusChip label="Trả lại tại quầy" tone="neutral" />;
  return (
    <StatusChip
      label={FORM_STATUS_LABEL[form.status] ?? form.status}
      tone={TONE[form.status]}
    />
  );
}
