import { api, unwrap } from "@/lib/api/client";
import { tidyMessage } from "../utils/tidyMessage";
import { NOTIFICATION_TYPE as N } from "@/constants/notification";

// Thông báo thật (API 114–116) cho Member và Tổ chức. Cùng hình dạng với notificationApi.mock.js.
// BE trả { id, type, title, message, isRead, targetType, targetId, warehouseId, createdAt }.
// Thông báo cũ chưa có tiêu đề → lấy theo loại

const TITLE = {
  [N.ORDER_UPDATE]: "Cập nhật đơn hàng",
  [N.WALLET_EVENT]: "Ví ReHome",
  [N.TERM_EXPIRY]: "Sắp hết hạn",
  [N.VERIFICATION_RESULT]: "Kết quả xét duyệt",
  [N.QUEUE_TASK]: "Việc cần xử lý",
  [N.DONATION_RECORDED]: "Có lượt quyên góp mới",
  [N.COMMENT_REPLIED]: "Có người trả lời bình luận của bạn",
  [N.POST_COMMENTED]: "Bài viết có bình luận mới",
  [N.FOLLOWED_ORG_CAMPAIGN]: "Tổ chức bạn theo dõi mở chiến dịch mới",
  [N.FOLLOWED_ORG_POST]: "Tổ chức bạn theo dõi có bài viết mới",
};

// Thông báo "có bài viết mới" (CommunityPostServiceImpl, POST_NOTIFICATION_BODY_LENGTH = 80):
// - BE mới (03aedc8, 09/12): notificationPreview đã gộp dòng thành " · ", cắt theo từ, thêm "…" → giữ nguyên.
//   Dấu hiệu: không còn ký tự xuống dòng (bài dài đúng 80 ký tự thì BE trả nguyên, không có "…").
// - Thông báo cũ (substring 80 ký tự): cắt giữa chữ, không "…", còn dòng trống ("…\n\nChiến") → app tự làm gọn
const POST_EXCERPT_LENGTH = 80;
const postExcerpt = (text) => {
  const raw = text ?? "";
  const oneLine = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" · ");
  // Bản BE mới (không còn xuống dòng) hoặc bài ngắn không bị cắt → giữ nguyên, không cắt thêm chữ
  if (!/\n/.test(raw) || raw.length < POST_EXCERPT_LENGTH) return oneLine;
  const cut = oneLine.replace(/\s*\S*$/, ""); // bỏ chữ cuối có thể bị cắt dở
  return `${(cut || oneLine).replace(/[\s·,:;-]+$/, "")}…`;
};

const toNotification = (n) => ({
  id: n.id,
  type: n.type,
  title: n.title || TITLE[n.type] || "Thông báo",
  body:
    n.type === N.FOLLOWED_ORG_POST
      ? postExcerpt(tidyMessage(n.message))
      : tidyMessage(n.message),
  isRead: !!n.isRead,
  createdAt: n.createdAt,
  targetType: n.targetType ?? null,
  targetId: n.targetId ?? null,
  warehouseId: n.warehouseId ?? null,
});

// GET /notifications — mới nhất trước
export async function getNotifications({ page = 0, size = 20 } = {}) {
  const p = unwrap(await api.get("/notifications", { params: { page, size } }));
  return { ...p, content: (p.content ?? []).map(toNotification) };
}

// GET /notifications/unread-count → { count }
export async function getUnreadCount() {
  const res = unwrap(await api.get("/notifications/unread-count"));
  return { count: res?.count ?? 0 };
}

// PATCH /notifications/{id}/read
export async function markRead(id) {
  return unwrap(await api.patch(`/notifications/${id}/read`));
}

// PATCH /notifications/read-all
export async function markAllRead() {
  return unwrap(await api.patch("/notifications/read-all"));
}
