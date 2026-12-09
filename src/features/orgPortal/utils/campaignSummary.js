import dayjs from "dayjs";
import { DONATION_SOURCE, DONATION_STATUS } from "@/constants/donation";
import { POST_LIMITS } from "@/constants/community";
import {
  campaignTitleOf,
  isCampaignOpen,
} from "@/features/community/utils/communityRules";
import { donationContent } from "./donationNote";

// Tổng kết chiến dịch (OC-09) theo 3 hướng nhận đồ, ĐẾM THEO LƯỢT (đã chốt 08/12: không đếm số món).
// - Qua quầy ReHome (DIRECT) và Món ký gửi (CONSIGNED_ITEM): ReHome ghi nhận → "đã xác nhận"
// - Nhận tại địa chỉ của tổ chức (ghi chép): tổ chức tự ghi
// Lượt TẠM GIỮ (ON_HOLD) không tính vào đã nhận: ReHome có thể chuyển sang chiến dịch khác.
// Hình dạng này khớp response GET /campaigns/{id}/summary xin BE (B58) → có API thì dùng thẳng, chưa có thì app tự đếm

const emptyGroup = () => ({ total: 0, handedOver: 0, pendingPickup: 0 });

const countInto = (group, d) => {
  if (d.status === DONATION_STATUS.ON_HOLD) return;
  group.total += 1;
  if (d.status === DONATION_STATUS.HANDED_OVER) group.handedOver += 1;
  else group.pendingPickup += 1;
};

const isConsigned = (d) =>
  d.source === DONATION_SOURCE.CONSIGNED_ITEM || !!d.product;

// Ảnh để chọn khi đăng bài: ảnh bìa trước, rồi ảnh món ký gửi, ảnh lượt quầy, ảnh ghi chép. Mỗi ảnh nhớ nguồn
// để màn chọn ảnh ghi rõ (ảnh ghi chép có thể có mặt người → không chọn sẵn)
const PHOTO_CAP = 30;

export function buildCampaignSummary(campaign, donations = [], notes = []) {
  const direct = emptyGroup();
  const consigned = emptyGroup();
  const photos = [];
  const addPhoto = (url, kind) => {
    if (url && !photos.some((p) => p.url === url)) photos.push({ url, kind });
  };
  if (campaign?.coverUrl) addPhoto(campaign.coverUrl, "COVER");

  donations.forEach((d) => {
    if (isConsigned(d)) {
      countInto(consigned, d);
      addPhoto(d.product?.photoUrl, "CONSIGNED");
    } else {
      countInto(direct, d);
      donationContent(d).photos.forEach((u) => addPhoto(u, "DIRECT"));
    }
  });
  notes.forEach((n) => (n.photoUrls ?? []).forEach((u) => addPhoto(u, "NOTE")));

  const ownAddress = { total: notes.length };
  const verifiedCount = direct.total + consigned.total;
  return {
    direct,
    consigned,
    ownAddress,
    verifiedCount,
    totalDonations: verifiedCount + ownAddress.total,
    photos: photos.slice(0, PHOTO_CAP),
  };
}

// Response BE (B58) → cùng hình dạng. photoUrls của BE chưa phân nguồn → coi như ảnh lượt quyên góp
export function fromBeSummary(s, campaign) {
  const photos = [];
  if (campaign?.coverUrl)
    photos.push({ url: campaign.coverUrl, kind: "COVER" });
  (s.photos ?? []).forEach((p) => {
    const url = p?.url ?? p;
    if (url && !photos.some((x) => x.url === url))
      photos.push({ url, kind: p?.kind ?? "DIRECT" });
  });
  return {
    direct: { ...emptyGroup(), ...s.direct },
    consigned: { ...emptyGroup(), ...s.consigned },
    ownAddress: { total: s.ownAddress?.total ?? 0 },
    verifiedCount:
      s.verifiedCount ?? (s.direct?.total ?? 0) + (s.consigned?.total ?? 0),
    totalDonations: s.totalDonations ?? 0,
    photos: photos.slice(0, PHOTO_CAP),
  };
}

// Ảnh chọn sẵn khi đăng: ảnh bìa + ảnh món ký gửi / lượt quầy (đồ vật). KHÔNG chọn sẵn ảnh ghi chép (có thể có
// mặt người tặng — tổ chức tự tích nếu muốn)
export const defaultPostPhotos = (summary) =>
  summary.photos
    .filter((p) => p.kind !== "NOTE")
    .slice(0, POST_LIMITS.MAX_PHOTOS)
    .map((p) => p.url);

const fmtDate = (v) => (v ? dayjs(v).format("DD/MM/YYYY") : null);

// Nội dung bài tổng kết điền sẵn — KHÔNG có tên người quyên góp (đã chốt: bài công khai ẩn tên).
// Tổ chức sửa thoải mái trước khi đăng. Hướng nào 0 lượt thì bỏ dòng đó
export function summaryPostContent(campaign, s, orgName) {
  const from = fmtDate(campaign?.startTime ?? campaign?.createdAt);
  const to = fmtDate(campaign?.endTime);
  const open = isCampaignOpen(campaign);
  const title = campaign ? campaignTitleOf(campaign) : "";
  const pending = s.direct.pendingPickup + s.consigned.pendingPickup;
  // Nhóm theo nguồn số liệu: ReHome xác nhận (quầy + món ký gửi) tách khỏi phần tổ chức tự ghi
  const verified = [
    s.direct.total ? `• ${s.direct.total} lượt gửi qua quầy ReHome` : null,
    s.consigned.total
      ? `• ${s.consigned.total} món ký gửi được chủ món quyên góp`
      : null,
  ].filter(Boolean);
  const lines = [
    // Còn mở → bài cập nhật (số liệu tính đến hôm nay); đã đóng → bài tổng kết
    open
      ? `CẬP NHẬT CHIẾN DỊCH "${title}" (tính đến ${dayjs().format("DD/MM/YYYY")})`
      : `TỔNG KẾT CHIẾN DỊCH "${title}"`,
    from && to ? `Thời gian: ${from} – ${to}` : null,
    "",
    `${open ? "Đến nay chiến dịch đã nhận" : "Chiến dịch đã nhận"} ${s.totalDonations} lượt quyên góp.`,
    ...(verified.length
      ? ["", `✓ ReHome xác nhận (${s.verifiedCount} lượt):`, ...verified]
      : []),
    ...(s.ownAddress.total
      ? [
          "",
          `Tổ chức tự ghi nhận (${s.ownAddress.total} lượt):`,
          `• ${s.ownAddress.total} lượt mang đồ tới trực tiếp ${orgName ?? "tổ chức"}`,
        ]
      : []),
    pending
      ? `\n(${pending} lượt đang chờ tổ chức tới nhận tại điểm ký gửi ReHome)`
      : null,
    "",
    open
      ? "Chiến dịch vẫn đang nhận đồ — cảm ơn mọi người đã chung tay!"
      : "Cảm ơn tất cả mọi người đã chung tay. Đồ quyên góp sẽ được trao tận tay người cần.",
  ];
  return lines
    .filter((l) => l !== null)
    .join("\n")
    .slice(0, POST_LIMITS.MAX_CHARS);
}
