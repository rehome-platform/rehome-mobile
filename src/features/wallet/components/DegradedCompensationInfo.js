import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { NoteBox } from "@/components/ui/NoteBox";
import { formatVnd } from "@/utils/money";
import { formatRate } from "@/utils/consignment";
import { DEGRADED_CHOICE as C } from "@/constants/withdrawal";
import { consignmentApi } from "@/features/consignment/api/consignmentApi";
import { consignKeys } from "@/features/consignment/api/queryKeys";
import { useDegradedCase } from "@/features/withdrawals/hooks/useDegradedCases";
import { degradedApi } from "@/features/withdrawals/api/degradedApi";
import { withdrawalKeys } from "@/features/withdrawals/api/queryKeys";

// Giá bán × (1 − hoa hồng) chỉ hiện khi khớp đúng tiền đền 100% BE đã tính (lệch ≤ 1 đ) — không khớp
// (vd món đã đổi giá sau khi bán) thì chỉ hiện các số BE trả, tránh tự bịa phép tính sai
function priceBreakdown(c, p) {
  if (c.basePrice != null && c.commissionRate != null)
    return { price: Number(c.basePrice), rate: Number(c.commissionRate) };
  const price = Number(p?.currentPrice);
  const rate = p?.[`commissionRateTerm${p?.currentTerm}`];
  if (!price || rate == null) return null;
  const net = price - price * rate;
  return Math.abs(net - c.compensationAmount) <= 1 ? { price, rate } : null;
}

const explain = (c) => {
  if (c.choice === C.PARTIAL_WITH_ITEM_BACK)
    return `Bạn chọn nhận lại hàng nên được đền ${formatRate(c.degradedCompensationRate)} của tiền đền 100% — tỷ lệ này ghi trên biên nhận ký gửi của món.`;
  if (c.choice === C.UNCLAIMED)
    return "Bạn không chọn cách xử lý trước hạn nên ReHome tự đền 100% và món thuộc về ReHome.";
  return "Bạn chọn nhận tiền đền nên được đền 100% — đúng số bạn lẽ ra nhận nếu món bán được. Món thuộc về ReHome.";
};

function Line({ label, value, strong }) {
  return (
    <View style={styles.row}>
      <Text style={[strong ? styles.strong : styles.label, styles.flex]}>
        {label}
      </Text>
      <Text style={strong ? styles.total : styles.value}>{value}</Text>
    </View>
  );
}

// VI-02 · Giao dịch "Đền bù hàng xuống cấp": món nào, tiền đền tính thế nào, mở xem món / ca hỏng.
// BE chưa trả productId / degradedCaseId trong giao dịch [CHỜ BE B56] → tạm lấy mã món trong ghi chú
export function useCompensationCase(tx) {
  const productId = tx.productId ?? tx.degradedProductId ?? null;
  const product = useQuery({
    queryKey: consignKeys.product(productId),
    queryFn: () => consignmentApi.getProduct(productId),
    enabled: !!productId,
  });
  // Đã chọn xong thì sản phẩm không còn degradedCase → tìm trong danh sách ca của mình theo productId
  const mine = useQuery({
    queryKey: withdrawalKeys.degradedMine(),
    queryFn: () => degradedApi.getMyDegradedCases(),
    enabled: !!productId && !tx.degradedCaseId,
  });
  const caseId =
    tx.degradedCaseId ??
    product.data?.degradedCase?.id ??
    mine.data?.find((c) => c.productId === productId)?.id ??
    null;
  const degraded = useDegradedCase(caseId);
  return {
    productId,
    product,
    caseId,
    degraded,
    // isLoading (không phải isPending): query bị tắt vẫn "pending" mãi trong react-query v5
    finding: product.isLoading || mine.isLoading,
  };
}

export function DegradedCompensationInfo({ tx, info }) {
  const { productId, product, degraded } = info;
  const p = product.data;
  const c = degraded.data;

  if (!productId) return null;
  if (info.finding || degraded.isLoading)
    return <ActivityIndicator color={colors.primary} />;

  const thumb =
    p?.photoUrl ?? p?.thumbnailUrl ?? p?.photos?.[0]?.url ?? p?.photos?.[0];
  const calc = c ? priceBreakdown(c, p) : null;
  const partial = c?.choice === C.PARTIAL_WITH_ITEM_BACK;

  return (
    <>
      {p ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>MÓN HÀNG</Text>
          <Pressable
            onPress={() => router.push(`/my-products/${productId}`)}
            accessibilityRole="button"
            accessibilityLabel={`Xem món ${p.name ?? ""}`}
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
                {p.name}
              </Text>
              {p.currentPrice ? (
                <Text style={styles.label}>
                  Giá bán: {formatVnd(p.currentPrice)}
                </Text>
              ) : null}
              <Text style={styles.caption}>Mã món {productId}</Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={colors.textSecondary}
            />
          </Pressable>
        </View>
      ) : null}

      {c ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>TIỀN ĐỀN ĐƯỢC TÍNH THẾ NÀO</Text>
          <View style={styles.box}>
            {calc ? (
              <>
                <Line label="Giá bán" value={formatVnd(calc.price)} />
                <Line
                  label={`Hoa hồng${p?.currentTerm ? ` kỳ ${p.currentTerm}` : ""} · ${formatRate(calc.rate)}`}
                  value={`− ${formatVnd(calc.price * calc.rate)}`}
                />
              </>
            ) : null}
            <Line
              label="Tiền đền 100% (tiền bạn lẽ ra nhận khi bán được)"
              value={formatVnd(c.compensationAmount)}
            />
            {partial && c.degradedCompensationRate != null ? (
              <Line
                label="Tỷ lệ đền khi nhận lại hàng"
                value={`× ${formatRate(c.degradedCompensationRate)}`}
              />
            ) : null}
            <View style={styles.divider} />
            <Line strong label="Vào ví" value={formatVnd(tx.amount)} />
          </View>
          <NoteBox>{explain(c)}</NoteBox>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  sectionTitle: { ...textStyles.label, color: colors.textSecondary },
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
  box: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  label: { ...textStyles.body, color: colors.textSecondary },
  caption: { ...textStyles.caption, color: colors.textSecondary },
  value: { ...textStyles.body, color: colors.text },
  strong: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  total: { ...textStyles.title, fontFamily: fonts.bold, color: colors.text },
  divider: { height: 1, backgroundColor: colors.neutral },
});
