import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { refreshActive } from "@/lib/query/refresh";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { NoteBox } from "@/components/ui/NoteBox";
import { useAuthStore } from "@/stores/authStore";
import { showToast } from "@/utils/toast";
import { ORDER_STATUS } from "@/constants/order";
import { useOrder, useTracking } from "../hooks/useOrders";
import { toDate } from "../utils/time";
import {
  formatEventTime,
  ghnTrackingUrl,
  GHN_PUBLIC_TRACKING,
  trackingEventLabel as eventLabel,
} from "../utils/orderRules";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/orders");
const DONE_STATUSES = [ORDER_STATUS.DELIVERED, ORDER_STATUS.COMPLETED];

// BR-12 · Theo dõi vận chuyển (bình thường / có sự cố). Mốc mới nhất ở trên
export default function TrackingScreen() {
  const { id } = useLocalSearchParams();
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const order = useOrder(id);
  const tracking = useTracking(id);

  if (!isAuthed) return <Redirect href="/login" />;

  const header = <AppHeader title="Theo dõi vận chuyển" onBack={goBack} />;
  if (tracking.isPending || order.isPending) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      </Screen>
    );
  }
  if (tracking.isError) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        <ErrorBox message={tracking.error.message}>
          <Button
            title="Thử lại"
            variant="secondary"
            onPress={() => tracking.refetch()}
          />
        </ErrorBox>
      </Screen>
    );
  }

  const t = tracking.data;
  const events = t.events ?? [];
  const code = t.ghnTrackingCode;
  const latest = events[0];
  // Đã giao: theo trạng thái đơn, hoặc mốc GHN mới nhất là "delivered" (webhook về trước khi đơn đổi trạng thái)
  const delivered =
    DONE_STATUSES.includes(t.status ?? order.data?.status) ||
    latest?.status?.toLowerCase() === "delivered";
  const deliveredAt =
    t.deliveredAt ??
    order.data?.deliveredAt ??
    (delivered ? latest?.timestamp : null);
  // GHN (sandbox) không gửi mốc nào → dựng hành trình từ các mốc ReHome đã ghi trên đơn, thay vì để trống
  // "Chưa có cập nhật" ngay dưới dòng "Đã giao thành công" (mâu thuẫn)
  const o = order.data ?? {};
  const fallback = events.length
    ? []
    : [
        o.completedAt && { label: "Đơn hoàn thành", at: o.completedAt },
        deliveredAt && { label: "Giao hàng thành công", at: deliveredAt },
        o.paidAt && { label: "Đã thanh toán", at: o.paidAt },
        o.createdAt && { label: "Đặt hàng", at: o.createdAt },
      ].filter(Boolean);
  const timeline = events.length
    ? events.map((e) => ({
        label: eventLabel(e),
        at: e.timestamp,
        location: e.location,
      }))
    : fallback;

  const copyCode = async () => {
    await Clipboard.setStringAsync(code);
    showToast("Đã sao chép mã vận đơn");
  };

  const footer = (
    <View style={styles.footerRow}>
      <Button
        title="Xem chi tiết đơn"
        variant={GHN_PUBLIC_TRACKING && code ? "secondary" : "primary"}
        onPress={() => router.replace(`/orders/${id}`)}
        style={styles.flex}
      />
      {GHN_PUBLIC_TRACKING && code ? (
        <Button
          title="Xem trên GHN"
          onPress={() => Linking.openURL(ghnTrackingUrl(code))}
          style={styles.flex}
        />
      ) : null}
    </View>
  );

  return (
    <Screen
      onRefresh={refreshActive}
      scroll
      header={header}
      footer={footer}
      contentStyle={styles.content}
    >
      <View style={styles.top}>
        <Text style={styles.orderNo}>Đơn {order.data?.orderNo}</Text>
        {delivered ? (
          // Đã giao → nói kết quả, không còn "Dự kiến giao" (dễ hiểu nhầm là chưa tới)
          <View style={styles.doneRow}>
            <Ionicons
              name="checkmark-circle"
              size={16}
              color={colors.primary}
            />
            <Text style={styles.done}>
              Đã giao thành công
              {deliveredAt
                ? ` lúc ${toDate(deliveredAt).format("HH:mm · DD/MM/YYYY")}`
                : ""}
            </Text>
          </View>
        ) : (
          <Text style={styles.muted}>
            {t.hasIssue && latest
              ? `Chưa có cập nhật mới từ ${toDate(latest.timestamp).format("DD/MM")}`
              : t.expectedDeliveryDate
                ? `Dự kiến giao ${toDate(t.expectedDeliveryDate).format("DD/MM/YYYY")}`
                : ""}
          </Text>
        )}
      </View>

      {code ? (
        // Mã vận đơn tách hàng riêng: mã GHN dài (vd. LOCAL-DEMO-ORDER-…) từng tràn ra ngoài màn hình
        <Pressable
          onPress={copyCode}
          accessibilityRole="button"
          accessibilityLabel={`Mã vận đơn GHN ${code}, bấm để sao chép`}
          style={({ pressed }) => [styles.codeBox, pressed && styles.pressed]}
        >
          <Ionicons name="cube-outline" size={20} color={colors.accent} />
          <View style={styles.flex}>
            <Text style={styles.muted}>Mã vận đơn · Giao Hàng Nhanh</Text>
            <Text style={styles.code} numberOfLines={1} ellipsizeMode="middle">
              {code}
            </Text>
          </View>
          <Ionicons name="copy-outline" size={18} color={colors.accent} />
        </Pressable>
      ) : null}

      {t.hasIssue ? (
        <View style={styles.issue}>
          <Text style={styles.issueTitle}>Đơn này đang có vấn đề</Text>
          <Text style={styles.text}>
            {t.issueNote ??
              "GHN chưa giao được hàng. Nếu không giao được, kiện hàng trả về địa điểm ký gửi và tiền hoàn vào ví bạn."}
          </Text>
        </View>
      ) : null}

      {timeline.length ? (
        <View>
          <Text style={styles.section}>HÀNH TRÌNH ĐƠN HÀNG</Text>
          {timeline.map((e, i) => {
            const last = i === timeline.length - 1;
            return (
              <View key={`${e.at}-${i}`} style={styles.event}>
                <View style={styles.rail}>
                  {/* Mốc mới nhất: chấm xanh có viền sáng; mốc cũ: chấm xám (như Shopee / GHN) */}
                  <View style={[styles.dot, i === 0 && styles.dotNow]} />
                  {!last ? <View style={styles.line} /> : null}
                </View>
                <View style={styles.eventBody}>
                  <View style={styles.eventHead}>
                    <Text style={[styles.eventTitle, i === 0 && styles.strong]}>
                      {e.label}
                    </Text>
                    <Text style={styles.muted}>{formatEventTime(e.at)}</Text>
                  </View>
                  {e.location ? (
                    <Text style={styles.muted}>{e.location}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.muted}>Chưa có cập nhật từ GHN.</Text>
      )}

      <NoteBox>
        {events.length
          ? "Hành trình do GHN cập nhật. Kéo xuống để tải lại."
          : "GHN chưa gửi chi tiết hành trình — đang hiện các mốc ReHome ghi nhận trên đơn. Kéo xuống để tải lại."}
      </NoteBox>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  content: { gap: spacing.lg },
  flex: { flex: 1 },
  footerRow: { flexDirection: "row", gap: spacing.md },
  top: {
    gap: spacing.xs,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  orderNo: { ...textStyles.heading, color: colors.text },
  pressed: { opacity: 0.7 },
  codeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  code: { ...textStyles.body, fontFamily: fonts.semibold, color: colors.text },
  section: {
    marginBottom: spacing.md,
    ...textStyles.label,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
  },
  text: { ...textStyles.body, color: colors.text },
  muted: { ...textStyles.caption, color: colors.textSecondary },
  strong: { fontFamily: fonts.semibold },
  issue: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.input,
  },
  issueTitle: { ...textStyles.heading, color: colors.text },
  event: { flexDirection: "row", gap: spacing.md },
  rail: { width: 16, alignItems: "center" },
  dot: {
    width: 10,
    height: 10,
    marginTop: 5,
    borderRadius: 5,
    backgroundColor: colors.neutral,
  },
  dotNow: {
    width: 16,
    height: 16,
    marginTop: 2,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: colors.highlight,
    backgroundColor: colors.primary,
  },
  doneRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  done: {
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: colors.neutral,
    marginVertical: 2,
  },
  eventBody: { flex: 1, gap: 2, paddingBottom: spacing.lg },
  eventHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  eventTitle: { flex: 1, ...textStyles.body, color: colors.text },
});
