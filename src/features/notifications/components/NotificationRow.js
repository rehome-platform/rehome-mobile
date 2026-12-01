import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import { colors, fonts, spacing, textStyles } from "@/theme";
import { NOTIFICATION_ICON } from "@/constants/notification";

// Một thông báo: icon theo loại trong vòng tròn · tiêu đề (đậm + chấm khi chưa đọc) · nội dung 3 dòng · giờ.
// Hôm nay, hôm qua hiện giờ (nhóm đã ghi ngày); cũ hơn hiện ngày
export function NotificationRow({ item: n, onPress }) {
  const t = dayjs(n.createdAt);
  const recent = !t.isBefore(dayjs().subtract(1, "day").startOf("day"));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        !n.isRead && styles.unread,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.icon, !n.isRead && styles.iconUnread]}>
        <Ionicons
          name={NOTIFICATION_ICON[n.type] ?? "notifications-outline"}
          size={20}
          color={n.isRead ? colors.textSecondary : colors.primary}
        />
      </View>
      <View style={styles.body}>
        <View style={styles.head}>
          <Text
            style={[styles.title, !n.isRead && styles.titleUnread]}
            numberOfLines={2}
          >
            {n.title}
          </Text>
          <Text style={styles.time}>
            {t.format(recent ? "HH:mm" : "DD/MM")}
          </Text>
          {!n.isRead ? <View style={styles.dot} /> : null}
        </View>
        <Text style={styles.text} numberOfLines={3}>
          {n.body}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  unread: { backgroundColor: colors.highlight },
  pressed: { opacity: 0.8 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  iconUnread: { backgroundColor: colors.surface },
  dot: {
    width: 8,
    height: 8,
    marginTop: 6,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  body: { flex: 1, gap: 2 },
  head: { flexDirection: "row", gap: spacing.sm },
  title: { flex: 1, ...textStyles.body, color: colors.text },
  titleUnread: { fontFamily: fonts.semibold },
  time: { ...textStyles.caption, color: colors.textSecondary },
  text: { ...textStyles.caption, color: colors.textSecondary },
});
