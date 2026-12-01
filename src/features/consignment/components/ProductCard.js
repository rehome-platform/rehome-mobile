import dayjs from "dayjs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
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
  productTiming,
  reconsignStatusOf,
} from "@/utils/consignment";
import { FEATURES } from "@/config/env";
import { ProductBadge } from "./ProductBadge";
import { FeaturedBadge } from "@/features/membership/components/FeaturedBadge";

// Dòng thông tin theo trạng thái
function Detail({ product, view }) {
  if (view === PRODUCT_VIEW.DEGRADED_DECISION) {
    const due = product.degradedCase?.decisionDeadline;
    return (
      <>
        <Text style={styles.urgent}>
          Bị hỏng khi trả về địa điểm ký gửi
          {due ? ` · còn ${Math.max(0, daysLeft(due))} ngày để chọn` : ""}
        </Text>
        <Text style={styles.sub}>Không phải lỗi của bạn · ReHome đền bù</Text>
      </>
    );
  }
  if (view === PRODUCT_VIEW.AWAITING_DECISION) {
    return (
      <>
        <Text style={styles.urgent}>
          Còn {daysLeft(product.endOfTermDecision.deadline)} ngày để chọn cách
          xử lý
        </Text>
        <Text style={styles.sub}>Quá hạn, bạn mất quyền sở hữu món hàng</Text>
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
        (view === PRODUCT_VIEW.AWAITING_DECISION ||
          view === PRODUCT_VIEW.DEGRADED_DECISION) &&
          styles.attention,
        pressed && styles.pressed,
      ]}
    >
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs },
  card: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  attention: { borderWidth: 2, borderColor: colors.error },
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
  urgent: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.error,
    marginTop: 2,
  },
});
