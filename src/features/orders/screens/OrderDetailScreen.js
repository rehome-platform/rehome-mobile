import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { refreshActive } from "@/lib/query/refresh";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { EmptyState } from "@/components/ui/EmptyState";
import { NoteBox } from "@/components/ui/NoteBox";
import { useAuthStore } from "@/stores/authStore";
import { formatVnd } from "@/utils/money";
import { formatPhone } from "@/utils/format";
import { showToast } from "@/utils/toast";
import { formatCountdown } from "@/hooks/useCountdown";
import { ERROR_CODES } from "@/constants/errorCodes";
import {
  CANCEL_REASON_LABEL,
  ORDER_STATUS as S,
  PAYMENT_METHOD_LABEL,
} from "@/constants/order";
import { useAddresses } from "@/features/addresses/hooks/useAddresses";
import { ordersApi } from "../api/ordersApi";
import { useOrder, useOrderMutation, useTracking } from "../hooks/useOrders";
import { useSecondsLeft } from "../hooks/useSecondsLeft";
import { toDate } from "../utils/time";
import {
  canCancel,
  canChangeAddress,
  canConfirm,
  canPay,
  canRate,
  canTrack,
  formatTimeLeft,
  orderStepOf,
  wasRefunded,
  ghnTrackingUrl,
  GHN_PUBLIC_TRACKING,
  returnDeadlineOf,
  trackingEventLabel,
} from "../utils/orderRules";
import { OrderStatusBadge } from "../components/OrderStatusBadge";
import { OrderStepper } from "../components/OrderStepper";
import { OrderItemRow } from "../components/OrderItemRow";
import { ConfirmReceiptDialog } from "../components/ConfirmReceiptDialog";
import { OrderMockPanel } from "../components/OrderMockPanel";
import { ListGroup, ListItem } from "@/components/ui/ListItem";
import { RETURN_STATUS_LABEL } from "@/constants/returns";
import { canRequestReturn } from "@/features/returns/utils/returnRules";
import { StarRating } from "../components/StarRating";
import { useReturn } from "@/features/returns/hooks/useReturns";
import { MessageWarehouseButton } from "@/features/chat/components/MessageWarehouseButton";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/orders");
const fmt = (v) => (v ? toDate(v).format("DD/MM/YYYY HH:mm") : "");

const CHECKLIST = [
  "Đúng món, đúng size như mô tả",
  "Tình trạng khớp với kết luận kiểm định",
  "Không rách, bẩn hay hỏng khi vận chuyển",
];

// Khung thông tin nổi bật (viền đậm) — dùng cho mọi trạng thái
function InfoBox({ title, children, strong }) {
  return (
    <View style={[styles.infoBox, strong && styles.infoBoxStrong]}>
      {title ? <Text style={styles.infoTitle}>{title}</Text> : null}
      {typeof children === "string" ? (
        <Text style={styles.text}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

// right: nút nhỏ bên phải tiêu đề (vd "Đổi" ở GIAO ĐẾN)
function Section({ title, right, children }) {
  return (
    <View style={styles.section}>
      {right ? (
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {right}
        </View>
      ) : (
        <Text style={styles.sectionTitle}>{title}</Text>
      )}
      {children}
    </View>
  );
}

function MoneyRow({ label, value, strong }) {
  return (
    <View style={styles.moneyRow}>
      <Text style={strong ? styles.strong : styles.muted}>{label}</Text>
      <Text style={strong ? styles.total : styles.text}>{value}</Text>
    </View>
  );
}

// Chờ thanh toán: đếm ngược theo BE; về 0 → tải lại (BE tự huỷ)
function PendingBlock({ order, onExpire }) {
  const left = useSecondsLeft(
    order.paymentDeadline ? toDate(order.paymentDeadline).valueOf() : 0,
  );
  useEffect(() => {
    if (left === 0) onExpire();
  }, [left === 0]);
  return (
    <InfoBox
      strong
      title={
        left > 0
          ? `Còn ${formatCountdown(left)} để thanh toán`
          : "Đã hết hạn thanh toán"
      }
    >
      {left > 0
        ? "Hàng đang được giữ cho bạn. Hết giờ mà chưa thanh toán, đơn tự huỷ và hàng mở bán lại."
        : "Đơn sẽ tự huỷ, các món được mở bán lại."}
    </InfoBox>
  );
}

// BR-11 · Chi tiết đơn (7 trạng thái)
export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams();
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = useOrder(id);
  const order = query.data;
  const shipping = order?.status === S.SHIPPING;
  const tracking = useTracking(id, shipping);
  const addresses = useAddresses();
  const cancel = useOrderMutation(ordersApi.cancelOrder);
  const [confirming, setConfirming] = useState(false);
  const returnReq = useReturn(order?.returnRequestId); // đơn đã có yêu cầu trả → lấy trạng thái cho dòng lối vào

  if (!isAuthed) return <Redirect href="/login" />;

  const header = (
    <AppHeader title={order?.orderNo ?? "Chi tiết đơn"} onBack={goBack} />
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
        {query.error.status === 404 || query.error.status === 403 ? (
          <EmptyState icon="receipt-outline" title="Không tìm thấy đơn hàng" />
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

  // Địa chỉ: bản chụp lúc đặt (ordersApi.real ghép từ các trường shipping* của BE); mock không có → tra sổ địa chỉ
  const address =
    order.shippingAddress ??
    addresses.data?.find((a) => a.id === order.shippingAddressId);

  const subline =
    {
      [S.DELIVERED]: `Giao lúc ${fmt(order.deliveredAt)} · ${order.warehouseName}`,
      [S.COMPLETED]: `Hoàn thành ${order.completedAt ? toDate(order.completedAt).format("DD/MM/YYYY") : ""} · ${order.warehouseName}`,
      [S.CANCELLED]: order.warehouseName,
    }[order.status] ??
    `Đặt lúc ${fmt(order.createdAt)} · ${order.warehouseName}`;

  const confirmCancel = () =>
    Alert.alert(
      `Huỷ đơn ${order.orderNo}?`,
      // Có mã giảm giá: hoàn đúng số đã trả (totalAmount đã trừ giảm), không phải giá gốc; mã không được trả lại
      `Bạn được hoàn ${formatVnd(order.totalAmount)} (gồm phí vận chuyển${
        Number(order.discountAmount) > 0 ? ", đã trừ phần giảm giá" : ""
      }) vào ví ReHome.${
        Number(order.discountAmount) > 0 && order.voucherCode
          ? ` Mã ${order.voucherCode} đã dùng cho đơn này không được trả lại.`
          : ""
      }`,
      [
        { text: "Không", style: "cancel" },
        {
          text: "Huỷ đơn",
          style: "destructive",
          onPress: () =>
            cancel.mutate(order.id, {
              onSuccess: () => showToast("Đã huỷ đơn, hoàn tiền vào ví"),
              onError: (e) =>
                showToast(
                  e.code === ERROR_CODES.CANNOT_CANCEL_AFTER_PACKING
                    ? "ReHome vừa đóng gói, không huỷ được nữa"
                    : e.message,
                ),
            }),
        },
      ],
    );

  const copyCode = async () => {
    await Clipboard.setStringAsync(order.ghnTrackingCode);
    showToast("Đã sao chép mã vận đơn");
  };

  // Nút chính theo trạng thái
  let footer = null;
  if (canPay(order)) {
    footer = (
      <Button
        title={`Thanh toán · ${formatVnd(order.totalAmount)}`}
        onPress={() =>
          router.push({ pathname: "/payment", params: { orderIds: order.id } })
        }
      />
    );
  } else if (canCancel(order)) {
    footer = (
      <Button
        title="Huỷ đơn"
        variant="neutral"
        loading={cancel.isPending}
        onPress={confirmCancel}
      />
    );
  } else if (GHN_PUBLIC_TRACKING && shipping && order.ghnTrackingCode) {
    footer = (
      <Button
        title="Xem trên GHN"
        variant="secondary"
        onPress={() => Linking.openURL(ghnTrackingUrl(order.ghnTrackingCode))}
      />
    );
  } else if (canConfirm(order)) {
    footer = (
      <Button
        title="Xác nhận đã nhận hàng"
        onPress={() => setConfirming(true)}
      />
    );
  } else if (
    order.status === S.COMPLETED &&
    !(order.serviceRating != null && !canRate(order))
  ) {
    // Đã đánh giá → mục "Đánh giá của bạn" trong màn đã hiện đủ + có link xem chi tiết, không cần nút chân màn
    footer = (
      <Button
        title={canRate(order) ? "Đánh giá dịch vụ" : "Xem đánh giá của bạn"}
        variant={canRate(order) ? "primary" : "secondary"}
        onPress={() => router.push(`/orders/${order.id}/rating`)} // nhánh 2: BR-14
      />
    );
  } else if (order.status === S.CANCELLED) {
    const rebuyId = order.items.length === 1 ? order.items[0].productId : null;
    footer =
      wasRefunded(order) || rebuyId ? (
        <View style={styles.footerRow}>
          {wasRefunded(order) ? (
            <Button
              title="Xem ví của tôi"
              onPress={() => router.push("/wallet")}
              style={styles.flex}
            />
          ) : null}
          {rebuyId ? (
            <Button
              title="Mua lại món này"
              variant="secondary"
              onPress={() => router.push(`/products/${rebuyId}`)}
              style={styles.flex}
            />
          ) : null}
        </View>
      ) : null;
  }

  return (
    <Screen
      onRefresh={refreshActive}
      scroll
      header={header}
      footer={footer}
      contentStyle={styles.content}
    >
      <View style={styles.topRow}>
        <Text style={styles.muted}>{subline}</Text>
        <OrderStatusBadge status={order.status} />
      </View>

      {orderStepOf(order) >= 0 ? (
        <OrderStepper step={orderStepOf(order)} />
      ) : null}

      {/* Phase 5: trả hàng — Đã giao hoặc Hoàn thành, còn hạn 3 ngày kể từ lúc giao.
          Đặt ngay dưới thanh bước (không để cuối trang) cho dễ thấy */}
      {canRequestReturn(order) ? (
        <View style={styles.returnBox}>
          <View style={styles.flex}>
            <Text style={styles.strong}>Hàng có vấn đề?</Text>
            <Text style={styles.muted}>
              Còn {formatTimeLeft(returnDeadlineOf(order))} để yêu cầu trả hàng
              (hạn {returnDeadlineOf(order).format("DD/MM HH:mm")})
            </Text>
          </View>
          <Button
            title="Trả hàng"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: "/returns/new",
                params: { orderId: order.id },
              })
            }
            style={styles.smallBtn}
          />
        </View>
      ) : null}
      {order.returnRequestId ? (
        <ListGroup>
          <ListItem
            icon="return-down-back-outline"
            title="Yêu cầu trả hàng"
            description={
              returnReq.data
                ? RETURN_STATUS_LABEL[returnReq.data.status]
                : undefined
            }
            onPress={() => router.push(`/returns/${order.returnRequestId}`)}
          />
        </ListGroup>
      ) : null}

      {/* ---- Khối theo trạng thái ---- */}
      {order.status === S.PENDING_PAYMENT ? (
        <PendingBlock order={order} onExpire={() => query.refetch()} />
      ) : null}

      {order.status === S.PAID ? (
        <InfoBox title="Còn huỷ được tới khi ReHome đóng gói">
          {Number(order.discountAmount) > 0
            ? `Huỷ bây giờ được hoàn ${formatVnd(order.totalAmount)} — đúng số đã trả, gồm phí vận chuyển — vào ví ReHome. Mã giảm giá không được trả lại.`
            : "Huỷ bây giờ được hoàn 100% (gồm phí vận chuyển) vào ví ReHome."}
        </InfoBox>
      ) : null}

      {order.status === S.PACKING ? (
        <InfoBox title="ReHome đang đóng gói">
          Đơn không huỷ được nữa. ReHome sẽ bàn giao cho GHN sớm.
        </InfoBox>
      ) : null}

      {order.status === S.PACKED ? (
        <InfoBox title="ReHome đã đóng gói xong">
          Đơn đã có mã vận đơn GHN và đang chờ shipper tới lấy. Đơn không huỷ
          được nữa.
        </InfoBox>
      ) : null}

      {shipping ? (
        <>
          {order.ghnTrackingCode ? (
            <View style={styles.codeBox}>
              <View style={styles.flex}>
                <Text style={styles.muted}>Mã vận đơn GHN</Text>
                <Text style={styles.code}>{order.ghnTrackingCode}</Text>
              </View>
              <Button
                title="Sao chép"
                variant="secondary"
                onPress={copyCode}
                style={styles.smallBtn}
              />
            </View>
          ) : null}
          <Button
            title="Xem tất cả hành trình"
            variant="text"
            onPress={() => router.push(`/orders/${order.id}/tracking`)}
          />

          <Section title="HÀNH TRÌNH">
            {(tracking.data?.events ?? []).slice(0, 3).map((e, i) => (
              <View key={`${e.timestamp}-${i}`} style={styles.event}>
                <View
                  style={[styles.eventDot, i === 0 && styles.eventDotNow]}
                />
                <View style={styles.flex}>
                  <Text style={i === 0 ? styles.strong : styles.text}>
                    {trackingEventLabel(e)}
                  </Text>
                  <Text style={styles.muted}>
                    {fmt(e.timestamp)}
                    {e.location ? ` · ${e.location}` : ""}
                  </Text>
                </View>
              </View>
            ))}
            {tracking.data && !tracking.data.events.length ? (
              <Text style={styles.muted}>Chưa có cập nhật từ GHN.</Text>
            ) : null}
          </Section>
          <InfoBox title="Không huỷ đơn được nữa">
            Hàng đã được gửi đi. Nếu nhận hàng không đúng mô tả, bạn bấm Trả
            hàng trong thời hạn trả hàng (hiện trên đơn sau khi giao).
          </InfoBox>
        </>
      ) : null}

      {/* Đã giao / hoàn thành / huỷ do giao thất bại: trước đây mất hẳn phần hành trình → vẫn xem lại được */}
      {!shipping && canTrack(order) ? (
        <View style={styles.codeBox}>
          <View style={styles.flex}>
            <Text style={styles.muted}>Mã vận đơn GHN</Text>
            <Text style={styles.code}>{order.ghnTrackingCode}</Text>
          </View>
          <Button
            title="Xem hành trình"
            variant="secondary"
            onPress={() => router.push(`/orders/${order.id}/tracking`)}
            style={styles.smallBtn}
          />
        </View>
      ) : null}

      {order.status === S.DELIVERED ? (
        <>
          <InfoBox strong title="Bạn đã nhận được hàng chưa?">
            <Text style={styles.text}>
              Kiểm tra hàng rồi bấm xác nhận. Không bấm cũng không sao — hệ
              thống tự hoàn thành đơn sau{" "}
              <Text style={styles.strong}>
                {formatTimeLeft(order.autoCompleteDeadline)}
              </Text>{" "}
              nữa.
            </Text>
            <View style={styles.innerNote}>
              <Text style={styles.text}>
                Hàng có vấn đề thì bấm{" "}
                <Text style={styles.strong}>Trả hàng</Text> ở trên. Đã xác nhận
                rồi vẫn trả được tới{" "}
                <Text style={styles.strong}>
                  {returnDeadlineOf(order)?.format("DD/MM HH:mm")}
                </Text>
                .
              </Text>
            </View>
          </InfoBox>
          {/* PHASE4_GUIDE 0.4 #2: gợi ý kiểm hàng, không bắt tích */}
          <Section title="NÊN KIỂM TRA TRƯỚC KHI XÁC NHẬN">
            {CHECKLIST.map((c) => (
              <Text key={c} style={styles.text}>
                • {c}
              </Text>
            ))}
          </Section>
        </>
      ) : null}

      {order.status === S.COMPLETED ? (
        <Section
          title={
            order.serviceRating != null ? "ĐÁNH GIÁ CỦA BẠN" : "CHƯA ĐÁNH GIÁ"
          }
        >
          {/* Sao màu cam như màn đánh giá (trước là ký tự ★ màu chữ đen) */}
          <View style={styles.starsWrap}>
            <StarRating value={order.serviceRating ?? 0} size={26} />
          </View>
          <Text style={styles.muted}>
            {order.serviceRating != null
              ? `${order.serviceRating}/5 · dịch vụ của ReHome`
              : "Chấm dịch vụ đóng gói và giao hàng của ReHome"}
          </Text>
          {order.ratingComment ? (
            <Text style={styles.text} numberOfLines={3}>
              “{order.ratingComment}”
            </Text>
          ) : null}
          {order.serviceRating != null ? (
            <Text
              style={styles.link}
              accessibilityRole="link"
              onPress={() => router.push(`/orders/${order.id}/rating`)}
            >
              {order.ratingImageUrls?.length
                ? `Xem chi tiết · kèm ${order.ratingImageUrls.length} ảnh ›`
                : "Xem chi tiết đánh giá ›"}
            </Text>
          ) : null}
        </Section>
      ) : null}

      {order.status === S.CANCELLED ? (
        <>
          <InfoBox title="Lý do huỷ">
            {`${CANCEL_REASON_LABEL[order.cancelReason] ?? "Đơn đã huỷ."}${order.cancelledAt ? ` (${fmt(order.cancelledAt)})` : ""}`}
          </InfoBox>
          {wasRefunded(order) ? (
            <InfoBox strong title="ĐÃ HOÀN TIỀN">
              <Text style={styles.refund}>{formatVnd(order.refundAmount)}</Text>
              <MoneyRow label="Tiền hàng" value={formatVnd(order.subtotal)} />
              <MoneyRow
                label="Phí vận chuyển"
                value={formatVnd(order.shippingFee)}
              />
              {Number(order.discountAmount) > 0 ? (
                <MoneyRow
                  label="Đã giảm khi đặt"
                  value={`− ${formatVnd(order.discountAmount)}`}
                />
              ) : null}
              <View style={styles.innerNote}>
                <Text style={styles.text}>
                  Hoàn{" "}
                  <Text style={styles.strong}>
                    {Number(order.discountAmount) > 0
                      ? "đúng số bạn đã trả (đã trừ giảm giá), gồm phí vận chuyển"
                      : "100%, gồm cả phí vận chuyển"}
                  </Text>
                  . Tiền vào <Text style={styles.strong}>ví ReHome</Text>
                  {order.cancelledAt ? ` lúc ${fmt(order.cancelledAt)}` : ""},
                  không chuyển về tài khoản ngân hàng.
                </Text>
              </View>
            </InfoBox>
          ) : null}
        </>
      ) : null}

      {/* ---- Phần chung ---- */}
      <Section title="SẢN PHẨM">
        {order.items.map((it, i) => (
          <OrderItemRow key={`${it.productId ?? "x"}-${i}`} item={it} />
        ))}
      </Section>

      {address ? (
        <Section
          title="GIAO ĐẾN"
          // Hướng A (như Shopee): đổi địa chỉ trên đơn trước khi kho đóng gói, mỗi đơn 1 lần
          right={
            canChangeAddress(order) ? (
              <Text
                style={styles.changeLink}
                onPress={() =>
                  router.push({
                    pathname: "/addresses",
                    params: { select: "order", orderId: order.id },
                  })
                }
                accessibilityRole="button"
                accessibilityLabel="Đổi địa chỉ giao của đơn"
              >
                Đổi
              </Text>
            ) : null
          }
        >
          <Text style={styles.strong}>
            {address.recipientName} · {formatPhone(address.phone)}
          </Text>
          <Text style={styles.muted}>
            {[address.addressDetail, address.wardName, address.provinceName]
              .filter(Boolean)
              .join(", ")}
          </Text>
          {canChangeAddress(order) ? (
            <Text style={styles.addressNote}>
              Sai địa chỉ? Bấm Đổi trước khi ReHome đóng gói (đổi được 1 lần).
            </Text>
          ) : order.addressChangedAt &&
            (order.status === S.PENDING_PAYMENT || order.status === S.PAID) ? (
            <Text style={styles.addressNote}>
              Đơn đã đổi địa chỉ 1 lần. Vẫn sai thì huỷ đơn rồi đặt lại.
            </Text>
          ) : null}
        </Section>
      ) : null}

      <Section title="THANH TOÁN">
        <MoneyRow label="Tiền hàng" value={formatVnd(order.subtotal)} />
        <MoneyRow label="Phí vận chuyển" value={formatVnd(order.shippingFee)} />
        {Number(order.discountAmount) > 0 ? (
          <MoneyRow
            label={`Giảm giá${order.voucherCode ? ` (${order.voucherCode})` : ""}`}
            value={`− ${formatVnd(order.discountAmount)}`}
          />
        ) : null}
        <MoneyRow strong label="Tổng" value={formatVnd(order.totalAmount)} />
        {/* Dựa vào trạng thái (đã qua chờ thanh toán) — paidAt có đơn BE trả rỗng (vd. trả bằng ví) */}
        {order.status !== S.PENDING_PAYMENT &&
        (order.paidAt || order.paymentMethod) ? (
          <Text style={styles.muted}>
            {[
              "Đã thanh toán",
              PAYMENT_METHOD_LABEL[order.paymentMethod],
              order.paidAt ? fmt(order.paidAt) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        ) : null}
      </Section>

      {order.status === S.CANCELLED && wasRefunded(order) ? (
        <NoteBox>
          Số dư ví dùng được ngay để mua món khác, hoặc tạo yêu cầu rút tiền
          trong mục Ví.
        </NoteBox>
      ) : null}
      {/* Hộp thư kho của đơn (warehouseId / warehouseName trong chi tiết đơn) */}
      <MessageWarehouseButton
        warehouseId={order.warehouseId}
        warehouseName={order.warehouseName}
        draft={`Cho mình hỏi về đơn ${order.orderNo}: `}
        from={`/orders/${order.id}`}
      />
      <OrderMockPanel order={order} />

      {confirming ? (
        <ConfirmReceiptDialog
          order={order}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  content: { gap: spacing.lg },
  flex: { flex: 1 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  text: { ...textStyles.body, color: colors.text },
  muted: { flexShrink: 1, ...textStyles.body, color: colors.textSecondary },
  strong: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  infoBox: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  infoBoxStrong: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.highlight,
  },
  infoTitle: { ...textStyles.heading, color: colors.text },
  innerNote: {
    marginTop: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
  },
  section: { gap: spacing.sm },
  sectionTitle: { ...textStyles.label, color: colors.textSecondary },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  changeLink: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.accent,
  },
  addressNote: { ...textStyles.caption, color: colors.textSecondary },
  moneyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  total: { ...textStyles.title, fontFamily: fonts.bold, color: colors.primary },
  refund: {
    ...textStyles.title,
    fontSize: 28,
    lineHeight: 36,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  codeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.input,
  },
  code: { ...textStyles.title, letterSpacing: 1, color: colors.text },
  smallBtn: { minHeight: 36, paddingHorizontal: spacing.md },
  returnBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  event: { flexDirection: "row", gap: spacing.md },
  eventDot: {
    width: 12,
    height: 12,
    marginTop: 4,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  eventDotNow: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  starsWrap: { alignSelf: "flex-start" },
  link: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  footerRow: { flexDirection: "row", gap: spacing.md },
});
