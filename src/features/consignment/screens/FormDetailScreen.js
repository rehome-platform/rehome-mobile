import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { NoteBox } from "@/components/ui/NoteBox";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusTimeline } from "@/components/ui/StatusTimeline";
import { useAuthStore } from "@/stores/authStore";
import { FORM_STATUS, isReturnedAtCounter } from "@/constants/consignment";
import { formatVnd } from "@/utils/money";
import { daysLeft } from "@/utils/consignment";
import { consignmentApi } from "@/features/consignment/api/consignmentApi";
import { consignKeys } from "@/features/consignment/api/queryKeys";
import { StatusBadge } from "@/features/consignment/components/StatusBadge";
import { listedProductOf } from "@/features/consignment/hooks/useMyConsignItems";
import { usePhotoViewer } from "@/components/ui/PhotoViewer";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/consign");
const fmtDate = (d) => dayjs(d).format("DD/MM/YYYY");
const leftText = (n) =>
  n > 0 ? `Còn ${n} ngày` : n === 0 ? "Hạn chót hôm nay" : "Đã quá hạn";

// Đã duyệt → (mang đồ tới) → INSPECTING: đang kiểm định tại quầy. BE GIỮ INSPECTING cả sau khi lập biên nhận
// (không có trạng thái sau đó) → mọi chỗ xử lý biên nhận phải nhận cả hai trạng thái
const isInProgress = (form) =>
  form.status === FORM_STATUS.APPROVED ||
  form.status === FORM_STATUS.INSPECTING;

// Tiến trình theo trạng thái (chỉ PENDING / APPROVED / INSPECTING có tiến trình)
function buildTimeline(form) {
  const sent = {
    title: "Đã gửi yêu cầu",
    desc: dayjs(form.createdAt).format("HH:mm DD/MM/YYYY"),
    state: "done",
  };
  if (form.status === FORM_STATUS.PENDING) {
    return [
      sent,
      {
        title: "ReHome đang duyệt",
        desc: "Thường trong 1–2 ngày làm việc",
        state: "active",
      },
      { title: "Mang đồ đến địa điểm ký gửi", state: "todo" },
      { title: "Kiểm định & nhận hàng", state: "todo" },
    ];
  }
  if (isInProgress(form)) {
    // Đang kiểm định / đã có biên nhận = đã mang đồ đến
    const atWarehouse =
      form.status === FORM_STATUS.INSPECTING || !!form.receiptId;
    return [
      sent,
      { title: "ReHome đã duyệt", state: "done" },
      atWarehouse
        ? { title: "Đã mang đồ đến địa điểm ký gửi", state: "done" }
        : {
            title: "Mang đồ đến địa điểm ký gửi",
            desc: `Trước ${fmtDate(form.bringInDeadline)}`,
            state: "active",
          },
      form.receiptConfirmed
        ? {
            title: "Kiểm định & nhận hàng",
            desc: "Bạn đã xác nhận biên nhận",
            state: "done",
          }
        : {
            title: "Kiểm định & nhận hàng",
            desc: form.receiptId
              ? "Chờ bạn xác nhận biên nhận"
              : atWarehouse
                ? "Nhân viên đang kiểm định món của bạn"
                : undefined,
            state: atWarehouse ? "active" : "todo",
          },
      // Xác nhận biên nhận ≠ đã lên sàn: còn bước ReHome nhập kho (tạo sản phẩm, gắn mã SKU)
      form.listedProduct
        ? { title: "Đã lên sàn", state: "done" }
        : {
            title: "Nhập kho & lên sàn",
            desc: form.receiptConfirmed ? "Nhân viên đang nhập kho" : undefined,
            state: form.receiptConfirmed ? "active" : "todo",
          },
    ];
  }
  return null;
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

// Khối "Việc cần làm" đầu màn khi đã duyệt
function ApprovedTodo({ form }) {
  if (form.listedProduct) {
    return (
      <View style={styles.todo}>
        <Text style={styles.todoTitle}>Món đã lên sàn</Text>
        <Text style={styles.todoText}>
          ReHome đã nhập kho và đăng bán món này. Theo dõi giá, kỳ ký gửi ở
          "Xem món đang bán".
        </Text>
      </View>
    );
  }
  if (form.receiptConfirmed) {
    return (
      <View style={styles.todo}>
        <Text style={styles.todoTitle}>Đã giao hàng · Chờ lên sàn</Text>
        <Text style={styles.todoText}>
          Bạn đã xác nhận biên nhận, ReHome đã nhận món. Nhân viên nhập kho xong
          thì món lên sàn và bạn nhận thông báo.
        </Text>
      </View>
    );
  }

  if (form.receiptId) {
    return (
      <View style={styles.todo}>
        <Text style={styles.todoTitle}>ReHome đã lập biên nhận</Text>
        <Text style={styles.todoText}>
          Đọc và xác nhận biên nhận để hàng được đăng bán.
        </Text>
      </View>
    );
  }

  if (form.status === FORM_STATUS.INSPECTING) {
    return (
      <View style={styles.todo}>
        <Text style={styles.todoTitle}>Đang kiểm định</Text>
        <Text style={styles.todoText}>
          Nhân viên đang kiểm tra món và thống nhất giá với bạn. Kiểm định xong,
          biên nhận sẽ hiện ở đây để bạn xác nhận.
        </Text>
      </View>
    );
  }
  const left = daysLeft(form.bringInDeadline);
  return (
    <View style={styles.todo}>
      <Text style={styles.todoTitle}>Việc cần làm</Text>
      <Text style={styles.todoText}>
        Mang đồ đến <Text style={styles.bold}>{form.warehouse?.name}</Text>{" "}
        trước <Text style={styles.bold}>{fmtDate(form.bringInDeadline)}</Text>.
      </Text>
      <Text style={[styles.todoText, left <= 2 && styles.urgent]}>
        {leftText(left)} · Quá hạn thì yêu cầu tự huỷ.
      </Text>
    </View>
  );
}

// Nút chính ở đáy theo trạng thái
function Footer({ form }) {
  if (form.status === FORM_STATUS.PENDING) {
    // "Huỷ form" ẩn: chưa có API huỷ (guide 0.4 #5)
    if (form.receiptConfirmed) {
      // Đã xác nhận: không cần mang đồ / đọc mã Member nữa → chỉ xem lại biên nhận
      return (
        <Button
          title="Xem biên nhận"
          variant="secondary"
          onPress={() => router.push(`/receipts/${form.receiptId}`)}
        />
      );
    }

    return (
      <Button
        title="Sửa yêu cầu"
        onPress={() => router.push(`/consign-forms/${form.id}/edit`)}
      />
    );
  }
  // Đã xác nhận biên nhận: không còn cần Mã Member (chỉ dùng khi đến quầy)
  if (isInProgress(form) && form.receiptConfirmed) {
    return (
      <View style={styles.footerCol}>
        {form.listedProduct ? (
          <Button
            title="Xem món đang bán"
            onPress={() => router.push(`/my-products/${form.listedProduct.id}`)}
          />
        ) : null}
        {form.receiptId ? (
          <Button
            title="Xem biên nhận"
            variant={form.listedProduct ? "secondary" : "primary"}
            onPress={() => router.push(`/receipts/${form.receiptId}`)}
          />
        ) : null}
      </View>
    );
  }
  if (isInProgress(form)) {
    return (
      <View style={styles.footerCol}>
        {form.receiptId ? (
          <Button
            title="Xem biên nhận"
            onPress={() => router.push(`/receipts/${form.receiptId}`)}
          />
        ) : null}
        <Button
          title="Mã Member của tôi"
          variant={form.receiptId ? "secondary" : "primary"}
          onPress={() => router.push("/profile/member-code")}
        />
      </View>
    );
  }
  // Trả lại tại quầy: món đã được xem tận tay và không đạt → mở form TRỐNG, không điền lại món vừa bị trả
  if (isReturnedAtCounter(form)) {
    return (
      <Button
        title="Ký gửi món khác"
        onPress={() => router.push("/consign-forms/new")}
      />
    );
  }
  // Bị từ chối / hết hạn → tạo form mới, điền sẵn thông tin cũ (làm ở 3d)
  return (
    <Button
      title={
        form.status === FORM_STATUS.REJECTED
          ? "Ký gửi lại từ thông tin này"
          : "Ký gửi món mới"
      }
      onPress={() =>
        router.push({
          pathname: "/consign-forms/new",
          params: { fromFormId: form.id },
        })
      }
    />
  );
}

export default function FormDetailScreen() {
  const { id } = useLocalSearchParams();
  const status = useAuthStore((s) => s.status);
  const query = useQuery({
    queryKey: consignKeys.form(id),
    queryFn: () => consignmentApi.getForm(id),
    enabled: status === "authenticated",
  });
  // Cùng khoá cache với tab Ký gửi → thường đã có sẵn, không gọi thêm
  const products = useQuery({
    queryKey: consignKeys.products(),
    queryFn: () => consignmentApi.getMyProducts({ page: 0, size: 50 }),
    enabled: status === "authenticated" && !!query.data?.receiptConfirmed,
  });
  const { open: openPhoto, viewer } = usePhotoViewer();

  if (status !== "authenticated") return <Redirect href="/login" />;

  const header = <AppHeader title="Chi tiết yêu cầu" onBack={goBack} />;

  if (query.isPending) {
    return (
      <Screen header={header}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (query.isError) {
    const notFound = query.error.status === 403 || query.error.status === 404;
    return (
      <Screen header={header}>
        {notFound ? (
          <EmptyState
            icon="search-outline"
            title="Không tìm thấy yêu cầu"
            description="Yêu cầu không tồn tại hoặc bạn không có quyền xem."
          >
            <Button title="Quay lại" onPress={goBack} />
          </EmptyState>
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

  // Đã xác nhận biên nhận: BE giữ form ở INSPECTING cả sau khi nhập kho, chi tiết form không có productId
  // → tìm sản phẩm sinh ra từ form trong "sản phẩm của tôi" để biết Chờ lên sàn hay Đã lên sàn.
  // Chưa tải được danh sách sản phẩm → không đoán (giữ "Đã nhận hàng")
  const listedProduct =
    query.data?.receiptConfirmed && products.data
      ? listedProductOf(query.data, products.data.content ?? [])
      : undefined;
  const form = {
    ...query.data,
    listedProduct: listedProduct || null,
    awaitingListing: listedProduct === null,
  };
  const timeline = buildTimeline(form);
  const photos = form.photoUrls ?? [];
  const thumb = photos[0];
  const subtitle = [form.categoryName, form.brandName]
    .filter(Boolean)
    .join(" · ");

  return (
    <Screen header={header} footer={<Footer form={form} />} padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={query.refetch}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.topRow}>
          {/* Mã yêu cầu dễ đọc (formNo); id là UUID nên không hiện id */}
          <Text style={styles.code}>
            {form.formNo ? `Mã yêu cầu ${form.formNo}` : "Yêu cầu ký gửi"}
          </Text>
          <StatusBadge form={form} />
        </View>

        {isInProgress(form) ? <ApprovedTodo form={form} /> : null}

        {form.status === FORM_STATUS.APPROVED && !form.receiptId ? (
          <NoteBox>
            Đến quầy, đọc mã Member hoặc số điện thoại cho nhân viên. Moderator
            sẽ kiểm định và thống nhất giá bán với bạn trước khi nhận hàng.
          </NoteBox>
        ) : null}

        {isReturnedAtCounter(form) ? (
          <NoteBox>
            {`Nhân viên đã kiểm tra món tại ${form.warehouse?.name ?? "điểm ký gửi"}${
              form.rejectedAt
                ? ` lúc ${dayjs(form.rejectedAt).format("HH:mm DD/MM/YYYY")}`
                : ""
            } và trả lại cho bạn ngay tại quầy. Món không được nhận ký gửi.`}
          </NoteBox>
        ) : null}

        {form.status === FORM_STATUS.REJECTED ? (
          <Section
            title={isReturnedAtCounter(form) ? "LÝ DO TRẢ LẠI" : "LÝ DO TỪ CHỐI"}
          >
            <View style={styles.reject}>
              <Text style={styles.rejectText}>
                {form.rejectReason || "ReHome không ghi lý do."}
              </Text>
            </View>
          </Section>
        ) : null}

        {form.status === FORM_STATUS.EXPIRED ? (
          <NoteBox>
            {`Yêu cầu đã hết hạn vì quá hạn mang đồ đến địa điểm ký gửi (${fmtDate(form.bringInDeadline)}). Bạn có thể ký gửi lại.`}
          </NoteBox>
        ) : null}

        {timeline ? (
          <Section title="TIẾN TRÌNH">
            <StatusTimeline steps={timeline} />
          </Section>
        ) : null}

        <Section title="SẢN PHẨM">
          <View style={styles.product}>
            {thumb ? (
              // Bấm → xem mọi ảnh đã gửi, vuốt qua lại; nhiều ảnh thì góc ảnh có "+n"
              <Pressable
                onPress={() => openPhoto(photos)}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Xem ${photos.length} ảnh sản phẩm`}
                style={styles.thumb}
              >
                <RemoteImage source={{ uri: thumb }} style={styles.thumbImage} />
                {photos.length > 1 ? (
                  <Text style={styles.thumbCount}>+{photos.length - 1}</Text>
                ) : null}
              </Pressable>
            ) : (
              <View style={styles.thumb} />
            )}
            <View style={styles.productInfo}>
              <Text style={styles.productName}>{form.productName}</Text>
              {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
              <Text style={styles.price}>
                Giá mong muốn {formatVnd(form.desiredPrice)}
              </Text>
            </View>
          </View>
          {form.description ? (
            <Text style={styles.desc}>{form.description}</Text>
          ) : null}
        </Section>

        {form.warehouse ? (
          <Section title="ĐỊA ĐIỂM KÝ GỬI">
            <Text style={styles.whName}>{form.warehouse.name}</Text>
            <Text style={styles.muted}>{form.warehouse.address}</Text>
            {form.warehouse.openingHours ? (
              <Text style={styles.muted}>
                Mở cửa {form.warehouse.openingHours}
              </Text>
            ) : null}
            {form.status === FORM_STATUS.APPROVED ? (
              <Text
                style={styles.link}
                accessibilityRole="link"
                onPress={() =>
                  Linking.openURL(
                    `geo:0,0?q=${encodeURIComponent(form.warehouse.address)}`,
                  )
                }
              >
                Chỉ đường
              </Text>
            ) : null}
          </Section>
        ) : null}
      </ScrollView>
      {viewer}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, gap: spacing.lg },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  code: { flex: 1, ...textStyles.body, color: colors.textSecondary },
  section: { gap: spacing.sm },
  sectionTitle: {
    ...textStyles.label,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  todo: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  todoTitle: { ...textStyles.heading, color: colors.text },
  todoText: { ...textStyles.body, color: colors.text },
  urgent: { fontFamily: fonts.semibold, color: colors.error },
  bold: { fontFamily: fonts.semibold },
  reject: {
    padding: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.error,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  rejectText: { ...textStyles.body, color: colors.text },
  product: { flexDirection: "row", gap: spacing.md },
  thumb: {
    width: 72,
    height: 72,
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  thumbImage: { width: "100%", height: "100%" },
  thumbCount: {
    position: "absolute",
    right: 4,
    bottom: 4,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: "rgba(0,0,0,0.55)",
    color: colors.onPrimary,
    ...textStyles.caption,
  },
  productInfo: { flex: 1, gap: 2 },
  productName: { ...textStyles.heading, color: colors.text },
  muted: { ...textStyles.body, color: colors.textSecondary },
  price: { ...textStyles.body, fontFamily: fonts.semibold, color: colors.text },
  desc: { ...textStyles.body, color: colors.text },
  whName: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  link: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.accent,
    textDecorationLine: "underline",
  },
  footerCol: { gap: spacing.sm },
});
