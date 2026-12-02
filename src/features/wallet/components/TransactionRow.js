import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  TX_STATUS,
  TX_STATUS_LABEL,
  TX_STATUS_TONE,
  WALLET_TX_ICON,
  txLabel,
} from "@/constants/wallet";
import { toDate } from "@/features/orders/utils/time";
import { formatSigned, isIncoming } from "../utils/txDirection";

// Một dòng lịch sử ví:
//   (biểu tượng loại, nền xanh = tiền vào / đỏ nhạt = tiền ra)  Loại giao dịch          +108.000 đ
//                                                              Đơn / ghi chú · giờ      [nhãn nếu CHƯA thành công]
// Thành công là mặc định → không ghi "Thành công" ở mọi dòng (đỡ rối); chỉ hiện chip khi Đang chờ / Thất bại
export function TransactionRow({ tx, onPress }) {
  const incoming = isIncoming(tx);
  const sub = [
    tx.relatedOrderNo ? `Đơn ${tx.relatedOrderNo}` : tx.note,
    toDate(tx.createdAt).format("HH:mm DD/MM/YYYY"),
  ]
    .filter(Boolean)
    .join(" · ");
  const done = tx.status === TX_STATUS.SUCCESS;
  const tone = incoming ? tones.success : tones.danger;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: tone.bg }]}>
        <Ionicons
          name={
            WALLET_TX_ICON[tx.type] ??
            (incoming ? "arrow-down-outline" : "arrow-up-outline")
          }
          size={20}
          color={tone.fg}
        />
      </View>
      <View style={styles.left}>
        <Text style={styles.title} numberOfLines={1}>
          {txLabel(tx.type)}
        </Text>
        <Text style={styles.sub} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      <View style={styles.right}>
        <Text
          style={[
            styles.amount,
            incoming ? styles.amountIn : styles.amountOut,
            !done && styles.amountPending,
          ]}
        >
          {formatSigned(tx.amount)}
        </Text>
        {!done ? (
          <StatusChip
            label={TX_STATUS_LABEL[tx.status] ?? tx.status}
            tone={TX_STATUS_TONE[tx.status] ?? "neutral"}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  pressed: { opacity: 0.7 },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  left: { flex: 1, gap: 2 },
  right: { alignItems: "flex-end", gap: 4 },
  title: { ...textStyles.body, fontFamily: fonts.semibold, color: colors.text },
  sub: { ...textStyles.caption, color: colors.textSecondary },
  amount: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  amountIn: { color: colors.success }, // tiền vào: xanh
  amountOut: { color: colors.error }, // tiền ra: đỏ
  amountPending: { opacity: 0.6 }, // chưa xong → nhạt
});
