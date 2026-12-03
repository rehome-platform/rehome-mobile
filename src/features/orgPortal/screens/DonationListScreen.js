import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";
import { isCampaignHidden } from "@/features/orgPortal/utils/campaignRules";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { NoteBox } from "@/components/ui/NoteBox";
import {
  DONATION_SOURCE,
  DONATION_STATUS,
  DONATION_STATUS_LABEL,
} from "@/constants/donation";
import { PhotoViewer } from "@/components/ui/PhotoViewer";
import { donationContent } from "@/features/orgPortal/utils/donationNote";
import {
  campaignTitleOf,
  mapsUrl,
} from "@/features/community/utils/communityRules";
import { orgContentApi } from "@/features/orgPortal/api/orgContentApi";
import { orgContentKeys } from "@/features/orgPortal/api/queryKeys";
import { useMyCampaign } from "@/features/orgPortal/hooks/useMyCampaign";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/org/campaigns");
const fmt = (t, pattern = "DD/MM · HH:mm") => dayjs(t).format(pattern);

// Một lượt quyên góp:
// - Món ký gửi (Member quyên góp món đang ký gửi): ảnh món + "Món ký gửi · SKU" + tên món (BE product)
// - Quyên góp tại quầy: ảnh hiện vật web Moderator chụp — nằm NHÚNG trong ghi chú (markdown) → tách ra hiện ảnh thật
// Bấm ảnh → xem phóng to
// Màu chip theo trạng thái: chờ lấy = việc tổ chức cần làm (cam) · đã bàn giao = xong (xanh) · tạm giữ = trung tính
const STATUS_TONE = {
  [DONATION_STATUS.PENDING_PICKUP]: {
    tone: tones.warning,
    icon: "time-outline",
  },
  [DONATION_STATUS.HANDED_OVER]: {
    tone: tones.success,
    icon: "checkmark-circle",
  },
  [DONATION_STATUS.ON_HOLD]: {
    tone: tones.neutral,
    icon: "pause-circle-outline",
  },
};

function StatusChip({ status }) {
  const s = STATUS_TONE[status] ?? STATUS_TONE[DONATION_STATUS.PENDING_PICKUP];
  return (
    <View style={[styles.chip, { backgroundColor: s.tone.bg }]}>
      <Ionicons name={s.icon} size={12} color={s.tone.fg} />
      <Text style={[styles.chipText, { color: s.tone.fg }]}>
        {DONATION_STATUS_LABEL[status] ?? status}
      </Text>
    </View>
  );
}

function DonationCard({ donation: d, onOpenPhotos }) {
  const handedOver = d.status === DONATION_STATUS.HANDED_OVER;
  // [CHỜ BE — đặc tả 17/11] chiến dịch bị ẩn / tổ chức bị khoá → ReHome tạm giữ lượt này, tổ chức KHÔNG đến lấy được
  const onHold = d.status === DONATION_STATUS.ON_HOLD;
  const consigned = d.source === DONATION_SOURCE.CONSIGNED_ITEM || !!d.product;
  const { text, photos } = donationContent(d);
  const productPhoto = d.product?.photoUrl;
  return (
    <View style={[styles.card, handedOver && styles.cardDone]}>
      <View style={styles.cardHead}>
        <Ionicons
          name={d.isAnonymous ? "person-outline" : "person-circle-outline"}
          size={20}
          color={colors.textSecondary}
        />
        <Text
          style={[styles.donor, d.isAnonymous && styles.anonymous]}
          numberOfLines={1}
        >
          {d.isAnonymous ? "Ẩn danh" : d.donorName}
        </Text>
        <StatusChip status={d.status} />
      </View>

      {onHold ? (
        <Text style={styles.holdNote}>
          ReHome đang tạm giữ lượt này{d.holdReason ? ` (${d.holdReason})` : ""}
          , bạn chưa đến lấy được. Nhân viên ReHome sẽ quyết định chuyển lượt
          này.
        </Text>
      ) : null}
      {/* Lượt được Moderator chuyển từ chiến dịch khác sang chiến dịch của bạn */}
      {!onHold && d.reassignedFromCampaignTitle ? (
        <Text style={styles.meta}>
          Chuyển từ chiến dịch khác
          {d.reassignedAt ? ` ngày ${fmt(d.reassignedAt, "DD/MM")}` : ""}
        </Text>
      ) : null}

      {consigned ? (
        <View style={styles.product}>
          <Pressable
            onPress={() => productPhoto && onOpenPhotos([productPhoto], 0)}
            disabled={!productPhoto}
            accessibilityRole="imagebutton"
            accessibilityLabel="Xem ảnh món"
            style={styles.productPhoto}
          >
            {productPhoto ? (
              <Image
                source={{ uri: productPhoto }}
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <Ionicons
                name="shirt-outline"
                size={24}
                color={colors.textSecondary}
              />
            )}
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.consignedTag}>
              MÓN KÝ GỬI{d.product?.sku ? ` · SKU ${d.product.sku}` : ""}
            </Text>
            <Text style={styles.productName} numberOfLines={2}>
              {d.product?.name ?? d.productName ?? "Món ký gửi"}
            </Text>
          </View>
        </View>
      ) : null}

      {text ? (
        <View style={styles.noteBox}>
          <Text style={styles.noteLabel}>Mô tả đồ</Text>
          <Text style={styles.note}>{text}</Text>
        </View>
      ) : null}

      {photos.length ? (
        <View style={styles.photos}>
          {photos.map((url, i) => (
            <Pressable
              key={`${url}-${i}`}
              onPress={() => onOpenPhotos(photos, i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Ảnh hiện vật ${i + 1}`}
              style={styles.photo}
            >
              <Image source={{ uri: url }} style={StyleSheet.absoluteFill} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {/* Mốc thời gian tách dòng: lúc ReHome nhận đồ · lúc bạn nhận lại. Bỏ mã nhân viên (MOD…) — tổ chức không dùng */}
      <View style={styles.metaBlock}>
        <View style={styles.metaRow}>
          <Ionicons
            name="archive-outline"
            size={14}
            color={colors.textSecondary}
          />
          <Text style={styles.meta}>ReHome nhận đồ {fmt(d.createdAt)}</Text>
        </View>
        {handedOver && d.handedOverAt ? (
          <View style={styles.metaRow}>
            <Ionicons
              name="checkmark-done-outline"
              size={14}
              color={tones.success.fg}
            />
            <Text style={styles.meta}>Bạn đã nhận {fmt(d.handedOverAt)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// OC-07 · Đơn chờ lấy (chỉ đọc): các lượt Moderator ghi nhận tại quầy cho MỘT chiến dịch ở MỘT kho,
// mới nhất ở trên, gồm cả lượt đã bàn giao (lead chốt 01/11). Không có số kg / số lượng
export default function DonationListScreen() {
  const { id, warehouseId } = useLocalSearchParams();
  const campaign = useMyCampaign(id);
  const query = useQuery({
    queryKey: orgContentKeys.donations(id, warehouseId),
    queryFn: () => orgContentApi.getDonations({ campaignId: id, warehouseId }),
    enabled: !!id && !!warehouseId,
  });

  const warehouse = campaign.data?.warehouses.find((w) => w.id === warehouseId);
  const donations = query.data ?? [];
  // Ảnh đang xem phóng to: { photos, index } | null
  const [viewer, setViewer] = useState(null);

  let empty;
  if (query.isPending) {
    empty = <ActivityIndicator style={styles.loading} color={colors.primary} />;
  } else if (query.isError) {
    empty = (
      <ErrorBox message={query.error.message}>
        <Button
          title="Thử lại"
          variant="secondary"
          onPress={() => query.refetch()}
        />
      </ErrorBox>
    );
  } else {
    empty = (
      <EmptyState
        icon="cube-outline"
        title="Chưa có ai mang đồ tới địa điểm này"
        description="Khi nhân viên ReHome ghi nhận đồ quyên góp tại quầy, lượt đó sẽ hiện ở đây."
      />
    );
  }

  const pending = donations.filter(
    (d) => d.status === DONATION_STATUS.PENDING_PICKUP,
  ).length;
  const done = donations.filter(
    (d) => d.status === DONATION_STATUS.HANDED_OVER,
  ).length;

  return (
    <Screen
      header={<AppHeader title="Lượt quyên góp" onBack={goBack} />}
      padded={false}
    >
      {/* Dải trên: chiến dịch (nhỏ) → tên kho (đậm) → địa chỉ + giờ mở cửa; nút Chỉ đường gọn bên phải */}
      <View style={styles.strip}>
        {campaign.data ? (
          <Text style={styles.stripCampaign} numberOfLines={1}>
            {campaignTitleOf(campaign.data)}
          </Text>
        ) : null}
        {warehouse ? (
          <View style={styles.stripRow}>
            <View style={styles.flex}>
              <Text style={styles.stripWarehouse}>{warehouse.name}</Text>
              <Text style={styles.muted}>{warehouse.address}</Text>
              {warehouse.openingHours ? (
                <Text style={styles.muted}>
                  Mở cửa {warehouse.openingHours}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() =>
                Linking.openURL(mapsUrl({ address: warehouse.address }))
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.mapBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="navigate-outline"
                size={16}
                color={colors.primary}
              />
              <Text style={styles.mapText}>Chỉ đường</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Chiến dịch bị ẩn: các lượt chờ lấy đã chuyển sang "Tạm giữ" [CHỜ BE — đặc tả 17/11] */}
      {isCampaignHidden(campaign.data) ? (
        <Text style={styles.hiddenBanner}>
          Chiến dịch đang tạm ngừng nhận đồ. Các lượt chờ lấy được ReHome tạm
          giữ và có thể được chuyển sang chiến dịch khác.
        </Text>
      ) : null}

      <FlatList
        data={donations}
        keyExtractor={(d) => d.id}
        renderItem={({ item }) => (
          <DonationCard
            donation={item}
            onOpenPhotos={(photos, index) => setViewer({ photos, index })}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        ListHeaderComponent={
          donations.length ? (
            <View style={styles.listHeadWrap}>
              {/* Tổng quan: số đang chờ lấy (việc cần làm) và số đã nhận */}
              <View style={styles.summary}>
                <View
                  style={[styles.sumBox, pending > 0 && styles.sumBoxActive]}
                >
                  <Text
                    style={[
                      styles.sumValue,
                      pending > 0 && styles.sumValueActive,
                    ]}
                  >
                    {pending}
                  </Text>
                  <Text style={styles.muted}>đang chờ bạn lấy</Text>
                </View>
                <View style={styles.sumBox}>
                  <Text style={styles.sumValue}>{done}</Text>
                  <Text style={styles.muted}>đã nhận</Text>
                </View>
              </View>
              {pending > 0 ? (
                <NoteBox>
                  Tới quầy, nhân viên ReHome xác nhận bàn giao trên hệ thống,
                  bạn không cần bấm gì trong app.
                </NoteBox>
              ) : null}
              <Text style={styles.listTitle}>MỚI NHẤT Ở TRÊN</Text>
            </View>
          ) : null
        }
        ListEmptyComponent={empty}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={query.refetch}
            colors={[colors.primary]}
          />
        }
      />
      <PhotoViewer
        photos={viewer?.photos ?? []}
        index={viewer?.index ?? null}
        onClose={() => setViewer(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  strip: {
    gap: 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  stripCampaign: { ...textStyles.caption, color: colors.textSecondary },
  stripRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    marginTop: 2,
  },
  stripWarehouse: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  mapBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
  },
  mapText: {
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  pressed: { opacity: 0.7 },
  list: { flexGrow: 1, padding: spacing.lg },
  listHeadWrap: { gap: spacing.md, marginBottom: spacing.md },
  summary: { flexDirection: "row", gap: spacing.md },
  sumBox: {
    flex: 1,
    gap: 2,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  sumBoxActive: {
    borderColor: tones.warning.fg,
    backgroundColor: tones.warning.bg,
  },
  sumValue: { ...textStyles.title, fontFamily: fonts.bold, color: colors.text },
  sumValueActive: { color: tones.warning.fg },
  listTitle: { ...textStyles.label, color: colors.textSecondary },
  muted: { ...textStyles.caption, color: colors.textSecondary },
  gap: { height: spacing.md },
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  cardDone: { backgroundColor: colors.background },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  donor: {
    flex: 1,
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  anonymous: { fontStyle: "italic", color: colors.textSecondary },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
  },
  chipText: { ...textStyles.caption, fontFamily: fonts.semibold },
  holdNote: {
    padding: spacing.sm,
    borderRadius: radius.input,
    backgroundColor: tones.warning.bg,
    ...textStyles.caption,
    color: colors.text,
  },
  hiddenBanner: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: tones.warning.bg,
    ...textStyles.caption,
    color: colors.text,
  },
  noteBox: {
    gap: 2,
    padding: spacing.sm,
    borderRadius: radius.input,
    backgroundColor: colors.background,
  },
  noteLabel: { ...textStyles.caption, color: colors.textSecondary },
  note: { ...textStyles.body, color: colors.text },
  flex: { flex: 1 },
  product: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  productPhoto: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  consignedTag: {
    ...textStyles.label,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  productName: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  photo: {
    width: 64,
    height: 64,
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  metaBlock: {
    gap: 2,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral,
  },
  metaRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  meta: { ...textStyles.caption, color: colors.textSecondary },
});
