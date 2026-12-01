import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { ClothingIcon } from "@/components/ui/ClothingIcon";
import { useAuthStore } from "@/stores/authStore";

// Biển đầu trang Mua sắm: nói ReHome là gì + lối vào ký gửi.
// Khách → tab Ký gửi (có nút Đăng nhập); Member → thẳng màn ký gửi món mới
export function HomeHero() {
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  return (
    <View style={styles.card}>
      {/* Hình trang trí, nằm dưới chữ */}
      <View style={styles.circle} />
      <View
        style={styles.art}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <ClothingIcon name="jacket" size={104} color={colors.onPrimary} />
      </View>

      <Text style={styles.title}>Đồ cũ, phong cách mới</Text>
      <Text style={styles.desc}>
        Quần áo được kiểm định trước khi lên sàn
      </Text>
      <Pressable
        onPress={() => router.push(isAuthed ? "/consign-forms/new" : "/consign")}
        accessibilityRole="button"
        style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
      >
        <Text style={styles.ctaText}>Ký gửi đồ của bạn</Text>
        <Ionicons name="arrow-forward" size={16} color={colors.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: "hidden",
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.primary,
  },
  circle: {
    position: "absolute",
    right: -40,
    top: -32,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  art: { position: "absolute", right: spacing.lg, bottom: spacing.md, opacity: 0.3 },
  title: { ...textStyles.title, color: colors.onPrimary },
  desc: { ...textStyles.body, maxWidth: "70%", color: colors.onPrimary },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
    marginTop: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  ctaText: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  pressed: { opacity: 0.85 },
});
