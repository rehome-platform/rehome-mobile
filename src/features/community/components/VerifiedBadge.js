import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, textStyles } from "@/theme";

// Nhãn "Đã xác minh" cạnh tên tổ chức (chỉ tổ chức VERIFIED mới hiện ở Cộng đồng)
// compact: chỉ dấu tích (chỗ hẹp như danh sách tin nhắn)
export function VerifiedBadge({ compact = false }) {
  return (
    <View style={styles.badge} accessibilityLabel="Đã xác minh">
      <Ionicons name="checkmark-circle" size={compact ? 16 : 14} color={colors.primary} />
      {compact ? null : <Text style={styles.text}>Đã xác minh</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 2 },
  text: {
    ...textStyles.label,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
