import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";
import {
  campaignDaysLeft,
  campaignTitleOf,
  isCampaignOpen,
} from "@/features/community/utils/communityRules";
import { closedLabel, isCampaignHidden } from "../utils/campaignRules";

const URGENT_DAYS = 3; // còn ≤ 3 ngày → nhắc bằng màu cảnh báo

// OC-01: thẻ chiến dịch của tổ chức — ảnh bìa · tên · (nhãn Bị ẩn / Sắp bắt đầu) hạn nhận · thanh thời gian.
// Cả thẻ bấm được (có mũi tên ›) → bỏ hàng nút "Xem" riêng (wireframe ghi "Mở"): chiếm 1/3 chiều cao thẻ mà
// không thêm thông tin. Nhãn nằm dưới tên để tên dài không bị ép xuống 2–3 dòng.
// Bỏ dòng "lượt thích · bình luận" của wireframe: chiến dịch không có số này (B1)
export function OrgCampaignCard({ campaign: c, onPress }) {
  const open = isCampaignOpen(c);
  const hidden = isCampaignHidden(c);
  const start = dayjs(c.startTime);
  const end = dayjs(c.endTime);
  const notStarted = open && start.isAfter(dayjs(), "day");
  const daysLeft = Math.max(0, campaignDaysLeft(c));
  const urgent = open && !notStarted && daysLeft <= URGENT_DAYS;

  // Chip lọc phía trên đã nói "Đang diễn ra / Đã đóng" → nhãn "Đang nhận" / "Đã đóng" trên từng thẻ là lặp (và
  // ép dòng hạn xuống 2 dòng). Chỉ gắn nhãn cho trường hợp đặc biệt cần chú ý
  let tag = null;
  if (hidden) tag = { text: "Bị ẩn", tone: tones.danger };
  else if (notStarted) tag = { text: "Sắp bắt đầu", tone: tones.info };

  let line;
  if (hidden) line = "Bị ẩn do vi phạm · mở để xem lý do";
  else if (!open) line = closedLabel(c);
  else if (notStarted) line = `Bắt đầu nhận ${start.format("DD/MM")}`;
  else
    line = daysLeft
      ? `Nhận tới ${end.format("DD/MM")} · còn ${daysLeft} ngày`
      : `Nhận tới hết hôm nay ${end.format("DD/MM")}`;

  // Đã trôi qua bao nhiêu phần thời gian nhận đồ (chỉ chiến dịch đang nhận)
  const total = end.diff(start, "minute");
  const progress =
    open && !notStarted && total > 0
      ? Math.min(1, Math.max(0, dayjs().diff(start, "minute") / total))
      : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[campaignTitleOf(c), tag?.text, line]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.thumb}>
        <RemoteImage
          icon="heart-outline"
          source={{ uri: c.coverUrl }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {campaignTitleOf(c)}
        </Text>
        <View style={styles.metaRow}>
          {tag ? (
            <Text
              style={[
                styles.tag,
                { color: tag.tone.fg, backgroundColor: tag.tone.bg },
              ]}
            >
              {tag.text}
            </Text>
          ) : null}
          <Text
            style={[
              styles.muted,
              styles.flex,
              urgent && styles.urgent,
              hidden && styles.hiddenText,
            ]}
            numberOfLines={1}
          >
            {line}
          </Text>
        </View>
        {progress !== null ? (
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                urgent && styles.fillUrgent,
                { width: `${Math.round(progress * 100)}%` },
              ]}
            />
          </View>
        ) : null}
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={colors.textSecondary}
        style={styles.chevron}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  pressed: { opacity: 0.8 },
  thumb: {
    width: 72,
    height: 72,
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  info: { flex: 1, gap: spacing.xs },
  flex: { flex: 1 },
  title: { ...textStyles.heading, color: colors.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  tag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    ...textStyles.label,
    fontFamily: fonts.semibold,
  },
  muted: { ...textStyles.caption, color: colors.textSecondary },
  urgent: { color: tones.warning.fg, fontFamily: fonts.semibold },
  hiddenText: { color: colors.error },
  track: {
    height: 4,
    marginTop: 2,
    overflow: "hidden",
    borderRadius: 2,
    backgroundColor: colors.neutral,
  },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
  fillUrgent: { backgroundColor: colors.secondary },
  chevron: { alignSelf: "center" },
});
