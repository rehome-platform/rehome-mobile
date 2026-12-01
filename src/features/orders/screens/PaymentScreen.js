import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
} from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { NoteBox } from "@/components/ui/NoteBox";
import { MOCK } from "@/config/env";
import {
  DEFAULT_GATEWAY,
  ORDER_STATUS,
  PAYMENT_METHOD,
  PAYMENT_METHOD_LABEL,
} from "@/constants/order";
import { useCheckoutStore } from "@/stores/checkoutStore";
import { formatVnd } from "@/utils/money";
import { showToast } from "@/utils/toast";
import { cartKeys } from "@/features/cart/api/queryKeys";
import { ordersApi } from "../api/ordersApi";
import { paymentApi } from "../api/paymentApi";
import { orderKeys } from "../api/queryKeys";
import { useSecondsLeft } from "../hooks/useSecondsLeft";
import { toDate } from "../utils/time";
import { PaymentCountdown } from "../components/PaymentCountdown";
import { ERROR_CODES } from "@/constants/errorCodes";
import { PaymentMethodPicker } from "../components/PaymentMethodPicker";
import { usePhotoViewer } from "@/components/ui/PhotoViewer";

// Tên hiện cho một đơn: tên món (đơn mới luôn 1 món — BE 963758f). Mở từ checkout: itemName do checkout ghép;
// mở từ Đơn hàng: items của chi tiết đơn (đơn cũ có thể nhiều món). Không có thì dùng tên kho
const orderLabel = (o) => {
  const items = o.items ?? [];
  if (items.length > 1) return `${items[0].name} + ${items.length - 1} món`;
  return o.itemName ?? items[0]?.name ?? o.warehouseName;
};
// Ảnh món của đơn: mở từ checkout có itemThumbnail; mở từ Đơn hàng lấy từ items / firstItem
const orderThumb = (o) =>
  o.itemThumbnail ?? o.items?.[0]?.thumbnailUrl ?? o.firstItem?.thumbnailUrl ?? null;

const POLL_MS = 3000;
const POLL_WINDOW_MS = 60 * 1000; // chỉ hỏi liên tục 60 giây sau mỗi lần mở MoMo / quay lại app

// BR-09 · Mở từ checkout (đơn trong checkoutStore) hoặc từ đơn hàng: /payment?orderIds=a,b (PHASE4_GUIDE 0.4 #15)
export default function PaymentScreen() {
  const { orderIds } = useLocalSearchParams();
  const storeOrders = useCheckoutStore((s) => s.pendingOrders);
  const ids = String(orderIds ?? "")
    .split(",")
    .filter(Boolean);
  const fetched = useQuery({
    queryKey: [...orderKeys.statuses(ids), "open"],
    queryFn: () => Promise.all(ids.map((id) => ordersApi.getOrder(id))),
    enabled: ids.length > 0,
  });

  if (!ids.length) return <PaymentView initialOrders={storeOrders} fromStore />;
  if (fetched.isPending) {
    return (
      <Screen
        header={
          <AppHeader title="Chờ thanh toán" onBack={() => router.back()} />
        }
      >
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      </Screen>
    );
  }
  if (fetched.isError) {
    return (
      <Screen
        header={
          <AppHeader title="Chờ thanh toán" onBack={() => router.back()} />
        }
      >
        <ErrorBox message={fetched.error.message}>
          <Button
            title="Thử lại"
            variant="secondary"
            onPress={() => fetched.refetch()}
          />
        </ErrorBox>
      </Screen>
    );
  }
  return <PaymentView initialOrders={fetched.data} />;
}

function PaymentView({ initialOrders, fromStore = false }) {
  const setPendingOrders = useCheckoutStore((s) => s.setPendingOrders);
  const queryClient = useQueryClient();
  // Chụp lại lúc mở màn: kết thúc thì store bị xoá (dải ở giỏ biến mất) nhưng màn này vẫn hiện kết quả
  const [orders] = useState(initialOrders);
  const [pollUntil, setPollUntil] = useState(0);
  const [opened, setOpened] = useState(false); // đã bấm thanh toán ít nhất 1 lần
  const [paying, setPaying] = useState(false);
  const [checking, setChecking] = useState(false); // chỉ quay vòng khi người dùng bấm "Kiểm tra lại"
  const storeMethod = useCheckoutStore((s) => s.paymentMethod);
  const setStoreMethod = useCheckoutStore((s) => s.setPaymentMethod);
  // Chọn phương thức CHỈ ở màn này (màn Đặt hàng đã bỏ chỗ chọn để khỏi hỏi 2 lần). Mở chọn sẵn lựa chọn lần
  // trước trong phiên dùng app (mặc định VNPay — đã bỏ MoMo 17/11). Ví không đủ thì PaymentMethodPicker tự đổi
  const [method, setMethod] = useState(storeMethod ?? DEFAULT_GATEWAY);
  const [paidBy, setPaidBy] = useState(null); // hiện "Đã thanh toán bằng Ví ReHome" ở màn kết quả
  const [gateway, setGateway] = useState(null); // MOMO / VNPAY đã mở → nhờ BE hỏi lại cổng đó khi kiểm tra
  // Vừa mở trang VNPay, chưa quay lại app → lần quay lại đầu tiên kiểm tra 1 lần và báo nếu chưa trả xong
  const returningFrom = useRef(null);

  const ids = orders.map((o) => o.id);
  const { open: openPhoto, viewer } = usePhotoViewer();
  // Trạng thái thật luôn hỏi BE — không tin kết quả trên đường quay về từ MoMo (F-057)
  const status = useQuery({
    queryKey: orderKeys.statuses(ids),
    queryFn: async () => {
      // Đã mở MoMo/VNPay → nhờ BE hỏi cổng thanh toán trước (lỗi thì bỏ qua, vẫn đọc đơn)
      if (gateway)
        await paymentApi
          .syncStatus({ orderIds: ids, method: gateway })
          .catch(() => null);
      return Promise.all(ids.map((id) => ordersApi.getOrder(id)));
    },

    enabled: ids.length > 0,
    refetchInterval: () => (Date.now() < pollUntil ? POLL_MS : false),
  });
  const latest = status.data ?? orders; // hạn thanh toán lấy theo BE (mock "còn 30 giây" đổi được)
  const deadlineMs = latest.length
    ? Math.min(...latest.map((o) => toDate(o.paymentDeadline).valueOf()))
    : 0;
  const left = useSecondsLeft(deadlineMs);

  const statusOf = (id) =>
    status.data?.find((o) => o.id === id)?.status ??
    ORDER_STATUS.PENDING_PAYMENT;
  const allPaid =
    ids.length > 0 && ids.every((id) => statusOf(id) === ORDER_STATUS.PAID);
  const expired =
    !allPaid &&
    (left === 0 || ids.some((id) => statusOf(id) === ORDER_STATUS.CANCELLED));
  const done = allPaid || expired;
  const timeUp = left === 0;

  // Hết giờ → hỏi BE lần cuối (có thể vừa trả kịp)
  useEffect(() => {
    if (timeUp && ids.length) status.refetch();
  }, [timeUp]);

  // Kết thúc → xoá đơn chờ khỏi store, làm mới giỏ + sàn (món đã bán / mở bán lại)
  useEffect(() => {
    if (!done) return;
    if (fromStore) setPendingOrders([]); // mở từ Đơn hàng thì không đụng đơn chờ của checkout
    queryClient.invalidateQueries({ queryKey: ["orders"] }); // danh sách / chi tiết đơn đổi trạng thái
    queryClient.invalidateQueries({ queryKey: cartKeys.cart });
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["wallet"] }); // trả bằng ví → số dư đổi
  }, [done]);

  // Quay lại app (từ VNPay / app khác) → hỏi BE ngay + hỏi tiếp 60 giây.
  // Nếu vừa từ trang thanh toán về mà đơn chưa PAID (thoát giữa chừng, huỷ…) → toast "Chưa nhận được xác nhận…";
  // đơn vẫn Chờ thanh toán, bấm thanh toán lại được (VNPay hoặc Ví)
  useEffect(() => {
    const sub = AppState.addEventListener("change", async (s) => {
      if (s !== "active" || done) return;
      setPollUntil(Date.now() + POLL_WINDOW_MS);
      const from = returningFrom.current;
      returningFrom.current = null;
      const res = await status.refetch();
      if (from && res.data && !res.data.every((o) => o.status === ORDER_STATUS.PAID)) {
        showToast(`Chưa nhận được xác nhận thanh toán từ ${PAYMENT_METHOD_LABEL[from]}`);
      }
    });
    return () => sub.remove();
  }, [done]);

  const leave = useCallback(() => {
    if (done) return router.dismissTo("/");
    Alert.alert(
      "Rời màn thanh toán?",
      `Đơn vẫn được giữ đến ${dayjs(deadlineMs).format("HH:mm")}. Bạn có thể thanh toán tiếp từ Giỏ hàng hoặc Đơn hàng của tôi.`,
      [
        { text: "Ở lại", style: "cancel" },
        {
          text: "Rời đi",
          onPress: () =>
            fromStore ? router.dismissTo("/cart") : router.back(),
        },
      ],
    );
  }, [done, deadlineMs]);

  // Nút Back Android → hỏi như nút ←
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => sub.remove();
  }, [leave]);

  if (!orders.length) return <Redirect href="/cart" />;

  const total = orders.reduce((s, o) => s + o.totalAmount, 0);

  if (allPaid) {
    return (
      <Result
        icon="checkmark-circle"
        iconColor={colors.success}
        title="Thanh toán thành công"
        description={
          paidBy === PAYMENT_METHOD.WALLET
            ? "Đã trừ tiền trong Ví ReHome. ReHome sẽ đóng gói và giao hàng cho bạn."
            : "ReHome sẽ đóng gói và giao hàng cho bạn. Bạn sẽ nhận thông báo khi đơn được gửi đi."
        }
        orders={orders}
      />
    );
  }
  if (expired) {
    return (
      <Result
        icon="time-outline"
        iconColor={colors.error}
        title="Đơn đã hết hạn thanh toán"
        description="Đơn đã tự huỷ và các món được mở bán lại. Nếu bạn lỡ trả tiền sau khi hết giờ, tiền sẽ được hoàn vào ví ReHome."
        orders={orders}
      />
    );
  }

  const pendingIds = () =>
    ids.filter((id) => statusOf(id) === ORDER_STATUS.PENDING_PAYMENT);

  const payWithGateway = async () => {
    setPaying(true);
    try {
      const { payUrl } = await paymentApi.startPayment({
        orderIds: pendingIds(),
        method,
      });
      setOpened(true);
      if (!payUrl)
        return showToast(
          "Bản thử: chưa nối cổng thật — dùng nút Mock bên dưới",
        );
      setGateway(method);
      setPollUntil(Date.now() + POLL_WINDOW_MS);
      returningFrom.current = method;
      // [TẠM] dev build hiện tại chưa có module native expo-web-browser → mở trình duyệt ngoài.
      // Quay lại app → AppState "active" → hỏi BE (effect bên trên).
      // Lần build lại dev build sau → đổi sang WebBrowser.openBrowserAsync (mở ngay trong app)
      await Linking.openURL(payUrl);
    } catch (e) {
      Alert.alert(`Chưa mở được ${PAYMENT_METHOD_LABEL[method]}`, e.message);
    } finally {
      setPaying(false);
    }
  };

  // Ví: trừ tiền + đơn PAID trong một lần gọi → hỏi BE lại là ra màn Thành công
  const payWithWallet = async () => {
    setPaying(true);
    try {
      await paymentApi.startPayment({
        orderIds: pendingIds(),
        method: PAYMENT_METHOD.WALLET,
      });
      setPaidBy(PAYMENT_METHOD.WALLET);
      await status.refetch();
    } catch (e) {
      showToast(e.message);
      if (e.code === ERROR_CODES.INSUFFICIENT_BALANCE)
        setMethod(DEFAULT_GATEWAY); // số dư vừa đổi → trả qua VNPay
    } finally {
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      setPaying(false);
    }
  };

  const pay = () =>
    method === PAYMENT_METHOD.WALLET
      ? Alert.alert(
          `Trả ${formatVnd(total)} bằng Ví ReHome?`,
          "Tiền được trừ ngay trong ví.",
          [
            { text: "Huỷ", style: "cancel" },
            { text: "Thanh toán", onPress: payWithWallet },
          ],
        )
      : payWithGateway();

  const check = async () => {
    setChecking(true);
    try {
      const res = await status.refetch();
      if (!res.data?.every((o) => o.status === ORDER_STATUS.PAID)) {
        showToast(
          `Chưa nhận được xác nhận thanh toán từ ${PAYMENT_METHOD_LABEL[gateway ?? method]}`,
        );
      }
    } finally {
      setChecking(false);
    }
  };

  const mockPay = async (ok) => {
    await paymentApi.mockPayOrders(ids, ok);
    if (!ok) showToast("Thanh toán chưa thành công, bạn có thể thử lại");
    status.refetch();
  };

  return (
    <Screen
      scroll
      header={<AppHeader title="Chờ thanh toán" onBack={leave} />}
      contentStyle={styles.content}
      footer={
        <View style={styles.footerCol}>
          <Button
            title={
              method === PAYMENT_METHOD.WALLET
                ? `Trả bằng Ví ReHome · ${formatVnd(total)}`
                : opened && gateway === method
                  ? `Mở lại ${PAYMENT_METHOD_LABEL[method]} để thanh toán`
                  : `Thanh toán qua ${PAYMENT_METHOD_LABEL[method]} · ${formatVnd(total)}`
            }
            loading={paying}
            onPress={pay}
          />
          {method !== PAYMENT_METHOD.WALLET ? (
            <Button
              title="Tôi đã thanh toán — kiểm tra lại"
              variant="secondary"
              loading={checking}
              onPress={check}
            />
          ) : null}
        </View>
      }
    >
      <PaymentCountdown seconds={left} />

      <View style={styles.holdBox}>
        <Text style={styles.holdTitle}>Sản phẩm đang được giữ cho bạn</Text>
        <Text style={styles.text}>
          Trong thời gian này không ai mua được các món của bạn. Hết giờ mà chưa
          thanh toán, đơn tự huỷ và hàng mở bán lại.
        </Text>
      </View>

      <View style={styles.table}>
        {orders.map((o, i) => (
          <View key={o.id} style={styles.row}>
            {/* Ảnh món để nhận ra đang trả cho món nào. Bấm → xem ảnh to, KHÔNG mở trang sản phẩm:
                món đang RESERVED nên trang sản phẩm sẽ báo "đang có người khác thanh toán" — dễ hiểu nhầm */}
            {orderThumb(o) ? (
              <Pressable
                onPress={() => openPhoto([orderThumb(o)])}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Xem ảnh ${orderLabel(o)}`}
                style={styles.thumb}
              >
                <RemoteImage
                  source={{ uri: orderThumb(o) }}
                  style={StyleSheet.absoluteFill}
                />
              </Pressable>
            ) : (
              <View style={styles.thumb}>
                <Ionicons
                  name="shirt-outline"
                  size={20}
                  color={colors.textSecondary}
                />
              </View>
            )}
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle} numberOfLines={2}>
                {orders.length > 1 ? `Đơn ${i + 1} — ` : ""}
                {orderLabel(o)}
              </Text>
              <Text style={styles.rowSub}>
                {o.orderNo} · Tiền hàng {formatVnd(o.subtotal)} + phí ship{" "}
                {formatVnd(o.shippingFee)}
              </Text>
            </View>
            <Text style={styles.rowAmount}>{formatVnd(o.totalAmount)}</Text>
          </View>
        ))}
        <View style={[styles.row, styles.totalRow]}>
          <Text style={styles.rowTitle}>Tổng thanh toán</Text>
          <Text style={styles.total}>{formatVnd(total)}</Text>
        </View>
      </View>
      <View style={styles.methodBox}>
        <Text style={styles.methodTitle}>PHƯƠNG THỨC</Text>
        <PaymentMethodPicker
          value={method}
          onChange={(m) => {
            setMethod(m);
            setStoreMethod(m); // nhớ cho lần mua sau (màn Đặt hàng không còn chỗ chọn)
          }}
          amount={total}
        />
      </View>

      <NoteBox>
        Trả xong trên trang VNPay, bấm Back để quay lại ReHome. Màn hình chưa
        đổi? Bấm "Kiểm tra lại".
      </NoteBox>

      {__DEV__ && MOCK.payment ? (
        <NoteBox>
          <View style={styles.mock}>
            <Text style={styles.mockTitle}>Mock (chỉ bản dev)</Text>
            <Button
              title="Cổng thanh toán: thành công"
              variant="text"
              onPress={() => mockPay(true)}
            />
            <Button
              title="Cổng thanh toán: thất bại"
              variant="text"
              onPress={() => mockPay(false)}
            />
            <Button
              title="Chỉ còn 30 giây"
              variant="text"
              onPress={() => {
                ordersApi.mockShortenDeadline(ids);
                status.refetch();
              }}
            />
          </View>
        </NoteBox>
      ) : null}
      {viewer}
    </Screen>
  );
}

// Màn kết quả (thành công / hết hạn). Wireframe chưa vẽ (PHASE3_GUIDE 0.4 #10). "Xem đơn hàng" → Phase 4
function Result({ icon, iconColor, title, description, orders }) {
  return (
    <Screen
      header={<AppHeader title="Kết quả thanh toán" />}
      footer={
        <View style={styles.footerCol}>
          <Button
            title="Tiếp tục mua sắm"
            onPress={() => router.dismissTo("/")}
          />
          <Button
            title="Xem đơn hàng"
            variant="secondary"
            onPress={() =>
              router.replace(
                orders.length === 1
                  ? `/orders/${orders[0].id}`
                  : "/orders?tab=PROCESSING",
              )
            }
          />
        </View>
      }
    >
      <View style={styles.result}>
        <Ionicons name={icon} size={72} color={iconColor} />
        <Text style={styles.resultTitle}>{title}</Text>
        <Text style={styles.resultDesc}>{description}</Text>
        <View style={styles.resultList}>
          {orders.map((o) => (
            <Text key={o.id} style={styles.text}>
              Đơn {o.orderNo} — {orderLabel(o)}
            </Text>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  methodBox: { gap: spacing.sm },
  methodTitle: { ...textStyles.label, color: colors.textSecondary },
  text: { ...textStyles.body, color: colors.text },
  footerCol: { gap: spacing.sm },
  holdBox: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.input,
    backgroundColor: colors.highlight,
  },
  loading: { marginTop: spacing.xxl },

  holdTitle: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  table: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  rowInfo: { flex: 1, gap: 2 },
  thumb: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  rowTitle: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  rowSub: { ...textStyles.caption, color: colors.textSecondary },
  rowAmount: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  totalRow: {
    borderBottomWidth: 0,
    backgroundColor: colors.background,
    justifyContent: "space-between",
  },
  total: { ...textStyles.title, fontFamily: fonts.bold, color: colors.primary },
  mock: { gap: spacing.xs, alignItems: "flex-start" },
  mockTitle: { ...textStyles.label, color: colors.textSecondary },
  result: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  resultTitle: { ...textStyles.title, color: colors.text, textAlign: "center" },
  resultDesc: {
    ...textStyles.body,
    color: colors.textSecondary,
    textAlign: "center",
  },
  resultList: { alignItems: "center", gap: spacing.xs, marginTop: spacing.sm },
});
