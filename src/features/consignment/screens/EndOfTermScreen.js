import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles, tones } from "@/theme";

const TAKE_BACK_PICKUP_DAYS = 30;
import { Screen } from "@/components/ui/Screen";
import { refreshActive } from "@/lib/query/refresh";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { NoteBox } from "@/components/ui/NoteBox";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuthStore } from "@/stores/authStore";
import { showToast } from "@/utils/toast";
import { formatVnd } from "@/utils/money";
import { daysLeft, getProductView, productTiming } from "@/utils/consignment";
import { END_OF_TERM_DECISION, PRODUCT_VIEW } from "@/constants/consignment";
import { ERROR_CODES } from "@/constants/errorCodes";
import { consignmentApi } from "@/features/consignment/api/consignmentApi";
import { consignKeys } from "@/features/consignment/api/queryKeys";
import { DONATE_ENABLED } from "@/features/consignment/api/donateApi";
import { PickupInfo } from "@/features/consignment/components/PickupInfo";

const { TAKE_BACK, RE_CONSIGN } = END_OF_TERM_DECISION;
const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/consign");

function Option({ title, description, note, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.option,
        selected && styles.optionSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
      <View style={styles.optionBody}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.body}>{description}</Text>
        <View style={styles.optionNote}>
          <Text style={styles.caption}>{note}</Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function EndOfTermScreen() {
  const { id, choice } = useLocalSearchParams();
  const status = useAuthStore((s) => s.status);
  const query = useQuery({
    queryKey: consignKeys.product(id),
    queryFn: () => consignmentApi.getProduct(id),
    enabled: status === "authenticated",
  });

  if (status !== "authenticated") return <Redirect href="/login" />;
  const header = <AppHeader title="Xử lý cuối kỳ" onBack={goBack} />;

  if (query.isPending) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </Screen>
    );
  }
  if (query.isError) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        <ErrorBox message={query.error.message}>
          <Button
            title="Thử lại"
            variant="secondary"
            onPress={() => query.refetch()}
          />
        </ErrorBox>
      </Screen>
    );
  }

  const product = query.data;
  const view = getProductView(product);
  if (view === PRODUCT_VIEW.REPRICING)
    return <Redirect href={`/my-products/${product.id}/reconsign`} />;
  if (view === PRODUCT_VIEW.PICKUP) {
    // Vừa chọn nhận lại (hoặc đã chọn từ trước) → hướng dẫn lấy hàng
    return (
      <Screen
        onRefresh={refreshActive}
        scroll
        header={header}
        contentStyle={styles.content}
        footer={
          <Button title="Về sản phẩm" variant="secondary" onPress={goBack} />
        }
      >
        {/* Báo đã ghi nhận (dấu tick) → món nào → cách lấy (PickupInfo) → 3 bước ở quầy */}
        <View style={styles.doneHead}>
          <View style={styles.doneIcon}>
            <Ionicons name="checkmark" size={28} color={colors.onPrimary} />
          </View>
          <Text style={styles.doneTitle}>Đã ghi nhận: bạn nhận lại hàng</Text>
          <Text style={styles.doneSub}>
            ReHome đã gỡ món khỏi sàn và giữ riêng cho bạn.
          </Text>
        </View>
        <View style={styles.product}>
          {product.photoUrl ? (
            <RemoteImage
              source={{ uri: product.photoUrl }}
              style={styles.thumb}
            />
          ) : (
            <View style={styles.thumb} />
          )}
          <View style={styles.flex}>
            <Text style={styles.bold}>{product.name}</Text>
            <Text style={styles.caption}>SKU {product.id}</Text>
          </View>
        </View>
        <PickupInfo product={product} />
        <View style={styles.steps}>
          <Text style={styles.sectionTitle}>Ở QUẦY</Text>
          {[
            "Đến điểm ký gửi trong giờ mở cửa",
            "Đưa mã Member (QR) hoặc đọc số điện thoại cho nhân viên",
            "Kiểm tra món rồi nhận hàng, xong món chuyển sang tab Kết thúc",
          ].map((t, i) => (
            <View key={t} style={styles.step}>
              <Text style={styles.stepNum}>{i + 1}</Text>
              <Text style={[styles.body, styles.flex]}>{t}</Text>
            </View>
          ))}
        </View>
      </Screen>
    );
  }
  if (view !== PRODUCT_VIEW.AWAITING_DECISION) {
    return (
      <Screen onRefresh={refreshActive} header={header}>
        <EmptyState
          icon="checkmark-done-outline"
          title="Không cần xử lý"
          description="Sản phẩm này không ở giai đoạn chọn cách xử lý cuối kỳ."
        >
          <Button title="Quay lại" onPress={goBack} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <EndOfTermBody
      product={product}
      header={header}
      initialChoice={[TAKE_BACK, RE_CONSIGN].includes(choice) ? choice : null}
    />
  );
}

function EndOfTermBody({ product, header, initialChoice }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState(initialChoice);
  const [error, setError] = useState(null);
  const decision = product.endOfTermDecision;
  const left = daysLeft(decision.deadline);
  // Hạn lấy hàng = lúc xác nhận + 30 ngày (BE app.end-of-term.take-back-pickup-deadline-days, mặc định 30).
  // BE chỉ trả hạn này SAU khi chọn → trước đó tính từ hôm nay để người dùng biết cụ thể
  const pickupBy = dayjs()
    .add(TAKE_BACK_PICKUP_DAYS, "day")
    .format("DD/MM/YYYY");
  const total = productTiming(product).totalDays;
  const history = product.termHistory ?? [];

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: consignKeys.product(product.id),
    });
    queryClient.invalidateQueries({ queryKey: consignKeys.products() });
  };

  const decide = useMutation({
    mutationFn: (d) => consignmentApi.decideEndOfTerm(decision.id, d),
    onSuccess: (_, d) => {
      refresh(); // tải lại → màn tự chuyển sang "Nhận lại hàng" (PICKUP)
      if (d === RE_CONSIGN)
        router.replace(`/my-products/${product.id}/reconsign`);
      else showToast("Đã ghi nhận: nhận lại hàng");
    },
    onError: (e) => {
      if (e.code === ERROR_CODES.DECISION_EXPIRED) {
        refresh();
        return Alert.alert("Đã quá hạn", e.message, [
          { text: "Đóng", onPress: goBack },
        ]);
      }
      Alert.alert("Chưa ghi nhận được", e.message);
    },
  });

  const onConfirm = () => {
    if (!selected) return setError("Chọn một trong hai cách xử lý");
    const takeBack = selected === TAKE_BACK;
    Alert.alert(
      takeBack ? "Nhận lại hàng?" : "Ký gửi lại?",
      takeBack
        ? `Bạn đến ${product.warehouseName} nhận hàng trong ${TAKE_BACK_PICKUP_DAYS} ngày (trước ${pickupBy}). Lựa chọn này không đổi lại được.`
        : "ReHome sẽ xem lại tình trạng và đề xuất giá mới, bạn xác nhận biên nhận mới thì hàng lên sàn lại. Lựa chọn này không đổi lại được.",
      [
        { text: "Huỷ", style: "cancel" },
        { text: "Xác nhận", onPress: () => decide.mutate(selected) },
      ],
    );
  };

  const pick = (v) => {
    setSelected(v);
    setError(null);
  };

  return (
    <Screen
      onRefresh={refreshActive}
      scroll
      header={header}
      padded={false}
      contentStyle={styles.noPad}
      footer={
        <Button
          // Nút nói rõ đang xác nhận gì (như các app: "Xác nhận nhận lại hàng" thay vì "Xác nhận lựa chọn")
          title={
            selected === TAKE_BACK
              ? "Xác nhận nhận lại hàng"
              : selected
                ? "Xác nhận ký gửi lại"
                : "Chọn một cách xử lý"
          }
          onPress={onConfirm}
          disabled={!selected} // chưa chọn → nút mờ (trước vẫn xanh như bấm được)
          loading={decide.isPending}
        />
      }
    >
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Còn {left} ngày để quyết định</Text>
        <Text style={styles.body}>
          Hạn phản hồi {dayjs(decision.deadline).format("DD/MM/YYYY")}. Quá hạn,
          bạn <Text style={styles.bold}>mất quyền sở hữu</Text> món hàng và
          ReHome chuyển cho tổ chức từ thiện đối tác.
        </Text>
      </View>

      <View style={styles.content}>
        <View style={styles.product}>
          {product.photoUrl ? (
            <RemoteImage
              source={{ uri: product.photoUrl }}
              style={styles.thumb}
            />
          ) : (
            <View style={styles.thumb} />
          )}
          <View style={styles.flex}>
            <Text style={styles.optionTitle}>{product.name}</Text>
            <Text style={styles.caption}>
              {[product.brandName, product.size ? `Size ${product.size}` : null]
                .filter(Boolean)
                .join(" · ")}{" "}
              · giá cuối {formatVnd(product.currentPrice)}
            </Text>
            <Text style={styles.caption}>
              Đang giữ tại {product.warehouseName}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>CHỌN MỘT TRONG HAI</Text>
        <Option
          title="Nhận lại hàng"
          description={`ReHome giữ món cho bạn ${TAKE_BACK_PICKUP_DAYS} ngày. Đến ${product.warehouseName}, đọc mã Member tại quầy để nhận.`}
          note={`Nhận trước ${pickupBy} nếu xác nhận hôm nay.`}
          selected={selected === TAKE_BACK}
          onPress={() => pick(TAKE_BACK)}
        />
        <Option
          title="Ký gửi lại với giá mới"
          description="Hàng ở nguyên địa điểm ký gửi, bạn không phải đi lại. Moderator xem lại tình trạng và đề xuất giá mới, bạn đồng ý thì ký biên nhận mới."
          note={`Chu kỳ ${total} ngày tính lại từ đầu, hoa hồng về mức kỳ 1.`}
          selected={selected === RE_CONSIGN}
          onPress={() => pick(RE_CONSIGN)}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {/* Lựa chọn thứ 3 (đặc tả 11/11): quyên góp cho chiến dịch đang nhận đồ tại địa điểm này */}
        {DONATE_ENABLED ? (
          <Button
            title="Không muốn nhận lại? Quyên góp món này"
            variant="text"
            onPress={() => router.push(`/my-products/${product.id}/donate`)}
          />
        ) : null}

        {history.length >= 2 ? (
          <NoteBox>
            {Number(history[0].price) >
            Number(history[history.length - 1].price)
              ? `Sản phẩm đã qua ${history.length} kỳ, giá hạ từ ${formatVnd(history[0].price)} xuống ${formatVnd(
                  history[history.length - 1].price,
                )} mà chưa bán được. Cân nhắc hạ tiếp hoặc nhận về.`
              : `Sản phẩm đã qua ${history.length} kỳ ở giá ${formatVnd(
                  history[history.length - 1].price,
                )} mà chưa bán được. Nếu ký gửi lại, cân nhắc hạ giá để dễ bán hơn.`}
          </NoteBox>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  noPad: { paddingBottom: spacing.lg },
  content: { gap: spacing.lg, padding: spacing.lg },
  flex: { flex: 1 },
  // Việc CẦN bạn làm, có hạn → nền vàng (giống các thông báo cần xử lý khác), không xám như thông tin thường
  banner: {
    gap: spacing.xs,
    padding: spacing.lg,
    backgroundColor: tones.warning.bg,
  },
  bannerTitle: { ...textStyles.title, color: colors.text },
  body: { ...textStyles.body, color: colors.text },
  bold: { fontFamily: fonts.semibold, color: colors.text },
  caption: { ...textStyles.caption, color: colors.textSecondary },
  sectionTitle: {
    ...textStyles.label,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  product: { flexDirection: "row", gap: spacing.md },
  doneHead: {
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  doneIcon: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 28,
    backgroundColor: colors.primary,
  },
  doneTitle: { ...textStyles.heading, color: colors.text, textAlign: "center" },
  doneSub: {
    ...textStyles.body,
    color: colors.textSecondary,
    textAlign: "center",
  },
  steps: { gap: spacing.sm },
  step: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: "hidden",
    textAlign: "center",
    ...textStyles.caption,
    lineHeight: 22,
    fontFamily: fonts.semibold,
    color: colors.onPrimary,
    backgroundColor: colors.primary,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  option: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.primary },
  pressed: { opacity: 0.85 },
  radio: {
    width: 20,
    height: 20,
    marginTop: 2,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.textSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { borderColor: colors.primary },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  optionBody: { flex: 1, gap: spacing.sm },
  optionTitle: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  optionNote: {
    padding: spacing.sm,
    borderRadius: radius.input / 2,
    backgroundColor: colors.background,
  },
  error: {
    ...textStyles.caption,
    fontFamily: fonts.medium,
    color: colors.error,
  },
});
