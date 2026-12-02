import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Redirect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  TX_STATUS,
  TX_STATUS_LABEL,
  TX_STATUS_TONE,
} from "@/constants/wallet";
import { useAuthStore } from "@/stores/authStore";
import { formatVnd } from "@/utils/money";
import { toDate } from "@/features/orders/utils/time";
import { usePayouts } from "../hooks/useWallet";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/wallet");

// Biểu tượng + màu theo trạng thái yêu cầu rút
const LOOK = {
  [TX_STATUS.PENDING]: { icon: "time-outline", tone: tones.warning },
  [TX_STATUS.PROCESSING]: { icon: "sync-outline", tone: tones.info },
  [TX_STATUS.SUCCESS]: { icon: "checkmark-circle-outline", tone: tones.success },
  [TX_STATUS.FAILED]: { icon: "close-circle-outline", tone: tones.danger },
};

// Một yêu cầu rút: thẻ có biểu tượng trạng thái · số tiền · mã + giờ · nhãn trạng thái màu.
// Còn đang chờ / xử lý → viền đậm cho dễ thấy (tiền đang bị khoá)
function PayoutCard({ item }) {
  const look = LOOK[item.status] ?? LOOK[TX_STATUS.PENDING];
  const open =
    item.status === TX_STATUS.PENDING || item.status === TX_STATUS.PROCESSING;
  return (
    <Pressable
      onPress={() => router.push(`/wallet/payouts/${item.id}`)}
      style={({ pressed }) => [
        styles.card,
        open && styles.cardOpen,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.icon, { backgroundColor: look.tone.bg }]}>
        <Ionicons name={look.icon} size={20} color={look.tone.fg} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.amount}>{formatVnd(item.amount)}</Text>
        <Text style={styles.muted}>
          {[item.code, toDate(item.createdAt).format("HH:mm DD/MM/YYYY")]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      <StatusChip
        label={TX_STATUS_LABEL[item.status] ?? item.status}
        tone={TX_STATUS_TONE[item.status] ?? "neutral"}
      />
      <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
    </Pressable>
  );
}

// Danh sách yêu cầu rút tiền (API 78)
export default function PayoutListScreen() {
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = usePayouts();
  if (!isAuthed) return <Redirect href="/login" />;

  const list = query.data ?? [];
  const openCount = list.filter(
    (p) => p.status === TX_STATUS.PENDING || p.status === TX_STATUS.PROCESSING,
  ).length;

  return (
    <Screen
      header={<AppHeader title="Yêu cầu rút tiền" onBack={goBack} />}
      padded={false}
    >
      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PayoutCard item={item} />}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        ListHeaderComponent={
          openCount ? (
            <Text style={styles.hint}>
              {openCount} yêu cầu đang xử lý. Tiền của yêu cầu này đang được
              khoá trong ví tới khi ReHome chuyển xong.
            </Text>
          ) : null
        }
        ListEmptyComponent={
          query.isPending ? (
            <ActivityIndicator style={styles.loading} color={colors.primary} />
          ) : query.isError ? (
            <ErrorBox message={query.error.message}>
              <Button
                title="Thử lại"
                variant="secondary"
                onPress={() => query.refetch()}
              />
            </ErrorBox>
          ) : (
            <EmptyState
              icon="cash-outline"
              title="Chưa có yêu cầu rút tiền nào"
              description="Khi ví có tiền khả dụng, bấm Rút tiền ở màn Ví để chuyển về tài khoản của bạn."
            />
          )
        }
        contentContainerStyle={styles.list}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage)
            query.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={query.refetch}
            colors={[colors.primary]}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  list: { flexGrow: 1, padding: spacing.lg },
  gap: { height: spacing.sm },
  flex: { flex: 1, gap: 2 },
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
  cardOpen: { borderWidth: 1.5, borderColor: tones.warning.fg },
  pressed: { opacity: 0.7 },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  amount: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  muted: { ...textStyles.caption, color: colors.textSecondary },
  hint: {
    ...textStyles.caption,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
});
