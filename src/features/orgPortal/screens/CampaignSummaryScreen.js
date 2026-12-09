import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { NoteBox } from "@/components/ui/NoteBox";
import { ActionSheet } from "@/components/ui/ActionSheet";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { usePhotoViewer } from "@/components/ui/PhotoViewer";
import { showToast } from "@/utils/toast";
import { POST_LIMITS } from "@/constants/community";
import {
  campaignTitleOf,
  isCampaignOpen,
} from "@/features/community/utils/communityRules";
import { useMyCampaign } from "@/features/orgPortal/hooks/useMyCampaign";
import { useCampaignSummary } from "@/features/orgPortal/hooks/useCampaignSummary";
import { defaultPostPhotos } from "@/features/orgPortal/utils/campaignSummary";

const goBack = (id) => () =>
  router.canGoBack()
    ? router.back()
    : router.replace(`/org/my-campaigns/${id}`);

const COLLAPSED = 9; // số ảnh hiện trước khi bấm "Xem thêm"

const PHOTO_KIND_LABEL = {
  COVER: "Ảnh bìa",
  CONSIGNED: "Món ký gửi",
  DIRECT: "Qua quầy",
  NOTE: "Ảnh ghi chép",
};

// Một hướng nhận đồ: icon · tên · nhãn nguồn số liệu · số lượt lớn · dòng phụ
function SourceCard({ icon, title, verified, count, sub, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [styles.source, pressed && styles.pressed]}
    >
      <View style={styles.sourceIcon}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.strong}>{title}</Text>
        <View style={styles.sourceTagRow}>
          <Text
            style={[
              styles.sourceTag,
              verified ? styles.tagVerified : styles.tagSelf,
            ]}
          >
            {verified ? "✓ ReHome xác nhận" : "Tổ chức tự ghi"}
          </Text>
        </View>
        {sub ? <Text style={styles.caption}>{sub}</Text> : null}
      </View>
      <Text style={styles.sourceCount}>{count}</Text>
      {onPress ? (
        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.textSecondary}
        />
      ) : null}
    </Pressable>
  );
}

const pickupSub = (g) =>
  g.total
    ? [
        g.handedOver ? `${g.handedOver} đã nhận` : null,
        g.pendingPickup ? `${g.pendingPickup} đang chờ lấy tại kho` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Chưa có lượt nào";

// OC-09 · Tổng kết chiến dịch: số lượt theo 3 hướng nhận đồ + chọn ảnh → soạn bài đăng Cộng đồng (điền sẵn)
export default function CampaignSummaryScreen() {
  const { id } = useLocalSearchParams();
  const campaign = useMyCampaign(id);
  const c = campaign.data;
  const summary = useCampaignSummary(c);
  const s = summary.data;
  const [picked, setPicked] = useState(null); // null = dùng ảnh chọn sẵn
  const [showAll, setShowAll] = useState(false);
  const [pickWarehouse, setPickWarehouse] = useState(false);
  const { open: openPhoto, viewer } = usePhotoViewer();
  const { width } = useWindowDimensions();
  // Làm tròn xuống: số lẻ cộng dồn từng đẩy ảnh thứ 3 rớt xuống hàng → lưới chỉ còn 2 ảnh / hàng
  const tile = Math.floor((width - spacing.lg * 2 - spacing.sm * 2) / 3);

  const header = <AppHeader title="Tổng kết chiến dịch" onBack={goBack(id)} />;

  if (!c || !s) {
    const error = campaign.error ?? summary.error;
    return (
      <Screen header={header}>
        {error ? (
          <ErrorBox message={error.message}>
            <Button
              title="Thử lại"
              variant="secondary"
              onPress={() => {
                campaign.refetch();
                summary.refetch();
              }}
            />
          </ErrorBox>
        ) : (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        )}
      </Screen>
    );
  }

  const suggested = defaultPostPhotos(s);
  const selected = picked ?? suggested;
  const toggle = (url) => {
    if (selected.includes(url))
      return setPicked(selected.filter((u) => u !== url));
    // Đủ ảnh mà bấm thêm: báo rõ thay vì im lặng (người dùng tưởng app đơ)
    if (selected.length >= POST_LIMITS.MAX_PHOTOS)
      return showToast(
        `Tối đa ${POST_LIMITS.MAX_PHOTOS} ảnh — bỏ chọn một ảnh khác trước`,
      );
    setPicked([...selected, url]);
  };
  // Ảnh đồ vật (bìa, món ký gửi, qua quầy) lên trước; ảnh ghi chép (có thể có mặt người) xuống cuối
  const photos = [
    ...s.photos.filter((p) => p.kind !== "NOTE"),
    ...s.photos.filter((p) => p.kind === "NOTE"),
  ];
  // Nhiều ảnh: hiện 9 ảnh đầu + ảnh đang chọn, còn lại bấm "Xem thêm"
  const visible = showAll
    ? photos
    : photos.filter((p, i) => i < COLLAPSED || selected.includes(p.url));
  const hiddenCount = photos.length - visible.length;
  const open = isCampaignOpen(c);
  const kindWord = open ? "cập nhật" : "tổng kết";
  // Lượt qua quầy / món ký gửi nằm trong danh sách lượt của từng kho → 1 kho thì mở thẳng, nhiều kho thì
  // mở bảng chọn kho (ActionSheet — thay Alert xám chữ IN HOA của Android)
  const warehouses = c.warehouses ?? [];
  const goDonations = (w) =>
    router.push({
      pathname: "/org/my-campaigns/[id]/donations",
      params: { id, warehouseId: w.id },
    });
  const openDonations = () =>
    warehouses.length === 1
      ? goDonations(warehouses[0])
      : setPickWarehouse(true);
  const from = c.startTime ?? c.createdAt;

  const compose = () =>
    router.push({
      pathname: "/org/my-posts/new",
      params: { summaryOf: id, photos: JSON.stringify(selected) },
    });

  return (
    <Screen
      header={header}
      padded={false}
      footer={
        <Button
          title={`Soạn bài ${kindWord} đăng Cộng đồng`}
          onPress={compose}
          disabled={!s.totalDonations}
        />
      }
    >
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={summary.isRefetching}
            onRefresh={summary.refetch}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.gapXs}>
          <Text style={styles.title}>{campaignTitleOf(c)}</Text>
          <Text style={styles.muted}>
            {from ? `${dayjs(from).format("DD/MM/YYYY")} – ` : ""}
            {dayjs(c.endTime).format("DD/MM/YYYY")} ·{" "}
            {open ? "đang nhận đồ" : "đã đóng"}
          </Text>
        </View>

        {/* Con số chính + tách rõ phần ReHome xác nhận với phần tổ chức tự ghi */}
        <View style={styles.hero}>
          <Text style={styles.heroNumber}>{s.totalDonations}</Text>
          <Text style={styles.heroLabel}>lượt quyên góp</Text>
          <View style={styles.heroSplit}>
            <Text style={styles.heroSub}>
              ✓ ReHome xác nhận: {s.verifiedCount}
            </Text>
            {c.receiveAtOwnAddress ? (
              <Text style={styles.heroSub}>
                Tổ chức tự ghi: {s.ownAddress.total}
              </Text>
            ) : null}
          </View>
        </View>

        <Text style={styles.sectionTitle}>THEO HƯỚNG NHẬN ĐỒ</Text>
        <SourceCard
          icon="storefront-outline"
          title="Gửi qua quầy ReHome"
          verified
          count={s.direct.total}
          sub={pickupSub(s.direct)}
          onPress={s.direct.total ? openDonations : null}
        />
        <SourceCard
          icon="shirt-outline"
          title="Món ký gửi được quyên góp"
          verified
          count={s.consigned.total}
          sub={pickupSub(s.consigned)}
          onPress={s.consigned.total ? openDonations : null}
        />
        {c.receiveAtOwnAddress ? (
          <SourceCard
            icon="home-outline"
            title="Nhận tại địa chỉ của tổ chức"
            count={s.ownAddress.total}
            sub="Theo ghi chép tổ chức tự nhập"
            onPress={() =>
              router.push(`/org/my-campaigns/${id}/donation-notes`)
            }
          />
        ) : null}

        {photos.length ? (
          <>
            <View style={styles.photoHead}>
              <Text style={[styles.sectionTitle, styles.flex]}>
                ẢNH ĐĂNG KÈM · {selected.length}/{POST_LIMITS.MAX_PHOTOS}
              </Text>
              <Text
                style={styles.link}
                accessibilityRole="button"
                onPress={() => setPicked(selected.length ? [] : suggested)}
              >
                {selected.length ? "Bỏ chọn tất cả" : "Chọn gợi ý"}
              </Text>
            </View>
            <Text style={styles.caption}>
              Chạm để chọn · giữ để xem ảnh to
              {photos.some((p) => p.kind === "NOTE")
                ? ". Ảnh ghi chép không chọn sẵn vì có thể có mặt người tặng."
                : ""}
            </Text>
            <View style={styles.grid}>
              {visible.map((p) => {
                const order = selected.indexOf(p.url) + 1; // thứ tự ảnh trong bài
                const on = order > 0;
                return (
                  <Pressable
                    key={p.url}
                    onPress={() => toggle(p.url)}
                    onLongPress={() =>
                      openPhoto(
                        photos.map((x) => x.url),
                        photos.indexOf(p),
                      )
                    }
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={PHOTO_KIND_LABEL[p.kind]}
                    accessibilityHint="Nhấn giữ để xem ảnh to"
                    style={[
                      styles.photo,
                      { width: tile, height: tile },
                      on && styles.photoOn,
                    ]}
                  >
                    <RemoteImage
                      source={{ uri: p.url }}
                      style={StyleSheet.absoluteFill}
                    />
                    <Text style={styles.photoKind}>
                      {PHOTO_KIND_LABEL[p.kind]}
                    </Text>
                    {/* Đã chọn → số thứ tự (ảnh 1 là ảnh lớn đầu bài); chưa chọn → vòng trắng rỗng */}
                    <View style={[styles.check, on && styles.checkOn]}>
                      {on ? <Text style={styles.checkNo}>{order}</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {hiddenCount > 0 || showAll ? (
              <Button
                title={showAll ? "Thu gọn" : `Xem thêm ${hiddenCount} ảnh`}
                variant="text"
                onPress={() => setShowAll(!showAll)}
              />
            ) : null}
          </>
        ) : null}

        <NoteBox>
          Bài đăng không ghi tên người quyên góp. Bước sau vẫn sửa được nội dung
          và ảnh.
        </NoteBox>
      </ScrollView>
      {viewer}
      <ActionSheet
        visible={pickWarehouse}
        title="Xem lượt quyên góp tại"
        description="Lượt gửi qua quầy và món ký gửi được ghi theo từng điểm ký gửi."
        options={warehouses.map((w) => ({
          key: w.id,
          icon: "storefront-outline",
          label: w.name,
          description: w.address,
          onPress: () => goDonations(w),
        }))}
        onClose={() => setPickWarehouse(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  content: { gap: spacing.md, padding: spacing.lg },
  flex: { flex: 1 },
  gapXs: { gap: spacing.xs },
  pressed: { opacity: 0.85 },
  title: { ...textStyles.title, color: colors.text },
  muted: { ...textStyles.body, color: colors.textSecondary },
  caption: { ...textStyles.caption, color: colors.textSecondary },
  strong: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  photoHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  link: {
    marginTop: spacing.sm,
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.accent,
  },
  sectionTitle: {
    marginTop: spacing.sm,
    ...textStyles.label,
    color: colors.textSecondary,
  },
  hero: {
    alignItems: "center",
    gap: 2,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: tones.success.bg,
  },
  heroNumber: {
    fontSize: 40,
    lineHeight: 48,
    fontFamily: fonts.bold,
    color: tones.success.fg,
  },
  heroLabel: { ...textStyles.body, color: tones.success.fg },
  heroSplit: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  heroSub: {
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  source: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  sourceIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.highlight,
  },
  sourceTagRow: { flexDirection: "row", marginVertical: 2 },
  sourceTag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: 999,
    overflow: "hidden",
    ...textStyles.caption,
    fontFamily: fonts.semibold,
  },
  tagVerified: { color: tones.success.fg, backgroundColor: tones.success.bg },
  tagSelf: { color: tones.neutral.fg, backgroundColor: tones.neutral.bg },
  sourceCount: {
    ...textStyles.title,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  photo: {
    overflow: "hidden",
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  photoOn: { borderColor: colors.primary },
  photoKind: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    ...textStyles.caption,
    fontSize: 11,
    color: colors.onPrimary,
    backgroundColor: colors.overlay,
  },
  check: {
    position: "absolute",
    top: spacing.xs,
    right: spacing.xs,
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.onPrimary,
    borderRadius: 11,
    backgroundColor: colors.overlay, // nền tối mờ để vòng trắng vẫn thấy trên ảnh sáng
  },
  checkOn: { borderColor: colors.onPrimary, backgroundColor: colors.primary },
  checkNo: {
    ...textStyles.label,
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
});
