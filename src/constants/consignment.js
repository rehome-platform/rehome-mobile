// [CHỜ BE — sửa / huỷ biên nhận, lead chốt 18/11] ConsignmentReceipt.status. BE chưa trả status →
// suy từ confirmedAt như cũ; VOIDED = đã huỷ (giữ làm chứng cứ), ReHome lập biên nhận mới thay
export const RECEIPT_STATUS = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  VOIDED: "VOIDED",
};

// Theo enum BE (đã đối chiếu entity 17/10): ConsignmentFormStatus, ProductStatus, EndOfTermChoice
export const FORM_STATUS = {
  DRAFT: "DRAFT", // nháp ("Lưu món" ở Ký gửi món mới), chưa chọn kho, chưa gửi duyệt
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  INSPECTING: "INSPECTING", // BE 51c2027: đã mang đồ tới, nhân viên đang kiểm định
  REJECTED: "REJECTED",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED",
};

// Form REJECTED bị loại ở bước nào (BE B49 · rejectStage): REVIEW = từ chối khi duyệt online,
// COUNTER = nhân viên trả đồ tại quầy (khách đã mang món tới). BE chưa trả field → coi như REVIEW
export const REJECT_STAGE = { REVIEW: "REVIEW", COUNTER: "COUNTER" };
export const isReturnedAtCounter = (form) =>
  form?.status === "REJECTED" && form?.rejectStage === REJECT_STAGE.COUNTER;

export const FORM_STATUS_LABEL = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  INSPECTING: "Đang kiểm định",
  REJECTED: "Bị từ chối",
  EXPIRED: "Hết hạn",
  CANCELLED: "Đã huỷ",
};

export const PRODUCT_STATUS = {
  ON_SALE: "ON_SALE",
  RESERVED: "RESERVED", // đã có đơn
  SOLD: "SOLD",
  WITHDRAWN: "WITHDRAWN",
  UNCLAIMED: "UNCLAIMED",
  DONATED: "DONATED",
  DESTROYED: "DESTROYED",
  RETURNED: "RETURNED", // BE 3e95bc6: người mua trả hàng hợp lệ / thất lạc, về kho chờ ReHome xử lý
  // Món hỏng, Member chọn "Đền 100%" (DegradedItemCaseServiceImpl.decide FULL_COMPENSATION) → món thuộc ReHome
  PLATFORM_OWNED: "PLATFORM_OWNED",
  // BE 11/11: hàng còn ở địa điểm ký gửi nhưng đã gỡ khỏi sàn, CHỜ MEMBER QUYẾT ĐỊNH — hết kỳ cuối (endOfTermDecision)
  // hoặc Moderator phát hiện xuống cấp lúc kiểm kho (degradedCase). Không phải "đã kết thúc"
  WAREHOUSE: "WAREHOUSE",
};

export const END_OF_TERM_DECISION = {
  TAKE_BACK: "TAKE_BACK",
  RE_CONSIGN: "RE_CONSIGN",
  UNCLAIMED: "UNCLAIMED",
};

// Thương lượng giá ký gửi lại (đặc tả 27/11, [CHỜ BE việc B4] field reConsignStatus… trên endOfTermDecision):
// chờ ReHome đề xuất → chờ bạn xác nhận (hạn 7 ngày) ⇄ bạn đề xuất giá khác → ReHome phản hồi …
// → đã xác nhận (lên sàn) | không đồng ý / quá hạn (chuyển sang nhận lại hàng miễn phí)
export const RECONSIGN_STATUS = {
  AWAITING_PRICE: "AWAITING_PRICE",
  PROPOSED: "PROPOSED",
  COUNTER_OFFERED: "COUNTER_OFFERED",
  CONFIRMED: "CONFIRMED",
  DECLINED: "DECLINED",
  EXPIRED: "EXPIRED",
};
// Phản hồi của ReHome cho giá bạn đề xuất — khớp enum BE ReConsignCounterResponseAction
export const RECONSIGN_RESPONSE = {
  ACCEPT: "ACCEPT",
  REPROPOSE: "REPROPOSE",
  KEEP: "KEEP",
};
export const RECONSIGN_LIMITS = {
  MIN_PRICE: 10000, // giá tối thiểu đăng bán
  NOTE_MAX: 300,
  MAX_COUNTER_ROUNDS: 2, // dự phòng — số thật lấy maxCounterRounds từ BE
  MODERATOR_RESPONSE_DAYS: 2,
};

// Trạng thái HIỂN THỊ (chỉ ở app), suy ra từ dữ liệu API bằng getProductView (làm ở nhánh sản phẩm)
export const PRODUCT_VIEW = {
  SELLING: "SELLING", // ON_SALE, chưa tới cuối kỳ
  HAS_ORDER: "HAS_ORDER", // RESERVED
  AWAITING_DECISION: "AWAITING_DECISION", // hết kỳ cuối, chưa chọn cách xử lý
  REPRICING: "REPRICING", // đã chọn RE_CONSIGN, chờ Moderator chốt giá
  PICKUP: "PICKUP", // đã chọn nhận lại, chờ Member đến kho lấy
  WITHDRAWING: "WITHDRAWING", // đã gửi yêu cầu rút hàng (Phase 5), chờ Member đến kho lấy
  DEGRADED_DECISION: "DEGRADED_DECISION", // hàng trả về bị hỏng, chờ Member chọn cách đền (Phase 5)
  ENDED: "ENDED", // SOLD / WITHDRAWN / UNCLAIMED / DONATED / DESTROYED / RETURNED / PLATFORM_OWNED
};

export const CONSIGN_LIMITS = {
  MAX_PENDING_FORMS: 5, // CHỈ cho consignmentApi.mock — bản thật Admin cấu hình (max_pending_forms_per_member), BE tự chặn
  MIN_PHOTOS: 1, // [GIẢ ĐỊNH]
  MAX_PHOTOS: 6, // theo KG-02 "2 / 6"
};
// Nhãn theo trạng thái hiển thị (PRODUCT_VIEW). ENDED dùng nhãn chi tiết theo PRODUCT_STATUS
export const PRODUCT_VIEW_LABEL = {
  SELLING: "Đang bán",
  HAS_ORDER: "Đã có đơn",
  AWAITING_DECISION: "Chờ cuối kỳ",
  REPRICING: "Chờ chốt giá",
  PICKUP: "Chờ nhận lại",
  WITHDRAWING: "Chờ đến địa điểm lấy",
  DEGRADED_DECISION: "Bị hỏng — cần bạn chọn",
};

export const PRODUCT_ENDED_LABEL = {
  SOLD: "Đã bán",
  WITHDRAWN: "Đã nhận lại",
  UNCLAIMED: "Vô thừa nhận",
  DONATED: "Đã quyên góp",
  DESTROYED: "Đã huỷ",
  RETURNED: "Bị trả lại",
  PLATFORM_OWNED: "Đã nhận đền 100%",
  WAREHOUSE: "Đã gỡ khỏi sàn", // chỉ khi BE chưa gắn quyết định / ca xuống cấp (dữ liệu lệch)
};

// Theo enum OrderStatus của BE — tiến trình đơn ở KG-09 "Đã có đơn"
export const ORDER_STEPS = [
  { value: "PAID", label: "Đã thanh toán" },
  { value: "PACKING", label: "Đã đóng gói" },
  { value: "SHIPPING", label: "Đang giao" },
  { value: "COMPLETED", label: "Hoàn thành" },
];
// BE tách PACKING (đang đóng gói) / PACKED (đóng xong, chờ GHN lấy) — cả hai cùng nấc "Đã đóng gói"
export const orderStepValue = (status) =>
  status === "PACKED" ? "PACKING" : status;
// "Đồ ký gửi của tôi": tab theo hành trình của MÓN (gộp yêu cầu ký gửi + sản phẩm)
export const CONSIGN_STAGE = {
  PENDING: "PENDING", // yêu cầu chờ ReHome duyệt
  BRING: "BRING", // đã duyệt / đang kiểm định / chờ xác nhận biên nhận → cần mang tới
  SELLING: "SELLING", // đang trên sàn, đã có đơn, đã xác nhận biên nhận chờ lên sàn
  HANDLING: "HANDLING", // đã gỡ khỏi sàn: chờ cuối kỳ, thương lượng giá, chờ nhận lại, đang rút, hàng hỏng chờ chọn
  SOLD: "SOLD", // đã bán
  ENDED: "ENDED", // bị từ chối, hết hạn, đã huỷ, đã rút, vô thừa nhận…
};
export const CONSIGN_STAGE_TABS = [
  { value: CONSIGN_STAGE.PENDING, label: "Chờ duyệt" },
  { value: CONSIGN_STAGE.BRING, label: "Mang tới" },
  { value: CONSIGN_STAGE.SELLING, label: "Đang bán" },
  { value: CONSIGN_STAGE.HANDLING, label: "Chờ xử lý" },
  { value: CONSIGN_STAGE.SOLD, label: "Đã bán" },
  { value: CONSIGN_STAGE.ENDED, label: "Kết thúc" },
];
