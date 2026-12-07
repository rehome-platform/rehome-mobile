import dayjs from "dayjs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";
import {
  ORDER_STEPS,
  PRODUCT_VIEW,
  RECONSIGN_STATUS,
  orderStepValue,
} from "@/constants/consignment";
import { WITHDRAWAL_STATUS } from "@/constants/withdrawal";
import { formatVnd } from "@/utils/money";
import {
  calcPayout,
  currentRate,
  daysLeft,
  formatRate,
  getProductView,
  isAwaitingMyConfirm,
  productTiming,
  reconsignStatusOf,
} from "@/utils/consignment";
import { FEATURES } from "@/config/env";
import { ProductBadge } from "./ProductBadge";
import { FeaturedBadge } from "@/features/membership/components/FeaturedBadge";

// Món cần CHÍNH bạn chọn (hàng hỏng / cuối kỳ): hạn chọn + chữ nút hành động ở chân thẻ
const URGENT_DAYS = 3; // còn ≤ 3 ngày → đỏ + viền đỏ
const SOON_DAYS = 7; // còn ≤ 7 ngày → cam
export function decisionOf(product, view) {
  if (view === PRODUCT_VIEW.DEGRADED_DECISION)
    return {
      due: product.degradedCase?.decisionDeadline,
      cta: "Chọn cách đền",
    };
  if (view === PRODUCT_VIEW.AWAITING_DECISION)
    return {
      due: product.endOfTermDecision?.deadline,
      cta: "Chọn nhận lại hoặc ký gửi lại",
    };
  // Ký gửi lại: ReHome đã đề xuất giá, chờ bạn phản hồi (hạn đã ghi ở dòng chữ phía trên)
  if (isAwaitingMyConfirm(product))
    return { due: null, cta: "Xem giá đề xuất" };
  return null;
}

// "Còn 5 ngày · hạn 12/01": màu theo độ gấp (thay cho chữ đỏ ở mọi thẻ — đỏ hết thì không còn gì nổi bật)
function DueLine({ due, label }) {
  if (!due) return null;
  const left = Math.max(0, daysLeft(due));
  const tone =
    left <= URGENT_DAYS
      ? tones.danger
      : left <= SOON_DAYS
        ? tones.warning
        : null;
  return (
    <View style={[styles.due, tone && { backgroundColor: tone.bg }]}>
      <Ionicons
        name="time-outline"
        size={14}
        color={tone ? tone.fg : colors.textSecondary}
      />
      <Text style={[styles.dueText, tone && { color: tone.fg }]}>
        {left === 0 ? "Hết hạn hôm nay" : `Còn ${left} ngày ${label}`} · hạn{" "}
        {dayjs(due).format("DD/MM")}
      </Text>
    </View>
  );
}

// Dòng thông tin theo trạng thái
function Detail({ product, view }) {
  if (view === PRODUCT_VIEW.DEGRADED_DECISION) {
    return (
      <>
        <Text style={styles.sub}>Không phải lỗi của bạn · ReHome đền bù</Text>
        <DueLine due={product.degradedCase?.decisionDeadline} label="để chọn" />
      </>
    );
  }
  if (view === PRODUCT_VIEW.AWAITING_DECISION) {
    return (
      <>
        <Text style={styles.sub}>Hết thời gian ký gửi · chưa bán được</Text>
        <DueLine due={product.endOfTermDecision?.deadline} label="để chọn" />
      </>
    );
  }
  if (view === PRODUCT_VIEW.PICKUP) {
    const due =
      product.endOfTermDecision?.pickupDeadline ??
      product.degradedCase?.pickupDeadline;
    return (
      <Text style={styles.sub}>
        Đến {product.warehouseName} nhận lại hàng
        {due ? ` trước ${dayjs(due).format("DD/MM")}` : ""} · đọc mã Member tại
        quầy
      </Text>
    );
  }
  if (view === PRODUCT_VIEW.WITHDRAWING) {
    if (product.withdrawalStatus === WITHDRAWAL_STATUS.PENDING_APPROVAL)
      return (
        <Text style={styles.sub}>
          Đã gửi yêu cầu rút hàng · chờ địa điểm ký gửi duyệt
        </Text>
      );
    const due = product.withdrawalPickupDeadline;
    return (
      <Text style={styles.sub}>
        Đến {product.warehouseName} lấy hàng
        {due ? ` trước ${dayjs(due).format("DD/MM")}` : ""} · đọc mã Member tại
        quầy
      </Text>
    );
  }

  if (view === PRODUCT_VIEW.REPRICING) {
    const stage = reconsignStatusOf(product);
    const due = product.endOfTermDecision?.proposalDeadline;
    return (
      <Text style={styles.sub}>
        {stage === RECONSIGN_STATUS.PROPOSED
          ? `Ký gửi lại · ReHome đã đề xuất giá, chờ bạn xác nhận${
              FEATURES.reconsignNegotiation && due
                ? ` trước ${dayjs(due).format("DD/MM")}`
                : ""
            }`
          : stage === RECONSIGN_STATUS.COUNTER_OFFERED
            ? "Ký gửi lại · chờ ReHome phản hồi giá bạn đề xuất"
            : "Đã chọn ký gửi lại · đang chờ ReHome đề xuất giá mới"}
      </Text>
    );
  }
  if (view === PRODUCT_VIEW.HAS_ORDER) {
    const step = ORDER_STEPS.find(
      (s) => s.value === orderStepValue(product.order?.status),
    );
    return (
      <>
        <Text style={styles.price}>{formatVnd(product.currentPrice)}</Text>
        <Text style={styles.sub}>
          Đơn {product.order?.code}
          {step ? ` · ${step.label.toLowerCase()}` : ""}
        </Text>
        <Text style={styles.sub}>Tạm khoá giảm giá</Text>
      </>
    );
  }
  if (view === PRODUCT_VIEW.SELLING) {
    const t = productTiming(product);
    const rate = currentRate(product);
    return (
      <>
        <Text style={styles.price}>{formatVnd(product.currentPrice)}</Text>
        <Text style={[styles.sub, t.isLastTerm && styles.strong]}>
          Kỳ {product.currentTerm}/{t.totalTerms} · còn {t.termDaysLeft} ngày ·
          hoa hồng {formatRate(rate)}
        </Text>
        <Text style={styles.sub}>
          Dự kiến nhận{" "}
          {formatVnd(
            product.expectedPayout ?? calcPayout(product.currentPrice, rate),
          )}
        </Text>
      </>
    );
  }
  return <Text style={styles.price}>{formatVnd(product.currentPrice)}</Text>; // kết thúc
}

export function ProductCard({ product, onPress }) {
  const view = getProductView(product);
  const decision = decisionOf(product, view);
  // Viền đỏ CHỈ khi sắp hết hạn chọn (≤ 3 ngày) — trước đây thẻ nào cần chọn cũng viền đỏ
  const urgent =
    !!decision?.due && Math.max(0, daysLeft(decision.due)) <= URGENT_DAYS;
  // Đã kết thúc: chỉ mờ ảnh, chữ giữ rõ để đọc được
  const thumbStyle = [
    styles.thumb,
    view === PRODUCT_VIEW.ENDED && styles.faded,
  ];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        urgent && styles.attention,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.row}>
        {product.photoUrl ? (
          <RemoteImage source={{ uri: product.photoUrl }} style={thumbStyle} />
        ) : (
          <View style={thumbStyle}>
            <Ionicons
              name="shirt-outline"
              size={24}
              color={colors.textSecondary}
            />
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={2}>
            {product.name}
          </Text>
          <View style={styles.badges}>
            <ProductBadge product={product} />
            {/* Gói thành viên có ưu tiên hiển thị (BE featured) — chỉ có nghĩa khi món đang trên sàn */}
            {product.featured && view === PRODUCT_VIEW.SELLING ? (
              <FeaturedBadge />
            ) : null}
          </View>
          <Detail product={product} view={view} />
        </View>
      </View>
      {/* Việc cần làm → nút rõ ràng ở chân thẻ (bấm cả thẻ vẫn mở chi tiết như cũ) */}
      {decision ? (
        <View style={styles.ctaRow}>
          <Text style={styles.cta}>{decision.cta}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.xs,
  },
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", gap: spacing.md },
  attention: { borderWidth: 1.5, borderColor: colors.error },
  due: {
    flexDirection: "row",
    alignSelf: "flex-start",
    alignItems: "center",
    gap: 4,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  dueText: {
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
  },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral,
  },
  cta: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  faded: { opacity: 0.6 },
  pressed: { opacity: 0.8 },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.input,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  info: { flex: 1, gap: 2 },
  name: { ...textStyles.body, fontFamily: fonts.semibold, color: colors.text },
  price: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
    marginTop: 2,
  },
  sub: { ...textStyles.caption, color: colors.textSecondary },
  strong: { fontFamily: fonts.semibold, color: colors.text },
});
