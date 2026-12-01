import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";

// Không ghi số ngày trả hàng: do Admin cấu hình, màn này không có số đó
const ITEMS = [
  { icon: "shield-checkmark-outline", label: "Đã kiểm định" },
  { icon: "diamond-outline", label: "Mỗi món 1 chiếc" },
  { icon: "refresh-outline", label: "Được trả hàng" },
];

// Dải 3 cam kết đầu trang Mua sắm
export function TrustStrip() {
  return (
    <View style={styles.row}>
      {ITEMS.map((it) => (
        <View key={it.label} style={styles.item}>
          <Ionicons name={it.icon} size={18} color={colors.primary} />
          <Text style={styles.label}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.input,
    backgroundColor: colors.highlight,
  },
  item: { flex: 1, alignItems: "center", gap: 2 },
  label: {
    ...textStyles.label,
    fontFamily: fonts.medium,
    textAlign: "center",
    color: colors.primary,
  },
});
