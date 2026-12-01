import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { ChatButton } from "@/features/chat/components/ChatButton";
import { BellButton } from "@/features/notifications/components/BellButton";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuthStore } from "@/stores/authStore";
import { useDraftCount } from "@/features/consignment/hooks/usePendingFormCount";
import { Ionicons } from "@expo/vector-icons";
import { usePendingDegradedCases } from "@/features/withdrawals/hooks/useDegradedCases";
import { MyConsignSection } from "@/features/consignment/components/MyConsignSection";

export default function ConsignTabScreen() {
  const status = useAuthStore((s) => s.status);
  return status === "authenticated" ? <MemberConsign /> : <GuestConsign />;
}

function GuestConsign() {
  return (
    <Screen edges={["top"]} header={<AppHeader title="Ký gửi" />}>
      <EmptyState
        icon="cube-outline"
        title="Đăng nhập để ký gửi"
        description="Gửi đồ cũ tới địa điểm ký gửi ReHome: nhân viên kiểm định, chụp ảnh và bán hộ bạn. Tiền về ví khi đơn hoàn thành."
      >
        <Button title="Đăng nhập" onPress={() => router.push("/login")} />
        <Button
          title="Tạo tài khoản"
          variant="secondary"
          onPress={() => router.push("/register")}
        />
      </EmptyState>
    </Screen>
  );
}

// Tab Ký gửi của Member: "Đồ ký gửi của tôi" theo hành trình (Chờ duyệt → Mang tới → Đang bán → Chờ xử lý → Đã bán → Kết thúc)
function MemberConsign() {
  return (
    <Screen
      edges={["top"]}
      padded={false}
      header={
        <AppHeader
          title="Ký gửi"
          right={
            <View style={styles.headerActions}>
              <BellButton />
              <ChatButton />
            </View>
          }
        />
      }
      footer={<CreateFormButton />}
    >
      <MyConsignSection
        banner={
          <>
            <DegradedBanner />
            <DraftBanner />
          </>
        }
      />
    </Screen>
  );
}

// Phase 5 (0.4 #13): có món bị hỏng chờ chọn cách đền → dải nhắc đầu tab
function DegradedBanner() {
  const query = usePendingDegradedCases();
  const list = query.data ?? [];
  if (!list.length) return null;
  return (
    <Pressable
      onPress={() => router.push(`/degraded-cases/${list[0].id}`)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.alert, pressed && styles.pressed]}
    >
      <Ionicons name="alert-circle" size={20} color={colors.error} />
      <Text style={styles.alertText}>
        {list.length > 1
          ? `${list.length} món của bạn bị hỏng khi trả về địa điểm ký gửi — chọn cách đền`
          : `${list[0].productName} bị hỏng khi trả về địa điểm ký gửi — chọn cách đền`}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={colors.text} />
    </Pressable>
  );
}

// Có món đã "Lưu món" nhưng chưa gửi (nháp trên server) → dải nhắc, bấm mở lại Ký gửi món mới (tự tải nháp).
// Quay lại tab (vừa lưu / gửi / xoá nháp) → đếm lại
function DraftBanner() {
  const query = useDraftCount();
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );
  const count = query.data ?? 0;
  if (!count) return null;
  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: "/consign-forms/new", params: { drafts: 1 } })
      }
      accessibilityRole="button"
      style={({ pressed }) => [styles.draft, pressed && styles.pressed]}
    >
      <View style={styles.draftIcon}>
        <Ionicons name="document-text-outline" size={22} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.alertText}>
          {count} món nháp chưa gửi
        </Text>
        <Text style={styles.draftSub}>Xem lại rồi gửi để ReHome duyệt
        </Text>
      </View>
      <Text style={styles.draftAction}>Gửi tiếp</Text>
    </Pressable>
  );
}

// Nút lớn "Ký gửi món mới" ở chân tab (luôn hiện) — cùng kiểu "Tạo chiến dịch mới" / "Đăng bài mới" của tổ chức;
// header chỉ giữ nút icon. Số yêu cầu chờ tối đa do Admin cấu hình → không tự chặn, BE báo từng món khi gửi
function CreateFormButton() {
  return (
    <Button
      title="Ký gửi món mới"
      onPress={() => router.push("/consign-forms/new")}
    />
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  pressed: { opacity: 0.8 },
  alert: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.error,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  alertText: {
    flex: 1,
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  flex: { flex: 1 },
  draft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.highlight,
  },
  draftIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  draftSub: { ...textStyles.caption, color: colors.textSecondary },
  draftAction: {
    overflow: "hidden",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.onPrimary,
  },
});
