import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, spacing, textStyles } from "@/theme";
import { Avatar } from "@/components/ui/Avatar";
import { StatusChip } from "@/components/ui/StatusChip";
import { VerifiedBadge } from "@/features/community/components/VerifiedBadge";
import { formatChatTime, isWarehouse, previewOf } from "../utils/chatRules";

// Một dòng ở CH-01: avatar · tên + nhãn · giờ tin cuối · tin cuối ("Bạn: …") · số chưa đọc.
// viewer="org" (OM-01): đối tác luôn là Member → nhãn "Thành viên"
export function ConversationRow({ conv, onPress, viewer = "member" }) {
  const unread = conv.unreadCount > 0;
  const name = conv.counterpart?.displayName ?? "Hội thoại";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        unread && styles.rowUnread,
        pressed && styles.pressed,
      ]}
    >
      {isWarehouse(conv) ? (
        <View style={styles.whIcon}>
          <Ionicons name="storefront-outline" size={24} color={colors.primary} />
        </View>
      ) : (
        <Avatar
          uri={conv.counterpart?.avatarUrl}
          name={name}
          size={48}
          initialOf="first"
        />
      )}
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {viewer === "org" ? (
            <StatusChip label="Thành viên" style={styles.chip} />
          ) : isWarehouse(conv) ? (
            <Ionicons
              name="checkmark-circle"
              size={16}
              color={colors.primary}
              accessibilityLabel="Hộp thư ReHome"
            />
          ) : conv.counterpart?.verified ? (
            <VerifiedBadge compact />
          ) : null}
          <Text style={styles.time}>
            {formatChatTime(conv.lastMessage?.createdAt)}
          </Text>
        </View>
        <View style={styles.bottom}>
          <Text
            style={[styles.preview, unread && styles.previewUnread]}
            numberOfLines={1}
          >
            {previewOf(conv)}
          </Text>
          {unread ? <Text style={styles.badge}>{conv.unreadCount}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  rowUnread: { backgroundColor: colors.highlight },
  pressed: { opacity: 0.8 },
  whIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
  },
  body: { flex: 1, gap: 2 },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  name: {
    flexShrink: 1,
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  time: {
    marginLeft: "auto",
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  bottom: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  preview: { flex: 1, ...textStyles.body, color: colors.textSecondary },
  previewUnread: { fontFamily: fonts.semibold, color: colors.text },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    overflow: "hidden",
    textAlign: "center",
    ...textStyles.label,
    fontFamily: fonts.bold,
    color: colors.surface,
    backgroundColor: colors.primary,
  },
});
