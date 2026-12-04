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
  const deliveredAt = t.deliveredAt ?? (delivered ? latest?.timestamp : null);

  const copyCode = async () => {
    await Clipboard.setStringAsync(code);
    showToast("Đã sao chép mã vận đơn");
  };

  const footer = (
    <View style={styles.footerRow}>
      <Button
        title="Xem chi tiết đơn"
        variant="secondary"
        onPress={() => router.replace(`/orders/${id}`)}
        style={styles.flex}
      />
      {code ? (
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
        <View style={styles.topRow}>
          <Text style={styles.orderNo}>Đơn {order.data?.orderNo}</Text>
          {code ? (
            <Pressable
              onPress={copyCode}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Sao chép mã vận đơn"
            >
              <Text style={styles.code}>GHN · {code}</Text>
            </Pressable>
          ) : null}
        </View>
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

      {t.hasIssue ? (
        <View style={styles.issue}>
          <Text style={styles.issueTitle}>Đơn này đang có vấn đề</Text>
          <Text style={styles.text}>
            {t.issueNote ??
              "GHN chưa giao được hàng. Nếu không giao được, kiện hàng trả về địa điểm ký gửi và tiền hoàn vào ví bạn."}
          </Text>
        </View>
      ) : null}

      {events.length ? (
        <View>
          {events.map((e, i) => {
            const last = i === events.length - 1;
            return (
              <View key={`${e.timestamp}-${i}`} style={styles.event}>
                <View style={styles.rail}>
                  {/* Mốc mới nhất: chấm xanh có viền sáng; mốc cũ: chấm xám (như Shopee / GHN) */}
                  <View style={[styles.dot, i === 0 && styles.dotNow]} />
                  {!last ? <View style={styles.line} /> : null}
                </View>
                <View style={styles.eventBody}>
                  <View style={styles.eventHead}>
                    <Text style={[styles.eventTitle, i === 0 && styles.strong]}>
                      {eventLabel(e)}
                    </Text>
                    <Text style={styles.muted}>
                      {formatEventTime(e.timestamp)}
                    </Text>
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
        Hành trình do GHN cập nhật. Kéo xuống để tải lại, hoặc bấm "Xem trên
        GHN" để xem chi tiết hơn.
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
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  orderNo: { ...textStyles.heading, color: colors.text },
  code: {
    ...textStyles.body,
    color: colors.accent,
    textDecorationLine: "underline",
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
