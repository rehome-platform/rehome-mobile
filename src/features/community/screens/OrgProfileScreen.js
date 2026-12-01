import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { refreshActive } from "@/lib/query/refresh";
import { AppHeader } from "@/components/ui/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { formatNumber } from "@/utils/money";
import { ChipGroup } from "@/components/ui/ChipGroup";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { MoreMenuButton } from "@/components/ui/MoreMenuButton";
import { useAuthStore } from "@/stores/authStore";
import { askLogin } from "@/utils/askLogin";
import { REPORT_TARGET } from "@/constants/community";
import {
  useFeed,
  useOrgCampaigns,
  useOrganization,
  useToggleFollow,
  useToggleLike,
} from "../hooks/useCommunity";
import { mapsUrl, orgSubtitle } from "../utils/communityRules";
import { CONVERSATION_TYPE } from "@/constants/chat";
import { useOpenConversation } from "@/features/chat/hooks/useChat";
import { CampaignCard } from "../components/CampaignCard";
import { PostCard } from "../components/PostCard";
import { VerifiedBadge } from "../components/VerifiedBadge";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/community");

// CD-03 · Hồ sơ tổ chức (công khai). Chỉ tổ chức đã xác minh — 404 = không còn hoạt động
export default function OrgProfileScreen() {
  const { id } = useLocalSearchParams();
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = useOrganization(id);
  const campaigns = useOrgCampaigns(id);
  const posts = useFeed(null, { orgId: id });
  const toggleFollow = useToggleFollow();
  const toggleLike = useToggleLike();
  const { open: openChat, isOpening } = useOpenConversation();
  const [tab, setTab] = useState("CAMPAIGNS");
  const o = query.data;
  const here = `/organizations/${id}`;
  const needLogin = () =>
    askLogin(
      here,
      "Đăng nhập để tương tác",
      "Đăng nhập để theo dõi, nhắn tin và báo cáo.",
    );

  const header = (
    <AppHeader
      title="Tổ chức"
      onBack={goBack}
      right={
        o ? (
          <MoreMenuButton
            title={o.displayName}
            actions={[
              {
                text: "Báo cáo tổ chức",
                destructive: true,
                onPress: () =>
                  isAuthed
                    ? router.push({
                        pathname: "/report",
                        params: {
                          targetType: REPORT_TARGET.ORGANIZATION_ACCOUNT,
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
          <EmptyState
            icon="business-outline"
            title="Tổ chức không còn hoạt động trên ReHome"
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

  const point = o.donationPoint ?? {};
  const campaignList = campaigns.data ?? [];
  const postList = posts.data ?? [];
  const chips = [
    {
      value: "CAMPAIGNS",
      label: `Chiến dịch · ${o.campaignCount ?? campaignList.length}`,
    },
    { value: "POSTS", label: `Bài viết · ${o.postCount ?? postList.length}` },
  ];

  return (
    <Screen onRefresh={refreshActive} scroll header={header} contentStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.head}>
          <Avatar
            uri={o.logoUrl}
            name={o.displayName}
            size={72}
            initialOf="first"
            viewable
          />
          <View style={styles.flex}>
            <Text style={styles.name}>{o.displayName}</Text>
            <VerifiedBadge />
            <Text style={styles.muted}>{orgSubtitle(o)}</Text>
          </View>
        </View>

        <View style={styles.stats}>
          <Stat value={o.followerCount} label="Theo dõi" />
          <Stat
            value={o.campaignCount ?? campaignList.length}
            label="Chiến dịch"
          />
          <Stat value={o.postCount ?? postList.length} label="Bài viết" />
        </View>

        <View style={styles.actions}>
          <Button
            title={o.isFollowing ? "Đang theo dõi" : "Theo dõi"}
            variant={o.isFollowing ? "neutral" : "primary"}
            icon={
              <Ionicons
                name={o.isFollowing ? "checkmark" : "add"}
                size={18}
                color={o.isFollowing ? colors.text : colors.onPrimary}
              />
            }
            onPress={() =>
              isAuthed
                ? toggleFollow.mutate({ orgId: id, following: o.isFollowing })
                : needLogin()
            }
            style={styles.actionBtn}
          />
          {/* Tạo / lấy hội thoại cần gọi BE → hiện đang tải, tránh bấm nhầm nút khác rồi mới bị chuyển màn */}
          <Button
            title="Nhắn tin"
            variant={o.isFollowing ? "primary" : "secondary"}
            loading={isOpening}
            onPress={() =>
              openChat({
                type: CONVERSATION_TYPE.MEMBER_ORGANIZATION,
                counterpartId: id,
                from: here,
              })
            }
            style={styles.actionBtn}
          />
        </View>

        {o.description ? (
          <Text style={styles.text}>{o.description}</Text>
        ) : null}
      </View>

      {point.address || point.receivingHours ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Nơi nhận đồ</Text>
          {point.address ? (
            <InfoLine icon="location-outline" text={point.address} />
          ) : null}
          {point.receivingHours ? (
            <InfoLine icon="time-outline" text={point.receivingHours} />
          ) : null}
          {point.address ? (
            <Pressable
              style={({ pressed }) => [
                styles.direction,
                pressed && styles.pressed,
              ]}
              accessibilityRole="link"
              onPress={() => Linking.openURL(mapsUrl(point))}
            >
              <Ionicons
                name="navigate-outline"
                size={18}
                color={colors.primary}
              />
              <Text style={styles.directionText}>Chỉ đường</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <ChipGroup options={chips} value={tab} onChange={setTab} />

      {tab === "CAMPAIGNS" ? (
        campaigns.isPending ? (
          <ActivityIndicator color={colors.primary} />
        ) : campaignList.length ? (
          campaignList.map((c) => (
            <CampaignCard
              key={c.id}
              campaign={c}
              showOrg={false}
              onPress={() => router.push(`/campaigns/${c.id}`)}
            />
          ))
        ) : (
          <Text style={styles.empty}>Tổ chức chưa có chiến dịch nào.</Text>
        )
      ) : posts.isPending ? (
        <ActivityIndicator color={colors.primary} />
      ) : postList.length ? (
        <>
          {postList.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              onPress={() => router.push(`/posts/${p.id}`)}
              onPressOrg={() => {}}
              onLike={() =>
                isAuthed
                  ? toggleLike.mutate({ id: p.id, liked: p.likedByMe })
                  : needLogin()
              }
            />
          ))}
          {posts.hasNextPage ? (
            <Button
              title="Xem thêm bài viết"
              variant="text"
              loading={posts.isFetchingNextPage}
              onPress={() => posts.fetchNextPage()}
            />
          ) : null}
        </>
      ) : (
        <Text style={styles.empty}>Tổ chức chưa đăng bài viết nào.</Text>
      )}
    </Screen>
  );
}

// Số liệu dưới tên tổ chức. BE chưa trả số → ẩn ô đó
function Stat({ value, label }) {
  if (value == null) return null;
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{formatNumber(value) || "0"}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

function InfoLine({ icon, text }) {
  return (
    <View style={styles.infoLine}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={[styles.text, styles.flex]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  content: { gap: spacing.lg },
  flex: { flex: 1, gap: 2 },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.neutral,
    backgroundColor: colors.surface,
  },
  cardTitle: { ...textStyles.heading, color: colors.text },
  stats: {
    flexDirection: "row",
    paddingVertical: spacing.sm,
    borderRadius: radius.input,
    backgroundColor: colors.background,
  },
  stat: { flex: 1, alignItems: "center" },
  statValue: { ...textStyles.heading, fontFamily: fonts.bold, color: colors.text },
  actionBtn: { flex: 1, paddingHorizontal: spacing.sm },
  infoLine: { flexDirection: "row", gap: spacing.sm },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  name: { ...textStyles.title, color: colors.text },
  actions: { flexDirection: "row", gap: spacing.md },
  text: { ...textStyles.body, color: colors.text },
  muted: { ...textStyles.caption, color: colors.textSecondary },
  direction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    minHeight: 44,
    borderRadius: radius.input,
    backgroundColor: colors.highlight,
  },
  directionText: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  pressed: { opacity: 0.7 },
  empty: {
    ...textStyles.body,
    color: colors.textSecondary,
    textAlign: "center",
    paddingVertical: spacing.lg,
  },
});
