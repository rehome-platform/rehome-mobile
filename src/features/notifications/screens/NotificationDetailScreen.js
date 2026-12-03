import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { refreshActive } from "@/lib/query/refresh";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { useAuthStore } from "@/stores/authStore";
import {
  NOTIFICATION_ICON,
  NOTIFICATION_TARGET as T,
} from "@/constants/notification";
import {
  useMarkNotification,
  useNotifications,
} from "../hooks/useNotifications";
import { notificationRoute } from "../utils/notificationRoute";

// Nút mở bản ghi liên quan, theo loại đích
const TARGET_LABEL = {
  [T.ORDER]: "Xem đơn hàng",
  [T.RETURN_REQUEST]: "Xem yêu cầu trả hàng",
  [T.WITHDRAWAL]: "Xem yêu cầu rút hàng",
  [T.PRODUCT]: "Xem món ký gửi",
  [T.CONSIGNMENT_FORM]: "Xem yêu cầu ký gửi",
  [T.CONSIGNMENT_RECEIPT]: "Xem biên nhận",
  [T.PAYOUT]: "Xem yêu cầu rút tiền",
  [T.WALLET]: "Mở ví ReHome",
  [T.CAMPAIGN]: "Xem chiến dịch",
  [T.POST]: "Xem bài viết",
  [T.ORGANIZATION]: "Xem hồ sơ tổ chức",
  [T.LEGAL_CHANGE]: "Xem yêu cầu đổi pháp lý",
};

// 3.13.4 · Chi tiết thông báo: nội dung đầy đủ, giờ nhận, nút mở bản ghi liên quan (nếu có).
// Mở màn = đánh dấu đã đọc. Thông báo không có đích (chỉ để báo) → không có nút.
// BE chưa có GET /notifications/{id} → lấy từ danh sách đã tải (màn danh sách luôn mở trước)
export default function NotificationDetailScreen({
  viewer = "member",
  backHref = "/notifications",
}) {
  const { id } = useLocalSearchParams();
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = useNotifications();
  const { markRead } = useMarkNotification();
  const n = (query.data ?? []).find((x) => x.id === id);

  useEffect(() => {
    if (n && !n.isRead) markRead(n.id);
  }, [n?.id]);

  if (!isAuthed) return <Redirect href="/login" />;

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace(backHref);
  const header = <AppHeader title="Thông báo" onBack={goBack} />;

  if (!n) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        {query.isPending ? (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        ) : query.isError ? (
          // Lỗi tải (mất mạng / máy chủ) ≠ "không tìm thấy" → báo đúng lỗi + thử lại
          <ErrorBox message={query.error.message}>
            <Button
              title="Thử lại"
              variant="secondary"
              onPress={() => query.refetch()}
            />
          </ErrorBox>
        ) : (
          <EmptyState
            icon="notifications-off-outline"
            title="Không tìm thấy thông báo"
            description="Thông báo có thể đã cũ hoặc không còn nữa."
          />
        )}
      </Screen>
    );
  }

  const href = notificationRoute(n, viewer);
  // Tổ chức: thông báo lượt quyên góp (có kho) mở thẳng danh sách lượt của kho đó → nút ghi đúng nơi sẽ tới
  const buttonLabel =
    viewer === "org" && n.targetType === T.CAMPAIGN && n.warehouseId
      ? "Xem lượt quyên góp"
      : (TARGET_LABEL[n.targetType] ?? "Xem chi tiết");
  const tone = toneOf(n.title);
  // "… Áo len Mango. Lý do: Ảnh mờ…" → tách lý do ra khung riêng cho dễ đọc
  const [main, reason] = splitReason(n.body || "Không có nội dung thêm.");
  return (
    <Screen
      onRefresh={refreshActive}
      scroll
      header={header}
      footer={
        href ? (
          <Button title={buttonLabel} onPress={() => router.push(href)} />
        ) : null
      }
      contentStyle={styles.content}
    >
      <View style={styles.card}>
        <View style={[styles.icon, { backgroundColor: tone.bg }]}>
          <Ionicons
            name={NOTIFICATION_ICON[n.type] ?? "notifications-outline"}
            size={28}
            color={tone.fg}
          />
        </View>
        <Text style={styles.title}>{n.title}</Text>
        <Text style={styles.time}>
          {dayjs(n.createdAt).format("HH:mm · DD/MM/YYYY")}
        </Text>
        <View style={styles.divider} />
        <Text style={styles.body}>{main}</Text>
        {reason ? (
          <View style={[styles.reason, { borderLeftColor: tone.fg }]}>
            <Text style={[styles.reasonLabel, { color: tone.fg }]}>Lý do</Text>
            <Text style={styles.body}>{reason}</Text>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

// Màu theo nội dung: tin xấu (từ chối, huỷ, hết hạn…) đỏ · tin vui (duyệt, lên sàn, đã bán…) xanh · còn lại trung tính
const BAD =
  /từ chối|huỷ|hủy|hết hạn|quá hạn|vi phạm|thất bại|bị khoá|bị khóa|hỏng/i;
const GOOD =
  /được duyệt|đã duyệt|lên sàn|đã bán|thành công|hoàn tất|đã nhận|cộng tiền|xác minh|bàn giao|quyên góp mới/i;
const toneOf = (title = "") =>
  BAD.test(title)
    ? tones.danger
    : GOOD.test(title)
      ? tones.success
      : tones.info;

const splitReason = (text) => {
  const i = text.indexOf("Lý do:");
  if (i < 0) return [text, null];
  const main = text.slice(0, i).trim().replace(/[.:]$/, "");
  return [main, text.slice(i + "Lý do:".length).trim()];
};

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  content: { gap: spacing.md },
  card: {
    alignItems: "center",
    gap: spacing.xs,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  icon: {
    width: 56,
    height: 56,
    marginBottom: spacing.xs,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 28,
  },
  title: { ...textStyles.heading, color: colors.text, textAlign: "center" },
  time: { ...textStyles.caption, color: colors.textSecondary },
  divider: {
    alignSelf: "stretch",
    height: 1,
    marginVertical: spacing.sm,
    backgroundColor: colors.neutral,
  },
  body: {
    alignSelf: "stretch",
    ...textStyles.body,
    color: colors.text,
    lineHeight: 22,
  },
  reason: {
    alignSelf: "stretch",
    gap: 2,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderLeftWidth: 3,
    borderRadius: radius.input,
    backgroundColor: colors.background,
  },
  reasonLabel: { ...textStyles.caption, fontFamily: fonts.semibold },
});
