import { useCallback, useEffect } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import {
  Redirect,
  router,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { MOCK } from "@/config/env";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { ChipGroup } from "@/components/ui/ChipGroup";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { NoteBox } from "@/components/ui/NoteBox";
import { useAuthStore } from "@/stores/authStore";
import { useTryonJobStore } from "@/stores/tryonJobStore";
import { showToast } from "@/utils/toast";
import { ERROR_CODES } from "@/constants/errorCodes";
import {
  MODEL_TYPE,
  MODEL_TYPE_LABEL,
  TRYON_JOB_STATUS as J,
  TRYON_SLOT as S,
  TRYON_SLOT_LABEL,
} from "@/constants/tryon";
import { useProductDetail } from "@/features/products/hooks/useProductDetail";
import {
  liveQuotaView,
  remainingText,
} from "@/features/tryon-live/utils/liveQuota";
import { tryonApi } from "../api/tryonApi";
import { useTryonQuota } from "../hooks/useTryon";
import { useTryonDraftStore } from "../store/tryonDraftStore";
import {
  buildTryonPayload,
  canTryOn,
  isOutfitComplete,
  otherSlot,
  outfitItems,
  slotKey,
  slotOf,
} from "../utils/tryonRules";
import { SlotCard } from "../components/SlotCard";
import { OutfitSuggestionStrip } from "../components/OutfitSuggestionStrip";
import { useOutfitSuggestions } from "../hooks/useTryon";
import { TryonWaiting } from "../components/TryonWaiting";

const MODEL_CHIPS = [MODEL_TYPE.FEMALE, MODEL_TYPE.MALE].map((v) => ({
  value: v,
  label: MODEL_TYPE_LABEL[v],
}));
const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

// Lỗi tạo ảnh → câu theo nguyên nhân thật (trước đây mọi lỗi đều báo "máy chủ AI bận", khó dò)
function tryonErrorMessage(e) {
  const keep = " Bộ đồ vẫn giữ nguyên, bạn thử lại nhé.";
  switch (e?.code) {
    case ERROR_CODES.INCOMPLETE_OUTFIT:
      return "Bộ đồ chưa đủ: cần áo và quần, hoặc một chiếc đầm.";
    case "TIMEOUT":
      // Hết giờ chờ phía app nhưng máy chủ có thể vẫn đang tạo → ảnh xong sẽ tự nằm trong Bộ sưu tập
      return "Máy chủ AI đang chậm, app đã ngừng chờ. Ảnh có thể vẫn đang được tạo — xem lại Bộ sưu tập sau vài phút trước khi thử lại, tránh tốn thêm lượt.";
    case "NETWORK":
      return "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";
    case "TRYON_GENERATION_FAILED":
      return "Máy chủ AI chưa tạo được ảnh (đang bận hoặc lỗi)." + keep;
    case ERROR_CODES.TRYON_IMAGE_QUOTA_EXCEEDED:
      return "Bạn đã dùng hết lượt phối đồ AI hôm nay theo gói thành viên, lượt mới vào 00:00. Nâng cấp gói để có thêm lượt.";
  }
  // 4xx có câu của BE (món hết bán, sai vị trí áo/quần…) → hiện thẳng
  if (e?.status >= 400 && e?.status < 500 && e?.message) return e.message;
  return "Chưa tạo được ảnh." + keep;
}

// AI-01 · Phòng thử đồ + AI-03 · Đang tạo ảnh (/tryon?productId=)
export default function TryonRoomScreen() {
  const { productId } = useLocalSearchParams();
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = useProductDetail(productId);
  const product = query.data;
  // Lượt phối đồ AI còn lại theo gói (khách không gọi). Lỗi/đang tải → null: không chặn gì, BE vẫn là nơi quyết định
  const quotaQuery = useTryonQuota({ enabled: isAuthed });
  const quota = quotaQuery.data
    ? liveQuotaView({
        ...quotaQuery.data,
        canStart: quotaQuery.data.canGenerate,
      })
    : null;
  const outOfQuota = quotaQuery.data?.canGenerate === false;
  // aiPickedId / autoFill / pickSuggested: AI gợi ý phối đồ (#94) — THIẾU là màn sập trắng khi mở phòng
  const {
    baseId,
    modelType: savedModelType,
    outfit,
    open,
    setModelType,
    remove,
    aiPickedId,
    autoFill,
    pickSuggested,
  } = useTryonDraftStore();
  const job = useTryonJobStore((s) => s.job);
  const start = useTryonJobStore((s) => s.start);
  const cancel = useTryonJobStore((s) => s.cancel);
  const clear = useTryonJobStore((s) => s.clear);
  const setWatching = useTryonJobStore((s) => s.setWatching);

  // Chờ dữ liệu THẬT (dữ liệu tạm lấy từ thẻ danh sách chưa có status / loại thử đồ → canTryOn sai).
  // Trước đây chỉ chạy theo product.id → dữ liệu thật về (cùng id) không chạy lại, phòng giữ bộ đồ của lần trước
  const loaded = !!product && !query.isPlaceholderData;
  useEffect(() => {
    if (loaded && canTryOn(product)) open(product);
  }, [loaded, product?.id]);

  // AI phối đồ: áo → gợi ý quần, quần → gợi ý áo (đầm đã đủ bộ thì không gợi ý). Món hợp nhất được điền sẵn
  // vào ô còn thiếu; không ưng thì đổi trong dải gợi ý hoặc tự chọn. KHÔNG tự tạo ảnh (tốn lượt theo gói)
  const targetSlot =
    loaded && canTryOn(product) ? otherSlot(slotOf(product)) : null;
  const suggestions = useOutfitSuggestions(
    isAuthed && targetSlot ? product.id : null,
    targetSlot,
  );
  useEffect(() => {
    const best = suggestions.data?.[0];
    if (best && baseId === product?.id) autoFill(product.id, best);
  }, [suggestions.data, baseId, product?.id]);

  // Đang mở màn → xong thì tự sang kết quả (không hỏi)
  useFocusEffect(
    useCallback(() => {
      setWatching(true);
      // Quay lại phòng (vd. từ bộ sưu tập / đổi điểm) → lấy lại số lượt mới nhất
      if (isAuthed) quotaQuery.refetch();
      return () => setWatching(false);
    }, [isAuthed]),
  );
  useEffect(() => {
    if (job?.status === J.DONE && useTryonJobStore.getState().watching) {
      const id = job.resultId;
      clear();
      router.replace(`/tryon/result/${id}`);
    }
  }, [job?.status]);

  if (!isAuthed) return <Redirect href="/login" />;

  // ----- AI-03: đang tạo -----
  if (job?.status === J.RUNNING) {
    const confirmCancel = () =>
      Alert.alert(
        "Huỷ tạo ảnh?",
        "Máy chủ AI không dừng giữa chừng được: bạn cần chờ lượt này kết thúc mới tạo ảnh mới được. Nếu ảnh vẫn tạo xong, ảnh sẽ có trong bộ sưu tập của bạn.",
        [
          { text: "Chờ tiếp", style: "cancel" },
          { text: "Huỷ", style: "destructive", onPress: cancel },
        ],
      );
    return (
      <Screen
        scroll
        header={<AppHeader title="Đang tạo ảnh" onBack={goBack} />}
        footer={
          <View style={styles.footerRow}>
            <Button
              title="Chạy nền, báo tôi khi xong"
              variant="secondary"
              onPress={goBack}
              style={styles.flex2}
            />
            <Button
              title="Huỷ"
              variant="text"
              onPress={confirmCancel}
              style={styles.flex1}
            />
          </View>
        }
      >
        <TryonWaiting job={job} />
      </Screen>
    );
  }

  // ----- Đã bấm Huỷ, máy chủ vẫn đang tạo: VẪN KHOÁ tới khi lượt này xong / lỗi (tránh 2 lượt song song) -----
  if (job?.status === J.CANCELLING) {
    return (
      <Screen
        scroll
        header={<AppHeader title="Đang dừng" onBack={goBack} />}
        footer={
          <Button title="Quay lại" variant="secondary" onPress={goBack} />
        }
      >
        <View style={styles.stopping}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.stoppingTitle}>
            Đang chờ máy chủ dừng lượt vừa rồi…
          </Text>
          <Text style={styles.caption}>
            Máy chủ AI không dừng giữa chừng được. Khi lượt này kết thúc, bạn
            tạo ảnh mới được ngay. Nếu ảnh vẫn tạo xong, ảnh sẽ nằm trong Bộ sưu
            tập.
          </Text>
        </View>
      </Screen>
    );
  }

  // ----- Lỗi tạo ảnh -----
  if (job?.status === J.ERROR) {
    const incomplete = job.error?.code === ERROR_CODES.INCOMPLETE_OUTFIT;
    // Hết lượt phối đồ theo gói: thử lại vô ích → mời xem gói thay cho "Thử lại"
    const noQuota = job.error?.code === ERROR_CODES.TRYON_IMAGE_QUOTA_EXCEEDED;
    return (
      <Screen
        header={<AppHeader title="Phòng thử đồ" onBack={goBack} />}
        footer={
          <View style={styles.footerRow}>
            <Button
              title="Quay lại"
              variant="secondary"
              onPress={clear}
              style={styles.flex1}
            />
            {noQuota ? (
              <Button
                title="Xem gói thành viên"
                onPress={() => {
                  clear();
                  router.push("/membership");
                }}
                style={styles.flex1}
              />
            ) : !incomplete ? (
              <Button
                title="Thử lại"
                onPress={() => start(job.payload, job.items)}
                style={styles.flex1}
              />
            ) : null}
          </View>
        }
      >
        <ErrorBox message={tryonErrorMessage(job.error)}>
          {noQuota ? (
            <>
              <Text style={styles.errorCode}>
                Bạn có thể đổi điểm tích lũy lấy thêm lượt, rồi bấm "Thử lại".
              </Text>
              <Button
                title="Đổi điểm lấy lượt"
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: "/points",
                    params: { from: "tryon" },
                  })
                }
              />
            </>
          ) : null}
          {!incomplete && !noQuota && job.error?.code ? (
            <Text style={styles.errorCode}>
              Mã lỗi: {job.error.code}
              {job.error.status ? ` · ${job.error.status}` : ""}
            </Text>
          ) : null}
        </ErrorBox>
      </Screen>
    );
  }

  // ----- AI-01 -----
  const header = (
    <AppHeader
      title="Phòng thử đồ"
      onBack={goBack}
      right={
        <Button
          title="Bộ sưu tập"
          variant="text"
          onPress={() => router.push("/tryon/collection")}
        />
      }
    />
  );

  // Chưa có dữ liệu thật (kể cả đang hiện tạm từ thẻ) → vòng tải, tránh thoáng hiện "chưa hỗ trợ thử đồ"
  if (!loaded || (canTryOn(product) && baseId !== product.id)) {
    return (
      <Screen header={header}>
        {query.isError ? (
          <ErrorBox message={query.error.message}>
            <Button
              title="Thử lại"
              variant="secondary"
              onPress={() => query.refetch()}
            />
          </ErrorBox>
        ) : (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        )}
      </Screen>
    );
  }
  if (!canTryOn(product)) {
    return (
      <Screen header={header}>
        <EmptyState
          icon="shirt-outline"
          title="Món này chưa hỗ trợ thử đồ"
          description="Phối đồ AI dùng được với áo, quần và đầm đang bán."
        />
      </Screen>
    );
  }

  const baseSlot = slotOf(product);
  // Đầm: BE chỉ có người mẫu nữ (nam → 400 DRESS_NOT_SUPPORTED_FOR_MALE) → ẩn chip Nam, luôn dùng người mẫu nữ.
  // Không đổi lựa chọn đã lưu trong store: mở lại món áo / quần vẫn giữ người mẫu bạn chọn trước đó
  const isDress = baseSlot === S.DRESS;
  const modelType = isDress ? MODEL_TYPE.FEMALE : savedModelType;
  const modelChips = isDress
    ? MODEL_CHIPS.filter((c) => c.value === MODEL_TYPE.FEMALE)
    : MODEL_CHIPS;
  const ready = baseId === product.id && isOutfitComplete(outfit);
  const slots = baseSlot === S.DRESS ? [S.DRESS] : [S.TOP, S.BOTTOM];
  const missing = slots.find((s) => !outfit[slotKey(s)]);
  const model = MODEL_TYPE_LABEL[modelType].toLowerCase();

  const pickFor = (slot) =>
    router.push({
      pathname: "/tryon/pick",
      params: { slot, excludeId: product.id },
    });
  const create = () =>
    start(buildTryonPayload({ modelType, ...outfit }), outfitItems(outfit));

  return (
    <Screen
      scroll
      header={header}
      contentStyle={styles.content}
      footer={
        <View style={styles.footer}>
          {quota ? (
            <Text style={[styles.quota, outOfQuota && styles.quotaOut]}>
              {remainingText(quota)}
              {quotaQuery.data.bonusCredits > 0
                ? ` · ${quotaQuery.data.bonusCredits} lượt đã đổi bằng điểm`
                : ""}
            </Text>
          ) : null}
          <Button
            title="Tạo ảnh thử đồ"
            disabled={!ready || outOfQuota}
            onPress={create}
          />
          {outOfQuota ? (
            <>
              <Text style={styles.caption}>
                Bạn đã hết lượt phối đồ AI. {quota?.resetText ?? ""} Có thể đổi
                điểm hoặc nâng cấp gói để có thêm lượt.
              </Text>
              <View style={styles.footerRow}>
                <Button
                  title="Đổi điểm lấy lượt"
                  variant="text"
                  onPress={() =>
                    router.push({
                      pathname: "/points",
                      params: { from: "tryon" },
                    })
                  }
                  style={styles.flex1}
                />
                <Button
                  title="Xem gói thành viên"
                  variant="text"
                  onPress={() => router.push("/membership")}
                  style={styles.flex1}
                />
              </View>
            </>
          ) : (
            <Text style={styles.caption}>
              {ready
                ? "Ảnh chỉ để hình dung cách phối, không phản ánh size thật trên người bạn."
                : `Cần đủ cả áo và quần mới tạo được ảnh. Hãy chọn thêm một chiếc ${TRYON_SLOT_LABEL[missing]?.toLowerCase() ?? "món"}.`}
            </Text>
          )}
        </View>
      }
    >
      <View style={styles.modelRow}>
        <Text style={styles.muted}>Người mẫu</Text>
        <ChipGroup
          options={modelChips}
          value={modelType}
          onChange={setModelType}
        />
      </View>
      {isDress ? (
        <Text style={styles.dressNote}>
          Đầm hiện chỉ thử trên người mẫu nữ.
        </Text>
      ) : null}

      {/* [GIẢ ĐỊNH 0.5 A8] chưa có ảnh người mẫu — tạm khung + icon theo người mẫu đang chọn (nữ / nam) */}
      <View style={styles.model}>
        <Ionicons
          name={modelType === MODEL_TYPE.MALE ? "man-outline" : "woman-outline"}
          size={96}
          color={colors.textSecondary}
          accessibilityLabel={`Người mẫu ${model}`}
        />
        <Text style={styles.modelLabel}>
          Người mẫu {model} — {ready ? "sẵn sàng tạo ảnh" : "chưa có outfit"}
        </Text>
      </View>

      <View style={styles.slots}>
        {slots.map((slot) => (
          <SlotCard
            key={slot}
            slot={slot}
            item={outfit[slotKey(slot)]}
            locked={slot === baseSlot}
            aiPick={!!aiPickedId && outfit[slotKey(slot)]?.id === aiPickedId}
            aiLoading={slot === targetSlot && suggestions.isFetching}
            onPick={() => pickFor(slot)}
            onRemove={() => remove(slot)}
          />
        ))}
      </View>

      {targetSlot ? (
        <OutfitSuggestionStrip
          title={`AI gợi ý ${TRYON_SLOT_LABEL[targetSlot].toLowerCase()} phối cùng`}
          items={suggestions.data}
          selectedId={outfit[slotKey(targetSlot)]?.id}
          onPick={pickSuggested}
          onMore={() => pickFor(targetSlot)}
        />
      ) : null}

      {__DEV__ && MOCK.tryon ? (
        <NoteBox>
          <View style={styles.mock}>
            <Text style={styles.caption}>Mock (chỉ bản dev)</Text>
            <Button
              title="Lần tạo ảnh sau bị lỗi"
              variant="text"
              onPress={() => {
                tryonApi.mockFailNextTryon();
                showToast("Lần tạo ảnh sau sẽ lỗi 502");
              }}
            />
          </View>
        </NoteBox>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  stopping: { alignItems: "center", gap: spacing.md, paddingTop: spacing.xxl },
  stoppingTitle: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
    textAlign: "center",
  },
  content: { gap: spacing.lg },
  footer: { gap: spacing.xs },
  footerRow: { flexDirection: "row", gap: spacing.md },
  flex1: { flex: 1 },
  errorCode: { ...textStyles.caption, color: colors.textSecondary },
  flex2: { flex: 2 },
  muted: { ...textStyles.body, color: colors.textSecondary },
  quota: { ...textStyles.label, color: colors.primary, textAlign: "center" },
  quotaOut: { color: colors.error },
  caption: {
    ...textStyles.caption,
    color: colors.textSecondary,
    textAlign: "center",
  },
  modelRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dressNote: { ...textStyles.caption, color: colors.textSecondary },
  model: {
    height: 300,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  modelLabel: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.neutral,
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  slots: { flexDirection: "row", gap: spacing.md },
  mock: { gap: spacing.xs, alignItems: "flex-start" },
});
