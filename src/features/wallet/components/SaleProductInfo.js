import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { StatusTimeline } from "@/components/ui/StatusTimeline";
import { consignmentApi } from "@/features/consignment/api/consignmentApi";
import { consignKeys } from "@/features/consignment/api/queryKeys";
import { formatVnd } from "@/utils/money";

const fmt = (v) => (v ? dayjs(v).format("HH:mm · DD/MM/YYYY") : null);

// Tiền bán hàng (ORDER_PAYOUT): đơn là của NGƯỜI MUA nên người bán không mở được (403) → minh bạch qua MÓN của mình:
// BE trả productId trên giao dịch (B56) → tải món (/products/mine/{id}) lấy ảnh + mốc đơn (orderedAt, payoutDueAt,
// payoutAt) → thẻ món bấm sang chi tiết món + dòng thời gian "vì sao tiền vào ví lúc này"
export function useSaleProduct(tx) {
  const productId = tx?.productId ?? null;
  return useQuery({
    queryKey: consignKeys.product(productId),
    queryFn: () => consignmentApi.getProduct(productId),
    enabled: !!productId,
  });
}

export function SaleProductCard({ productId, product, fallbackName }) {
  const thumb =
    product?.photoUrl ??
    product?.thumbnailUrl ??
    product?.photos?.[0]?.url ??
    product?.photos?.[0];
  const name = product?.name ?? fallbackName;
  return (
    <Pressable
      onPress={() => router.push(`/my-products/${productId}`)}
      accessibilityRole="button"
      accessibilityLabel={`Xem món đã bán ${name ?? ""}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.thumb}>
        {thumb ? (
          <RemoteImage
            source={{ uri: thumb }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <Ionicons
            name="shirt-outline"
            size={22}
            color={colors.textSecondary}
          />
        )}
      </View>
      <View style={styles.flex}>
        <Text style={styles.strong} numberOfLines={2}>
          {name ?? "Món ký gửi"}
        </Text>
        {product?.currentPrice ? (
          <Text style={styles.caption}>
            Giá bán {formatVnd(product.currentPrice)}
          </Text>
        ) : null}
        <Text style={styles.link}>Xem chi tiết món</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
    </Pressable>
  );
}

// Đặt đơn → hết hạn trả hàng của người mua → tiền vào ví. Thiếu mốc nào thì bỏ mốc đó
export function SaleMoneyTimeline({ order, paidAt }) {
  if (!order) return null;
  const steps = [
    order.orderedAt && {
      title: `Người mua đặt đơn ${order.code ?? ""}`.trim(),
      desc: fmt(order.orderedAt),
      state: "done",
    },
    order.payoutDueAt && {
      title: "Hết hạn trả hàng của người mua",
      desc: `${fmt(order.payoutDueAt)} · ReHome giữ tiền tới mốc này phòng khi người mua trả hàng`,
      state: "done",
    },
    {
      title: "Tiền vào ví của bạn",
      desc: fmt(order.payoutAt ?? paidAt),
      state: "done",
    },
  ].filter(Boolean);
  return <StatusTimeline steps={steps} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.85 },
  thumb: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  strong: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  caption: { ...textStyles.caption, color: colors.textSecondary },
  link: {
    marginTop: 2,
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.accent,
  },
});
