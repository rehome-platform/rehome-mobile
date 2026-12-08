import { api, unwrap } from "@/lib/api/client";
import { consignmentApi } from "@/features/consignment/api/consignmentApi";

// API 93–95 (BE DegradedItemCaseController). Đổi dữ liệu BE về hình dạng màn hình đang dùng (giống mock).
// Chi tiết có sẵn: tỷ lệ đền khi nhận lại hàng, ngày nhận hàng về, hạn chọn, hạn đến lấy lại món, số tiền đã
// cộng (paidAmount), thời điểm chọn, cờ "hệ thống tự chọn" (autoDecided)
const toCase = (c, rate) => ({
  ...c,
  choice: c.decision ?? null,
  damagePhotoUrls: c.photos ?? [],
  description: [c.reason, c.moderatorNote].filter(Boolean).join(". "),
  compensationAmount: Number(c.compensationAmount ?? 0),
  degradedCompensationRate: c.degradedCompensationRate ?? rate ?? null,
  paidAmount: c.paidAmount != null ? Number(c.paidAmount) : null,
  receivedAt: c.receivedAt ?? null,
  pickupDeadline: c.pickupDeadline ?? null,
  autoDecided: !!c.autoDecided,
});

// Tỷ lệ đền khi nhận lại hàng nằm trên biên nhận của món: sản phẩm (receiptId) → biên nhận
async function compensationRateOf(product) {
  try {
    if (!product?.receiptId) return null;
    const receipt = await consignmentApi.getReceipt(product.receiptId);
    return receipt.degradedCompensationRate ?? null;
  } catch {
    return null;
  }
}

// API 94. Chi tiết ca không có điểm ký gửi → lấy tên từ sản phẩm của mình (/products/mine/{id}).
// BE đã trả tỷ lệ đền; chỉ khi thiếu (dữ liệu cũ) mới đọc từ biên nhận của món
export async function getDegradedCase(id) {
  const c = unwrap(await api.get(`/degraded-item-cases/${id}`));
  const product = await consignmentApi
    .getProduct(c.productId)
    .catch(() => null);
  const rate =
    c.degradedCompensationRate == null
      ? await compensationRateOf(product)
      : null;
  return {
    ...toCase(c, rate),
    warehouseName: c.warehouseName ?? product?.warehouseName ?? null,
    // Giá + hoa hồng kỳ hiện tại của món → giải thích tiền đền 100% (compensationBasis)
    productPrice: product?.currentPrice ?? null,
    productTerm: product?.currentTerm ?? null,
    productCommissionRate:
      product?.[`commissionRateTerm${product?.currentTerm}`] ?? null,
  };
}

// Các ca của mình (dải nhắc tab Ký gửi). BE trả mảng, lọc ?status=PENDING_DECISION
export async function getMyDegradedCases({ status } = {}) {
  const data = unwrap(
    await api.get("/degraded-item-cases", { params: status ? { status } : {} }),
  );
  return (data?.content ?? data ?? []).map((c) => toCase(c));
}

// API 95 → { id, productId, choice, compensationAmount, paidAmount, decidedAt }
export async function decideDegradedCase(id, choice) {
  return unwrap(
    await api.post(`/degraded-item-cases/${id}/decide`, { choice }),
  );
}
