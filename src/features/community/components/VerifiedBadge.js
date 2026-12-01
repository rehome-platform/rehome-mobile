import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, textStyles } from "@/theme";

// Nhãn "Đã xác minh" cạnh tên tổ chức (chỉ tổ chức VERIFIED mới hiện ở Cộng đồng)
export function VerifiedBadge() {
  return (
    <View style={styles.badge}>
      <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
      <Text style={styles.text}>Đã xác minh</Text>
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
