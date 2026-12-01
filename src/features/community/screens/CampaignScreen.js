import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { StatusChip } from "@/components/ui/StatusChip";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { refreshActive } from "@/lib/query/refresh";
import { AppHeader } from "@/components/ui/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { MoreMenuButton } from "@/components/ui/MoreMenuButton";
import { useAuthStore } from "@/stores/authStore";
import { askLogin } from "@/utils/askLogin";
import { REPORT_TARGET } from "@/constants/community";
import { useCampaign } from "../hooks/useCommunity";
import {
  campaignDaysLeft,
  campaignTitleOf,
  isCampaignOpen,
  mapsUrl,
} from "../utils/communityRules";
import { VerifiedBadge } from "../components/VerifiedBadge";
import { CONVERSATION_TYPE } from "@/constants/chat";
import { useOpenConversation } from "@/features/chat/hooks/useChat";
import { usePhotoViewer } from "@/components/ui/PhotoViewer";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/community");

function Section({ icon, title, children }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={18} color={colors.primary} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

// CD-04 · Chiến dịch. Member tự mang đồ tới — không có nút "Quyên góp" (L-09)
export default function CampaignScreen() {
  const { id } = useLocalSearchParams();
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = useCampaign(id);
  const c = query.data;
  const { open: openChat, isOpening } = useOpenConversation();
  const { open: openPhoto, viewer } = usePhotoViewer();
  const here = `/campaigns/${id}`;
  const needLogin = () =>
    askLogin(
      here,
      "Đăng nhập để tương tác",
      "Đăng nhập để nhắn tin và báo cáo.",
    );

  const header = (
    <AppHeader
      title="Chiến dịch"
      onBack={goBack}
      right={
        c ? (
          <MoreMenuButton
            title="Chiến dịch"
            actions={[
              {
                text: "Báo cáo chiến dịch",
                destructive: true,
                onPress: () =>
                  isAuthed
                    ? router.push({
                        pathname: "/report",
                        params: {
                          targetType: REPORT_TARGET.CAMPAIGN,
                          targetId: id,
                        },
                      })
                    : needLogin(),
              },
            ]}
          />
        ) : null
      }
    />
  );

  if (query.isPending) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      </Screen>
    );
  }
  if (query.isError) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        {query.error.status === 404 ? (
          // 404: không tồn tại, hoặc bị ẩn do vi phạm (BE ee01f91 trả 404 cho Member/Guest)
          <EmptyState
            icon="megaphone-outline"
            title="Chiến dịch không còn hiển thị"
            description="Chiến dịch có thể đã bị gỡ hoặc tạm ẩn. Bạn xem các chiến dịch khác ở Cộng đồng nhé."
          />
        ) : (
          <ErrorBox message={query.error.message}>
            <Button
              title="Thử lại"
              variant="secondary"
              onPress={() => query.refetch()}
            />
          </ErrorBox>
        )}
      </Screen>
    );
  }

  const open = isCampaignOpen(c);
  const org = c.organization;

  const left = campaignDaysLeft(c);
  const places = c.places ?? [];
  const atReHome = places.some((p) => p.key !== "own"); // có điểm ký gửi ReHome nhận giúp
  // Một nơi nhận → nút Chỉ đường ở chân màn như cũ; nhiều nơi → mỗi nơi có "Chỉ đường" riêng ở mục bên dưới
  const footer = open ? (
    <View style={styles.footer}>
      <View style={styles.footerRow}>
        {places.length === 1 ? (
          <Button
            title="Chỉ đường"
            onPress={() => Linking.openURL(mapsUrl(places[0]))}
            style={styles.flex}
          />
        ) : null}
        <Button
          title="Nhắn tin"
          variant={places.length === 1 ? "secondary" : "primary"}
          loading={isOpening}
          onPress={() =>
            openChat({
              type: CONVERSATION_TYPE.MEMBER_ORGANIZATION,
              counterpartId: org?.id,
              draft: `Mình muốn hỏi về chiến dịch "${campaignTitleOf(c)}": `,
              from: here,
            })
          }
          style={styles.flex}
        />
      </View>
      <Text style={styles.caption}>
        {atReHome
          ? "Bạn tự mang đồ tới. Ở điểm ký gửi, ReHome nhận giúp và bàn giao cho tổ chức."
          : "Bạn tự mang đồ tới địa chỉ của tổ chức."}
      </Text>
    </View>
  ) : null;

  return (
    <Screen onRefresh={refreshActive} scroll padded={false} header={header} footer={footer}>
      {/* Có ảnh bìa → ảnh 16:9 bấm xem to; không có → dải thấp có biểu tượng, không chiếm nửa màn hình trống */}
      {c.coverUrl ? (
        <Pressable
          onPress={() => openPhoto([c.coverUrl])}
          accessibilityRole="imagebutton"
          accessibilityLabel="Xem ảnh bìa"
          style={styles.cover}
        >
          <RemoteImage
            source={{ uri: c.coverUrl }}
            icon="heart-outline"
            iconSize={40}
            style={StyleSheet.absoluteFill}
          />
        </Pressable>
      ) : (
        <View style={styles.noCover}>
          <Ionicons name="heart" size={40} color={colors.onPrimary} />
        </View>
      )}

      <View style={styles.body}>
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <StatusChip
              label={open ? "Đang nhận đồ" : "Đã đóng"}
              tone={open ? "success" : "neutral"}
            />
            {open ? (
              <StatusChip
                label={left > 0 ? `Còn ${left} ngày` : "Hết hạn hôm nay"}
                tone={left <= 3 ? "warning" : "neutral"}
              />
            ) : null}
          </View>
          <Text style={styles.title}>{campaignTitleOf(c)}</Text>
          {org ? (
            <Pressable
              onPress={() => router.push(`/organizations/${org.id}`)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.orgRow,
                pressed && styles.pressed,
              ]}
            >
              <Avatar
                uri={org.logoUrl}
                name={org.displayName}
                size={40}
                initialOf="first"
              />
              <View style={styles.flex}>
                <Text style={styles.strong}>{org.displayName}</Text>
                {org.verified ? <VerifiedBadge /> : null}
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
          ) : null}
        </View>

        <Section
          icon="calendar-outline"
          title={open ? "Nhận đồ tới hết" : "Đã đóng ngày"}
        >
          <Text style={styles.big}>
            {dayjs(c.endTime).format("DD/MM/YYYY")}
          </Text>
        </Section>

        {c.preferredItemTypes?.length ? (
          <Section icon="shirt-outline" title="Loại đồ đang cần">
            <View style={styles.chips}>
              {c.preferredItemTypes.map((t) => (
                <StatusChip key={t} label={t} tone="info" />
              ))}
            </View>
          </Section>
        ) : null}

        {c.description ? (
          <Section icon="document-text-outline" title="Mô tả">
            <Text style={styles.text}>{c.description}</Text>
          </Section>
        ) : null}

        {/* Nơi nhận của CHIẾN DỊCH: địa chỉ riêng tổ chức và / hoặc các điểm ký gửi ReHome; không bản đồ trong app (A13) */}
        {places.length ? (
          <Section icon="location-outline" title="Mang đồ tới đâu">
            {places.map((pl) => (
              <View key={pl.key} style={styles.place}>
                <View style={styles.placeHead}>
                  <Text style={[styles.strong, styles.flex]}>{pl.title}</Text>
                  {open && places.length > 1 ? (
                    <Text
                      style={styles.link}
                      onPress={() => Linking.openURL(mapsUrl(pl))}
                      accessibilityRole="link"
                    >
                      Chỉ đường
                    </Text>
                  ) : null}
                </View>
                {pl.address ? (
                  <Text style={styles.text}>{pl.address}</Text>
                ) : null}
                {pl.hours ? <Text style={styles.muted}>{pl.hours}</Text> : null}
              </View>
            ))}
          </Section>
        ) : null}
      </View>
      {viewer}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  flex: { flex: 1 },
  cover: { aspectRatio: 16 / 9, backgroundColor: colors.highlight },
  noCover: {
    height: 96,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  body: { gap: spacing.md, padding: spacing.lg },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  statusRow: { flexDirection: "row", gap: spacing.sm },
  title: { ...textStyles.title, color: colors.text },
  orgRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  pressed: { opacity: 0.7 },
  sectionTitle: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
  },
  big: { ...textStyles.heading, color: colors.text },
  text: { ...textStyles.body, color: colors.text },
  strong: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  muted: { ...textStyles.caption, color: colors.textSecondary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  place: {
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.background,
  },
  placeHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  link: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  footer: { gap: spacing.xs },
  footerRow: { flexDirection: "row", gap: spacing.md },
  caption: {
    ...textStyles.caption,
    color: colors.textSecondary,
    textAlign: "center",
  },
});
