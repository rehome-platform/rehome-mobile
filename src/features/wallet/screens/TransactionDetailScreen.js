import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { colors, fonts, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { refreshActive } from "@/lib/query/refresh";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { NoteBox } from "@/components/ui/NoteBox";
import { useAuthStore } from "@/stores/authStore";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  TX_STATUS_LABEL,
  TX_STATUS_TONE,
  WALLET_TX_TYPE as T,
  txLabel,
} from "@/constants/wallet";
import { KeyValueTable } from "@/features/consignment/components/KeyValueTable";
import { toDate } from "@/features/orders/utils/time";
import { useRevenue, useTransaction } from "../hooks/useWallet";
import { formatSigned, isIncoming } from "../utils/txDirection";
import { AmountBreakdown } from "../components/AmountBreakdown";
import {
  DegradedCompensationInfo,
  useCompensationCase,
} from "../components/DegradedCompensationInfo";
import {
  SaleMoneyTimeline,
  SaleProductCard,
  useSaleProduct,
} from "../components/SaleProductInfo";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/wallet");
// Đơn MUA của chính mình → mở được. Đơn BÁN (ORDER_PAYOUT) là đơn của người mua → 403 → mở MÓN đã bán thay
// (/my-products/{productId}: giá, hoa hồng đã chốt, mốc tiền vào ví)
const OPENABLE_ORDER = [T.REFUND, T.ORDER_PAYMENT];

// VI-02 · Chi tiết giao dịch
export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams();
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = useTransaction(id);
  const revenue = useRevenue(); // cách tính tiền của giao dịch Bán hàng
  // Đền bù hàng xuống cấp: món + ca hỏng để giải thích số tiền (hook gọi trước mọi return sớm)
  const compensation = useCompensationCase(query.data ?? {});
  // Bán hàng: món của mình (ảnh + mốc đơn) — đơn là của người mua nên không mở được
  const saleProduct = useSaleProduct(
    query.data?.type === T.ORDER_PAYOUT ? query.data : null,
  );

  if (!isAuthed) return <Redirect href="/login" />;

  const header = <AppHeader title="Chi tiết giao dịch" onBack={goBack} />;
  if (query.isPending) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      </Screen>
    );
  }
  if (query.isError) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        {query.error.status === 404 ? (
          <EmptyState icon="wallet-outline" title="Không tìm thấy giao dịch" />
        ) : (
          <ErrorBox message={query.error.message}>
            <Button
              title="Thử lại"
              variant="secondary"
              onPress={() => query.refetch()}
            />
          </ErrorBox>
        )}
      </Screen>
    );
  }

  const tx = query.data;
  const isSale = tx.type === T.ORDER_PAYOUT;
  const sale = isSale
    ? revenue.data?.find((r) => r.orderId === tx.relatedOrderId)
    : null;
  const canOpenOrder = OPENABLE_ORDER.includes(tx.type) && tx.relatedOrderId;
  const isCompensation = tx.type === T.DEGRADED_COMPENSATION;

  // Chỉ hiện dòng có dữ liệu (mã GD, số dư sau GD… BE chưa trả — câu 13)
  const rows = [
    tx.code && { label: "Mã giao dịch", value: tx.code },
    { label: "Loại", value: txLabel(tx.type) },
    {
      label: "Thời điểm",
      value: toDate(tx.createdAt).format("DD/MM/YYYY HH:mm"),
    },
    tx.relatedOrderNo && {
      label: isSale ? "Mã đơn bán" : "Đơn liên quan",
      value: tx.relatedOrderNo,
    },
    tx.note &&
      !isSale &&
      !isCompensation && { label: "Ghi chú", value: tx.note },
    tx.balanceAfter != null && {
      label: "Số dư sau GD",
      value: formatSigned(tx.balanceAfter).replace("+", ""),
    },
  ].filter(Boolean);

  return (
    <Screen
      onRefresh={refreshActive}
      scroll
      header={header}
      contentStyle={styles.content}
      footer={
        canOpenOrder ? (
          <Button
            title={`Xem đơn hàng ${tx.relatedOrderNo ?? ""}`}
            variant="secondary"
            onPress={() => router.push(`/orders/${tx.relatedOrderId}`)}
          />
        ) : isCompensation && compensation.caseId ? (
          <Button
            title="Xem chi tiết món hàng xuống cấp"
            variant="secondary"
            onPress={() =>
              router.push(`/degraded-cases/${compensation.caseId}`)
            }
          />
        ) : isSale && tx.productId ? (
          <Button
            title="Xem món đã bán"
            variant="secondary"
            onPress={() => router.push(`/my-products/${tx.productId}`)}
          />
        ) : tx.payoutId ? (
          <Button
            title="Xem yêu cầu rút"
            variant="secondary"
            onPress={() => router.push(`/wallet/payouts/${tx.payoutId}`)}
          />
        ) : null
      }
    >
      <View style={styles.top}>
        <Text style={styles.muted}>
          {isIncoming(tx) ? "Tiền vào ví" : "Tiền ra khỏi ví"} ·{" "}
          {txLabel(tx.type)}
        </Text>
        <Text
          style={[
            styles.amount,
            isIncoming(tx) ? styles.amountIn : styles.amountOut,
          ]}
        >
          {formatSigned(tx.amount)}
        </Text>
        <StatusChip
          label={TX_STATUS_LABEL[tx.status] ?? tx.status}
          tone={TX_STATUS_TONE[tx.status]}
          style={styles.chip}
        />
      </View>

      {/* Bán hàng: món lên đầu — người bán cần biết "tiền của món nào" trước khi xem cách tính */}
      {isSale && (tx.productId || sale?.productName || tx.note) ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>MÓN ĐÃ BÁN</Text>
          {tx.productId ? (
            <SaleProductCard
              productId={tx.productId}
              product={saleProduct.data}
              fallbackName={sale?.productName ?? tx.itemName ?? tx.note}
            />
          ) : (
            <Text style={styles.strong}>{sale?.productName ?? tx.note}</Text>
          )}
        </View>
      ) : null}

      {isSale ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>TIỀN ĐƯỢC TÍNH THẾ NÀO</Text>
          {sale ? (
            <AmountBreakdown row={sale} />
          ) : revenue.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={styles.muted}>
              Chưa có chi tiết cách tính cho đơn này.
            </Text>
          )}
          {/* PHASE4_GUIDE 0.4 #9: ghi chung, không tự suy "kỳ 1, ngày thứ 28" */}
          <NoteBox>
            Hoa hồng tính theo kỳ đang chạy lúc đơn được đặt, không theo lúc đơn
            hoàn thành.
          </NoteBox>
        </View>
      ) : null}

      {isSale && saleProduct.data?.order ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>TIỀN VÀO VÍ KHI NÀO</Text>
          <SaleMoneyTimeline
            order={saleProduct.data.order}
            paidAt={tx.createdAt}
          />
        </View>
      ) : null}

      {isCompensation ? (
        <DegradedCompensationInfo tx={tx} info={compensation} />
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>THÔNG TIN GIAO DỊCH</Text>
        <KeyValueTable rows={rows} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  content: { gap: spacing.xl },
  top: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.md },
  muted: { ...textStyles.body, color: colors.textSecondary },
  strong: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  amount: {
    ...textStyles.title,
    fontSize: 32,
    lineHeight: 40,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  amountIn: { color: colors.success }, // tiền vào: xanh
  amountOut: { color: colors.error }, // tiền ra: đỏ
  chip: { alignSelf: "center" },
  section: { gap: spacing.sm },
  sectionTitle: { ...textStyles.label, color: colors.textSecondary },
});
