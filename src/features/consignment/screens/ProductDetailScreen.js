import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useEffect, useRef } from "react";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { ClothingIcon } from "@/components/ui/ClothingIcon";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import {
  colors,
  fonts,
  radius,
  shadow,
  spacing,
  textStyles,
  tones,
} from "@/theme";
import { DONATION_STATUS } from "@/constants/donation";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { NoteBox } from "@/components/ui/NoteBox";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuthStore } from "@/stores/authStore";
import {
  END_OF_TERM_DECISION,
  ORDER_STEPS,
  orderStepValue,
  PRODUCT_ENDED_LABEL,
  PRODUCT_STATUS,
  PRODUCT_VIEW,
  RECONSIGN_LIMITS,
  RECONSIGN_STATUS,
} from "@/constants/consignment";
import {
  DEGRADED_CHOICE,
  DEGRADED_SOURCE,
  UNCLAIMED_REASON,
  WITHDRAWAL_STATUS,
} from "@/constants/withdrawal";
import { FEATURES } from "@/config/env";
import { formatVnd } from "@/utils/money";
import {
  commissionRates,
  currentRate,
  daysLeft,
  donateCaseOf,
  formatRate,
  getProductView,
  productTiming,
  reconsignStatusOf,
} from "@/utils/consignment";
import { consignmentApi } from "@/features/consignment/api/consignmentApi";
import { DONATE_ENABLED } from "@/features/consignment/api/donateApi";
import { consignKeys } from "@/features/consignment/api/queryKeys";
import { ProductBadge } from "@/features/consignment/components/ProductBadge";
import { PayoutBreakdown } from "@/features/consignment/components/PayoutBreakdown";
import { TermProgress } from "@/features/consignment/components/TermProgress";
import { PickupInfo } from "@/features/consignment/components/PickupInfo";
import { CounterCheck } from "@/features/consignment/components/CounterCheck";
import { freeWindowOf } from "@/features/withdrawals/utils/withdrawalRules";
import { useDegradedCase } from "@/features/withdrawals/hooks/useDegradedCases";
import { CompensationSummary } from "@/features/withdrawals/components/CompensationSummary";
import { MessageWarehouseButton } from "@/features/chat/components/MessageWarehouseButton";
import { useOpenConversation } from "@/features/chat/hooks/useChat";
import { CONVERSATION_TYPE } from "@/constants/chat";
import { showToast } from "@/utils/toast";
import { usePhotoViewer } from "@/components/ui/PhotoViewer";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/consign");
const PICKUP_POLL_MS = 10000;
// Đã được duyệt / đã chọn nhận lại, đang chờ Member đến quầy (chưa duyệt rút hàng thì chưa cần hỏi nhanh)
const isAwaitingPickup = (p) => {
  const view = getProductView(p);
  return (
    view === PRODUCT_VIEW.PICKUP ||
    (view === PRODUCT_VIEW.WITHDRAWING &&
      p.withdrawalStatus === WITHDRAWAL_STATUS.PENDING_PICKUP)
  );
};
const fmtDate = (d) => dayjs(d).format("DD/MM/YYYY");
const fmtShort = (d) => dayjs(d).format("DD/MM");

// Đầu màn: ảnh, tên, nhãn, "Thương hiệu · Size", "SKU · Kho"
function ProductHead({ product }) {
  const sub = [product.brandName, product.size ? `Size ${product.size}` : null]
    .filter(Boolean)
    .join(" · ");
  const { open, viewer } = usePhotoViewer();
  // Bấm ảnh → xem to; có đủ bộ ảnh (photos) thì vuốt qua cả bộ, không thì chỉ ảnh đại diện
  const urls = product.photos?.length
    ? product.photos.map((p) => p?.url ?? p)
    : [product.photoUrl];
  return (
    <View style={styles.head}>
      {product.photoUrl ? (
        <Pressable
          onPress={() => open(urls)}
          accessibilityRole="imagebutton"
          accessibilityLabel="Xem ảnh sản phẩm"
        >
          <RemoteImage
            source={{ uri: product.photoUrl }}
            style={styles.thumb}
          />
        </Pressable>
      ) : (
        // Chưa có ảnh: khung xám có hình áo (thay ô xám trống trông như ảnh lỗi)
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <ClothingIcon name="shirt" size={32} color={colors.textSecondary} />
        </View>
      )}
      <View style={styles.headInfo}>
        <View style={styles.headTop}>
          <Text style={styles.name}>{product.name}</Text>
          <ProductBadge product={product} />
        </View>
        {sub ? <Text style={styles.muted}>{sub}</Text> : null}
        <Text style={styles.muted}>
          SKU {product.id}
          {product.warehouseName ? ` · ${product.warehouseName}` : ""}
        </Text>
        {/* Gói thành viên đang ưu tiên hiển thị món này (giống nhãn ở danh sách) — chỉ khi đang trên sàn */}
        {product.featured &&
        getProductView(product) === PRODUCT_VIEW.SELLING ? (
          <View style={styles.featured}>
            <Ionicons name="star" size={12} color={tones.warning.fg} />
            <Text style={styles.featuredText}>Nổi bật trên sàn</Text>
          </View>
        ) : null}
      </View>
      {viewer}
    </View>
  );
}
// Phase 5: rút hàng về miễn phí hay mất phí (cửa sổ 7 ngày đầu mỗi kỳ — số lấy từ biên nhận)
function WithdrawWindow({ product }) {
  if (product.freeWithdrawalWindowDays == null) return null;
  const w = freeWindowOf(product);
  return (
    <View style={styles.infoBox}>
      <Text style={styles.boxTitle}>
        {w.isFree
          ? `Rút hàng miễn phí — còn ${w.daysLeft} ngày`
          : `Rút hàng mất phí ${formatVnd(product.withdrawalFee)}`}
      </Text>
      <Text style={styles.body}>
        {w.isFree
          ? `${w.windowDays} ngày đầu mỗi kỳ bạn rút hàng về không mất phí (đến ${w.endsAt.format("DD/MM")}).${
              product.withdrawalFee
                ? ` Sau đó rút mất phí ${formatVnd(product.withdrawalFee)}.`
                : ""
            }`
          : `Đã qua ${w.windowDays} ngày rút miễn phí đầu kỳ ${product.currentTerm}.`}
      </Text>
    </View>
  );
}

// ĐANG BÁN (kỳ thường + kỳ cuối)
function SellingBody({ product }) {
  const t = productTiming(product);
  const rate = currentRate(product);
  const nextRate = commissionRates(product)[product.currentTerm]; // kỳ sau (nếu còn)
  return (
    <>
      <TermProgress product={product} />
      <WithdrawWindow product={product} />
      {t.isLastTerm ? null : (
        <NoteBox>
          {`Hết kỳ ${product.currentTerm} mà chưa bán, hệ thống tự gia hạn sang kỳ ${product.currentTerm + 1}` +
            (nextRate != null
              ? ` và hoa hồng tăng lên ${formatRate(nextRate)}.`
              : ".")}
        </NoteBox>
      )}

      <PayoutBreakdown
        title="NẾU BÁN ĐƯỢC HÔM NAY"
        price={product.currentPrice}
        rate={rate}
        rateLabel={`Hoa hồng kỳ ${product.currentTerm}`}
      >
        <Text style={styles.caption}>
          Giá sàn {formatVnd(product.floorPrice)} — bạn không hạ thấp hơn mức
          này được.
          {t.isLastTerm
            ? ` Hoa hồng kỳ ${product.currentTerm} là ${formatRate(rate)} — mức cao nhất, không tăng thêm.`
            : ""}
        </Text>
      </PayoutBreakdown>

      {t.isLastTerm ? (
        <View style={styles.infoBox}>
          <Text style={styles.boxTitle}>Sắp tới sẽ thế nào</Text>
          <Text style={styles.body}>
            Hết {fmtShort(product.endOfTermDeadline)}, sản phẩm gỡ khỏi sàn và
            chuyển sang <Text style={styles.bold}>Chờ xử lý cuối kỳ</Text>. Bạn
            chọn nhận lại hàng hoặc ký gửi lại với giá mới trước hạn ReHome
            thông báo lúc đó. Quá hạn, món hàng thành vô thừa nhận.
          </Text>
        </View>
      ) : null}
    </>
  );
}

// Tiến trình đơn 4 nấc theo OrderStatus (DELIVERED coi như sắp hoàn thành)
function OrderTracker({ status }) {
  const index =
    status === "DELIVERED"
      ? 3
      : ORDER_STEPS.findIndex((s) => s.value === orderStepValue(status));
  return (
    <View style={styles.tracker}>
      {ORDER_STEPS.map((step, i) => {
        const done = i < index || status === "COMPLETED";
        const active = i === index && status !== "COMPLETED";
        return (
          <View key={step.value} style={styles.trackStep}>
            <View
              style={[
                styles.trackDot,
                done && styles.trackDone,
                active && styles.trackActive,
              ]}
            >
              {done ? (
                <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
              ) : null}
            </View>
            <Text style={[styles.trackLabel, (done || active) && styles.bold]}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// ĐÃ CÓ ĐƠN — hoa hồng đã chốt lúc đặt đơn
function OrderBody({ product }) {
  const order = product.order;
  const rate = order?.lockedCommissionRate ?? currentRate(product);
  // BE giữ tiền tới hết hạn trả hàng của người mua (payoutDueAt), cộng ví xong thì có payoutAt
  const paid = !!order?.payoutAt;
  const holding = !paid && !!order?.payoutDueAt;
  return (
    <>
      <View style={styles.attention}>
        <Text style={styles.boxTitle}>
          {paid
            ? "Đã bán — tiền đã vào ví"
            : holding
              ? "Đã bán — chờ hết hạn trả hàng"
              : "Đã bán — đang chờ giao hàng"}
        </Text>
        <Text style={styles.body}>
          Sản phẩm nằm trong đơn <Text style={styles.bold}>{order?.code}</Text>.
          {paid ? (
            <>
              {" "}
              Tiền đã cộng vào ví lúc{" "}
              <Text style={styles.bold}>
                {dayjs(order.payoutAt).format("DD/MM HH:mm")}
              </Text>
              .
            </>
          ) : holding ? (
            <>
              {" "}
              Tiền vào ví sau{" "}
              <Text style={styles.bold}>
                {dayjs(order.payoutDueAt).format("DD/MM HH:mm")}
              </Text>{" "}
              nếu người mua không trả hàng.
            </>
          ) : (
            " Trong lúc này bạn không giảm giá được."
          )}
        </Text>
        {order?.status ? <OrderTracker status={order.status} /> : null}
      </View>

      <PayoutBreakdown
        title="SỐ TIỀN ĐÃ CHỐT"
        price={product.currentPrice}
        priceLabel="Giá bán"
        rate={rate}
        rateLabel={`Hoa hồng kỳ ${order?.orderedTerm ?? product.currentTerm}`}
        totalLabel={paid ? "Đã cộng vào ví" : "Sẽ cộng vào ví"}
      />
      <NoteBox>
        {/* BE trả orderedAt (thời điểm đặt), không có orderedDay → hiện ngày đặt; thiếu thì chỉ ghi kỳ */}
        {`Hoa hồng ${formatRate(rate)} được chốt lúc người mua đặt hàng` +
          (order?.orderedTerm
            ? ` (kỳ ${order.orderedTerm}${
                order.orderedAt
                  ? `, ngày ${dayjs(order.orderedAt).format("DD/MM/YYYY")}`
                  : ""
              })`
            : "") +
          `. Dù hàng giao tới khi đã sang kỳ sau, bạn vẫn chỉ bị trừ ${formatRate(rate)}.`}
      </NoteBox>
      {paid ? null : (
        <Text style={styles.caption}>
          Tiền được cộng vào ví khi hết hạn trả hàng của người mua (tính từ lúc
          giao). Người mua trả hàng hợp lệ thì đơn không tính tiền.
        </Text>
      )}
    </>
  );
}

// CHỜ XỬ LÝ CUỐI KỲ
function AwaitingBody({ product }) {
  const decision = product.endOfTermDecision;
  const left = daysLeft(decision.deadline);
  const total = productTiming(product).totalDays;
  return (
    <>
      <View style={styles.attention}>
        <Text style={styles.sectionTitle}>CẦN BẠN QUYẾT ĐỊNH</Text>
        <Text style={styles.bigTitle}>
          Còn {left} ngày để chọn cách xử lý món hàng
        </Text>
        <Text style={styles.body}>
          Đã hết {total} ngày trên sàn ({fmtDate(product.endOfTermDeadline)}).
          Hạn phản hồi:{" "}
          <Text style={styles.bold}>{fmtDate(decision.deadline)}</Text>.
        </Text>
        <View style={styles.warning}>
          <Text style={styles.body}>
            Quá hạn mà không phản hồi, món hàng được xem là{" "}
            <Text style={styles.bold}>vô thừa nhận</Text>: bạn mất quyền sở hữu,
            ReHome chuyển cho tổ chức từ thiện đối tác và không bồi hoàn.
          </Text>
        </View>
      </View>

      {product.termHistory?.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>LỊCH SỬ KÝ GỬI</Text>
          {product.termHistory.map((h) => (
            <View key={h.term} style={styles.historyRow}>
              <Text style={styles.body}>
                Kỳ {h.term} · giá {formatVnd(h.price)}
              </Text>
              <Text style={styles.muted}>không bán được</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Chi tiết 2 cách (nhận lại / ký gửi lại) chỉ nằm ở màn Xử lý cuối kỳ — ở đây tóm 1 dòng, khỏi lặp */}
      <Text style={styles.muted}>
        Bạn chọn nhận lại hàng hoặc ký gửi lại với giá mới. Không muốn giữ thì
        có thể quyên góp.
      </Text>
    </>
  );
}

// Đã quyên góp: BE trả donation { campaignTitle, organizationName, status PENDING_PICKUP | ON_HOLD | HANDED_OVER,
// handedOverAt, reassignedFromCampaignTitle }.
// ON_HOLD [CHỜ BE — đặc tả 17/11]: chiến dịch tạm ngừng nhận đồ → ReHome tạm giữ món, Moderator chuyển sang chiến dịch
// khác. Câu chữ TRUNG TÍNH (không nói "bị báo cáo / vi phạm"). Đã chuyển → campaignTitle là chiến dịch MỚI
function DonationBox({ donation: d }) {
  const handedOver = d.status === DONATION_STATUS.HANDED_OVER;
  const onHold = d.status === DONATION_STATUS.ON_HOLD;
  return (
    <View style={[styles.infoBox, onHold && styles.infoBoxHold]}>
      <Text style={styles.boxTitle}>
        {handedOver
          ? "Đã bàn giao cho tổ chức"
          : onHold
            ? "Đang chờ chuyển sang chiến dịch khác"
            : "Đã quyên góp"}
      </Text>
      {onHold ? (
        <Text style={styles.body}>
          Chiến dịch <Text style={styles.bold}>{d.campaignTitle}</Text> tạm
          ngừng nhận đồ. Món của bạn vẫn được ReHome giữ tại địa điểm ký gửi và
          sẽ được chuyển tới một chiến dịch phù hợp khác. Bạn sẽ nhận thông báo
          khi chuyển xong.
        </Text>
      ) : (
        <Text style={styles.body}>
          Quyên góp cho chiến dịch{" "}
          <Text style={styles.bold}>{d.campaignTitle}</Text>
          {d.organizationName ? ` của ${d.organizationName}` : ""}.
        </Text>
      )}
      {!onHold && d.reassignedFromCampaignTitle ? (
        <Text style={styles.caption}>
          ReHome đã chuyển món từ chiến dịch "{d.reassignedFromCampaignTitle}"
          sang chiến dịch này.
        </Text>
      ) : null}
      {onHold ? null : (
        <Text style={styles.body}>
          {handedOver
            ? `ReHome đã bàn giao món cho tổ chức${d.handedOverAt ? ` ngày ${fmtDate(d.handedOverAt)}` : ""}. Cảm ơn bạn!`
            : "Món đang ở địa điểm ký gửi, chờ tổ chức đến nhận. Bạn sẽ nhận thông báo khi đã bàn giao."}
        </Text>
      )}
    </View>
  );
}

// Nút "Quyên góp" (đặc tả 11/11) — chỉ hiện khi món đang ở trường hợp được quyên góp (donateCaseOf)
// Ký gửi lại: khung trạng thái theo bước thương lượng (đặc tả 27/11; tắt cờ thì chỉ 2 bước cũ)
function RepricingBox({ product }) {
  const stage = reconsignStatusOf(product);
  const d = product.endOfTermDecision;
  if (stage === RECONSIGN_STATUS.PROPOSED)
    return (
      <View style={styles.infoBox}>
        <Text style={styles.boxTitle}>ReHome đã đề xuất giá ký gửi lại</Text>
        <Text style={styles.body}>
          Xem giá đề xuất rồi xác nhận biên nhận mới để hàng lên sàn lại
          {FEATURES.reconsignNegotiation
            ? ", đề xuất giá khác hoặc không đồng ý (nhận lại hàng)"
            : ""}
          .
          {FEATURES.reconsignNegotiation && d?.proposalDeadline
            ? ` Hạn phản hồi ${fmtDate(d.proposalDeadline)}.`
            : ""}
        </Text>
      </View>
    );
  if (stage === RECONSIGN_STATUS.COUNTER_OFFERED)
    return (
      <View style={styles.infoBox}>
        <Text style={styles.boxTitle}>
          Đang chờ ReHome phản hồi giá bạn đề xuất
        </Text>
        <Text style={styles.body}>
          Bạn đề xuất {formatVnd(d?.memberCounterPrice)}. ReHome phản hồi trong
          khoảng {RECONSIGN_LIMITS.MODERATOR_RESPONSE_DAYS} ngày.
        </Text>
      </View>
    );
  return (
    <View style={styles.infoBox}>
      <Text style={styles.boxTitle}>Đang chờ ReHome đề xuất giá mới</Text>
      <Text style={styles.body}>
        Bạn đã chọn ký gửi lại. Moderator {product.warehouseName} sẽ xem lại
        tình trạng món hàng và đề xuất giá mới, thường trong 1–2 ngày làm việc.
      </Text>
    </View>
  );
}

// ĐÃ KẾT THÚC: món kết thúc thế nào, lúc nào. Chỉ dùng field BE trả ở /products/mine/{id}:
// endOfTermDecision (TAKE_BACK + takenBackAt), withdrawalRequest (COMPLETED), degradedCase (choice, pickedUpAt)
function endedInfo(p) {
  const wh = p.warehouseName ?? "địa điểm ký gửi";
  const d = p.endOfTermDecision;
  const dc = p.degradedCase;
  switch (p.status) {
    case PRODUCT_STATUS.WITHDRAWN:
      if (dc?.pickedUpAt)
        return {
          icon: "home-outline",
          tone: tones.success,
          title: "Bạn đã nhận lại hàng",
          body: `Bạn nhận lại món bị hỏng ${
            dc.source === DEGRADED_SOURCE.STORAGE
              ? "trong lúc ReHome bảo quản"
              : "khi trả về"
          } (kèm tiền đền một phần) tại ${wh} ngày ${fmtDate(dc.pickedUpAt)}.`,
        };
      if (d?.decision === END_OF_TERM_DECISION.TAKE_BACK)
        return {
          icon: "home-outline",
          tone: tones.success,
          title: "Bạn đã nhận lại hàng",
          body: `Hết thời gian ký gửi, bạn chọn nhận lại hàng${
            d.takenBackAt
              ? ` và đã lấy tại ${wh} ngày ${fmtDate(d.takenBackAt)}`
              : ""
          }.`,
        };
      if (p.withdrawalRequest?.status === WITHDRAWAL_STATUS.COMPLETED)
        return {
          icon: "home-outline",
          tone: tones.success,
          title: "Bạn đã rút hàng về",
          body: `Bạn đã rút món này khỏi sàn và nhận lại tại ${wh}.`,
        };
      return {
        icon: "home-outline",
        tone: tones.success,
        title: "Bạn đã nhận lại hàng",
        body: `Món đã gỡ khỏi sàn và được trả lại cho bạn tại ${wh}.`,
      };
    case PRODUCT_STATUS.UNCLAIMED: {
      // Lý do lấy từ unclaimedReason (BE thêm theo task) hoặc từ ca hỏng còn trả kèm sản phẩm
      const reason =
        p.unclaimedReason ??
        (dc?.choice === DEGRADED_CHOICE.UNCLAIMED
          ? UNCLAIMED_REASON.DEGRADED_NO_DECISION
          : null);
      // Quá hạn chọn cách đền → ReHome đã đền 100% (B51)
      if (reason === UNCLAIMED_REASON.DEGRADED_NO_DECISION)
        return {
          icon: "wallet-outline",
          tone: tones.success,
          title: "ReHome đã đền 100% cho món hỏng",
          body:
            dc?.paidAmount > 0
              ? `Quá hạn chọn cách đền cho món bị hỏng, nên ReHome đã đền 100% (${formatVnd(dc.paidAmount)}) vào ví của bạn. Món hàng thuộc về ReHome.`
              : "Quá hạn chọn cách đền cho món bị hỏng, nên ReHome đã đền 100% vào ví của bạn. Món hàng thuộc về ReHome.",
        };
      // Chọn đền một phần + nhận lại nhưng không đến lấy → tiền đền đã nhận giữ nguyên
      if (reason === UNCLAIMED_REASON.DEGRADED_NOT_PICKED_UP)
        return {
          icon: "alert-circle-outline",
          tone: tones.warning,
          title: "Quá hạn nhận lại món hỏng",
          body: `Bạn chọn nhận lại món kèm tiền đền một phần nhưng chưa đến ${wh} đúng hạn, nên món hàng thuộc về ReHome. Khoản đền${
            dc?.paidAmount > 0 ? ` ${formatVnd(dc.paidAmount)}` : ""
          } bạn đã nhận vẫn được giữ nguyên.`,
        };
      return {
        icon: "alert-circle-outline",
        tone: tones.warning,
        title: "Món hàng thành vô thừa nhận",
        body: "Quá hạn xử lý mà ReHome chưa nhận được phản hồi, nên bạn không còn quyền sở hữu món này. ReHome có thể quyên góp món cho tổ chức từ thiện đối tác.",
      };
    }
    case PRODUCT_STATUS.DESTROYED:
      return {
        icon: "trash-outline",
        tone: tones.danger,
        title: "Món hàng đã bị huỷ",
        body: `ReHome đã huỷ món này tại ${wh}. Muốn biết thêm lý do, bạn nhắn ReHome ở nút bên dưới.`,
      };
    case PRODUCT_STATUS.RETURNED:
      return {
        icon: "return-down-back-outline",
        tone: tones.info,
        title: "Người mua đã trả lại món này",
        body: "Đơn không tính tiền cho bạn. Hàng đang ở địa điểm ký gửi, ReHome sẽ liên hệ bạn về cách xử lý tiếp theo.",
      };
    // Món hỏng, bạn chọn nhận đền 100% → ReHome trả đủ tiền vào ví, món thuộc về ReHome
    case PRODUCT_STATUS.PLATFORM_OWNED:
      return {
        icon: "wallet-outline",
        tone: tones.success,
        title: "Bạn đã nhận đền 100%",
        body:
          dc?.paidAmount > 0
            ? `Món bị hỏng, bạn chọn nhận đền 100% nên ReHome đã chuyển ${formatVnd(dc.paidAmount)} vào ví của bạn. Món hàng thuộc về ReHome.`
            : "Món bị hỏng, bạn chọn nhận đền 100% nên ReHome đã chuyển tiền đền vào ví của bạn. Món hàng thuộc về ReHome.",
      };
    case PRODUCT_STATUS.SOLD:
      return {
        icon: "bag-check-outline",
        tone: tones.success,
        title: "Đã bán",
        body: "Món đã được bán thành công.",
      };
    case PRODUCT_STATUS.DONATED:
      return {
        icon: "heart-outline",
        tone: tones.success,
        title: "Đã quyên góp",
        body: "Cảm ơn bạn đã quyên góp món này.",
      };
    default:
      return {
        icon: "cube-outline",
        tone: tones.neutral,
        title: PRODUCT_ENDED_LABEL[p.status] ?? "Đã kết thúc ký gửi",
        body: `Món đang ở ${wh}, ReHome đang xử lý. Có thắc mắc, bạn nhắn ReHome ở nút bên dưới.`,
      };
  }
}

function EndedCard({ product }) {
  const info = endedInfo(product);
  const { open, isOpening } = useOpenConversation();
  // Đã nhận lại: không có bước Member xác nhận trên app → cho báo sai sót ngay (nhận nhầm món, không phải mình nhận)
  const canReport =
    product.status === PRODUCT_STATUS.WITHDRAWN && !!product.warehouseId;
  const report = () =>
    open({
      type: CONVERSATION_TYPE.MEMBER_WAREHOUSE,
      counterpartId: product.warehouseId,
      draft: `Mình cần báo sai sót khi nhận lại món ${product.name} (SKU ${product.id}): `,
      from: `/my-products/${product.id}`,
    });
  return (
    <View style={styles.endedCard}>
      <View style={[styles.endedIcon, { backgroundColor: info.tone.bg }]}>
        <Ionicons name={info.icon} size={22} color={info.tone.fg} />
      </View>
      <View style={[styles.flex, styles.endedBody]}>
        <Text style={styles.boxTitle}>{info.title}</Text>
        <Text style={styles.muted}>{info.body}</Text>
        {canReport ? (
          <Text style={styles.caption}>
            Nhận sai món hoặc không phải bạn nhận?{" "}
            <Text
              style={styles.reportLink}
              onPress={isOpening ? undefined : report}
              accessibilityRole="link"
            >
              {isOpening ? "Đang mở…" : "Báo ReHome"}
            </Text>
          </Text>
        ) : null}
      </View>
    </View>
  );
}

// Tóm tắt quá trình ký gửi (nhãn trái · giá trị phải) — chỉ dòng có dữ liệu
function ConsignSummary({ product: p }) {
  const totalTerms = p.maxRenewals != null ? p.maxRenewals + 1 : null;
  const rows = [
    ["Địa điểm ký gửi", p.warehouseName],
    [
      "Giá chốt khi nhận hàng",
      p.agreedPrice != null ? formatVnd(p.agreedPrice) : null,
    ],
    [
      "Giá bán gần nhất",
      p.currentPrice != null && p.currentPrice !== p.agreedPrice
        ? formatVnd(p.currentPrice)
        : null,
    ],
    [
      "Số kỳ đã ký gửi",
      p.currentTerm
        ? `${p.currentTerm}${totalTerms ? ` / ${totalTerms}` : ""} kỳ`
        : null,
    ],
    [
      `Bắt đầu kỳ ${p.currentTerm ?? ""}`.trim(),
      p.termStartedAt ? fmtDate(p.termStartedAt) : null,
    ],
  ].filter(([, v]) => v);
  if (!rows.length) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>THÔNG TIN KÝ GỬI</Text>
      <View style={styles.card}>
        {rows.map(([label, value], i) => (
          <View
            key={label}
            style={[styles.infoRow, i > 0 && styles.infoRowBorder]}
          >
            <Text style={styles.muted}>{label}</Text>
            <Text style={[styles.body, styles.bold, styles.infoValue]}>
              {value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// Lịch sử giá (API 22 priceChanges: changedAt, oldPrice, newPrice) — mới nhất trên cùng
function PriceHistory({ changes }) {
  if (!changes?.length) return null;
  const list = [...changes].sort((a, b) =>
    dayjs(b.changedAt).diff(dayjs(a.changedAt)),
  );
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>LỊCH SỬ GIÁ</Text>
      <View style={styles.card}>
        {list.map((c, i) => (
          <View
            key={`${c.changedAt}-${i}`}
            style={[styles.infoRow, i > 0 && styles.infoRowBorder]}
          >
            <Text style={styles.muted}>{fmtDate(c.changedAt)}</Text>
            <Text style={styles.body}>
              <Text style={styles.strike}>{formatVnd(c.oldPrice)}</Text>
              {"  →  "}
              <Text style={styles.bold}>{formatVnd(c.newPrice)}</Text>
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function DonateLink({ product, label }) {
  if (!DONATE_ENABLED || !donateCaseOf(product)) return null;
  return (
    <Button
      title={label}
      variant="text"
      onPress={() => router.push(`/my-products/${product.id}/donate`)}
    />
  );
}

// Nút ở đáy theo trạng thái
function Footer({ product, view }) {
  const base = `/my-products/${product.id}`;
  if (view === PRODUCT_VIEW.SELLING) {
    return (
      <View style={styles.footerCol}>
        <View style={styles.footerRow}>
          <Button
            title="Rút hàng về"
            variant="secondary"
            style={styles.flex}
            onPress={() =>
              router.push({
                pathname: "/withdrawals/new",
                params: { productId: product.id },
              })
            }
          />
          <Button
            title="Giảm giá bán"
            style={styles.flex}
            onPress={() => router.push(`${base}/reduce-price`)}
          />
        </View>
        <DonateLink product={product} label="Quyên góp món này" />
      </View>
    );
  }
  if (view === PRODUCT_VIEW.WITHDRAWING) {
    return (
      <View style={styles.footerCol}>
        <Button
          title="Xem yêu cầu rút hàng"
          onPress={() =>
            router.push(`/withdrawals/${product.activeWithdrawalId}`)
          }
        />
        <DonateLink product={product} label="Không đến lấy được? Quyên góp" />
      </View>
    );
  }
  if (view === PRODUCT_VIEW.PICKUP) {
    return (
      <DonateLink product={product} label="Không đến lấy được? Quyên góp" />
    );
  }
  if (view === PRODUCT_VIEW.DEGRADED_DECISION) {
    return (
      <Button
        title="Chọn cách đền"
        onPress={() =>
          router.push(`/degraded-cases/${product.degradedCase.id}`)
        }
      />
    );
  }

  if (view === PRODUCT_VIEW.AWAITING_DECISION) {
    return (
      <View style={styles.footerCol}>
        {/* Một nút → màn Xử lý cuối kỳ (chọn 1 trong 2 ở đó). Trước đây 2 nút ở đây rồi màn sau hỏi lại y hệt */}
        <Button
          title="Chọn cách xử lý cuối kỳ"
          onPress={() => router.push(`${base}/end-of-term`)}
        />
        <DonateLink product={product} label="Hoặc quyên góp món này" />
      </View>
    );
  }
  if (view === PRODUCT_VIEW.REPRICING) {
    // Đã có đề xuất giá → việc chính của người ký gửi là xem & phản hồi
    const proposed = reconsignStatusOf(product) === RECONSIGN_STATUS.PROPOSED;
    return (
      <Button
        title={
          proposed ? "Xem giá đề xuất & phản hồi" : "Xem tiến trình ký gửi lại"
        }
        onPress={() => router.push(`${base}/reconsign`)}
      />
    );
  }
  return null; // Đã có đơn / Kết thúc: không có thao tác
}

// Hàng hỏng chờ chọn: tải ca hỏng để có số tiền đền (sản phẩm chỉ có tóm tắt ca, không có tiền)
function DegradedMoney({ caseId }) {
  const q = useDegradedCase(caseId);
  if (!caseId) return null;
  if (q.isLoading) return <ActivityIndicator color={colors.primary} />;
  return q.data ? <CompensationSummary c={q.data} /> : null;
}

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams();
  const status = useAuthStore((s) => s.status);
  const query = useQuery({
    queryKey: consignKeys.product(id),
    queryFn: () => consignmentApi.getProduct(id),
    enabled: status === "authenticated",
    // Đang chờ đến lấy hàng: Moderator bàn giao xong là BE đổi trạng thái ngay (không gửi thông báo)
    // → tự tải lại để Member đứng ở quầy thấy món chuyển sang "Đã nhận lại"
    refetchInterval: (q) =>
      q.state.data && isAwaitingPickup(q.state.data) ? PICKUP_POLL_MS : false,
  });
  // Từ "chờ lấy" sang "đã kết thúc" trong lúc đang mở màn = vừa bàn giao xong → báo ngay
  const wasPickup = useRef(false);
  const data = query.data;
  useEffect(() => {
    if (!data) return;
    const pickup = isAwaitingPickup(data);
    if (
      wasPickup.current &&
      !pickup &&
      getProductView(data) === PRODUCT_VIEW.ENDED
    )
      showToast("ReHome đã ghi nhận bạn nhận lại hàng");
    wasPickup.current = pickup;
  }, [data]);

  if (status !== "authenticated") return <Redirect href="/login" />;

  const header = <AppHeader title="Sản phẩm ký gửi" onBack={goBack} />;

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
            title="Không tìm thấy sản phẩm"
            description="Sản phẩm không tồn tại hoặc bạn không có quyền xem."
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

  const product = query.data;
  const view = getProductView(product);
  const t = view === PRODUCT_VIEW.SELLING ? productTiming(product) : null;
  const footer = <Footer product={product} view={view} />;

  return (
    <Screen
      header={header}
      padded={false}
      footer={
        view === PRODUCT_VIEW.HAS_ORDER ||
        view === PRODUCT_VIEW.ENDED ||
        view === PRODUCT_VIEW.PICKUP
          ? null
          : footer
      }
    >
      {t?.isLastTerm ? (
        <View style={styles.banner}>
          <Ionicons name="alert-circle-outline" size={20} color={colors.text} />
          <Text style={[styles.body, styles.flex]}>
            <Text style={styles.bold}>
              Còn {t.termDaysLeft} ngày là hết kỳ cuối.
            </Text>{" "}
            Sau {fmtShort(product.endOfTermDeadline)}, sản phẩm được gỡ khỏi sàn
            và bạn chọn cách xử lý trước hạn ReHome thông báo.
          </Text>
        </View>
      ) : null}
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
        <ProductHead product={product} />
        {view === PRODUCT_VIEW.SELLING ? (
          <SellingBody product={product} />
        ) : null}
        {view === PRODUCT_VIEW.HAS_ORDER ? (
          <OrderBody product={product} />
        ) : null}
        {view === PRODUCT_VIEW.AWAITING_DECISION ? (
          <AwaitingBody product={product} />
        ) : null}
        {view === PRODUCT_VIEW.PICKUP ? (
          <>
            <PickupInfo product={product} hideCodeButton />
            <CounterCheck sku={product.id} />
          </>
        ) : null}
        {view === PRODUCT_VIEW.DEGRADED_DECISION ? (
          <View style={styles.attention}>
            {/* BE eae05e4: source STORAGE = hỏng khi bảo quản, còn lại (RETURN_SHIPPING / dữ liệu cũ) = hỏng khi trả về */}
            <Text style={styles.boxTitle}>
              {product.degradedCase?.source === DEGRADED_SOURCE.STORAGE
                ? "Hàng bị hỏng trong lúc ReHome bảo quản"
                : "Hàng bị hỏng khi trả về địa điểm ký gửi"}
            </Text>
            <Text style={styles.body}>
              {product.degradedCase?.source === DEGRADED_SOURCE.STORAGE
                ? "ReHome phát hiện món bị xuống cấp khi kiểm tra hàng tại địa điểm ký gửi. "
                : "Người mua đã trả món này và hàng bị hỏng trên đường về địa điểm ký gửi. "}
              <Text style={styles.bold}>Không phải lỗi của bạn</Text> — ReHome
              đền bù. Bạn chọn nhận tiền đền hoặc nhận lại hàng kèm đền một phần
              {product.degradedCase?.decisionDeadline
                ? ` trước ${fmtDate(product.degradedCase.decisionDeadline)}`
                : ""}
              .
            </Text>
            {/* Số tiền từng cách đền ngay tại đây → biết trước khi bấm "Chọn cách đền" */}
            <DegradedMoney caseId={product.degradedCase?.id} />
          </View>
        ) : null}

        {view === PRODUCT_VIEW.WITHDRAWING &&
        product.withdrawalStatus === WITHDRAWAL_STATUS.PENDING_APPROVAL ? (
          <View style={styles.attention}>
            <Text style={styles.boxTitle}>Chờ địa điểm ký gửi duyệt</Text>
            <Text style={styles.body}>
              Sản phẩm đã gỡ khỏi sàn. {product.warehouseName} sẽ xem yêu cầu
              rút hàng của bạn; được duyệt thì bạn mới cần đến lấy (và trả phí
              nếu có). Bị từ chối thì sản phẩm được đăng bán lại.
            </Text>
          </View>
        ) : view === PRODUCT_VIEW.WITHDRAWING ? (
          <>
            <View style={styles.attention}>
              <Text style={styles.boxTitle}>Chờ bạn đến địa điểm lấy hàng</Text>
              <Text style={styles.body}>
                Sản phẩm đã gỡ khỏi sàn. Đến {product.warehouseName}
                {product.withdrawalPickupDeadline
                  ? ` trước ${fmtDate(product.withdrawalPickupDeadline)}`
                  : ""}{" "}
                và làm theo các bước ở quầy bên dưới để nhận lại hàng.
              </Text>
            </View>
            <CounterCheck sku={product.id} />
          </>
        ) : null}

        {view === PRODUCT_VIEW.REPRICING ? (
          <RepricingBox product={product} />
        ) : null}
        {/* Đã bán: BE trả kèm order (payoutDueAt / payoutAt) → hiện mốc tiền vào ví */}
        {view === PRODUCT_VIEW.ENDED && product.order ? (
          <OrderBody product={product} />
        ) : product.status === PRODUCT_STATUS.DONATED && product.donation ? (
          <DonationBox donation={product.donation} />
        ) : view === PRODUCT_VIEW.ENDED ||
          product.status === PRODUCT_STATUS.RETURNED ? (
          <EndedCard product={product} />
        ) : null}
        {/* Đã kết thúc (không có đơn): tóm tắt quá trình ký gửi + lịch sử giá để Member xem lại */}
        {view === PRODUCT_VIEW.ENDED && !product.order ? (
          <>
            <ConsignSummary product={product} />
            <PriceHistory changes={product.priceChanges} />
          </>
        ) : null}
        {/* Biên nhận đang áp dụng (hợp đồng, receiptId của /products/mine): xem lại, tải PDF bất cứ lúc nào */}
        {product.receiptId ? (
          <Button
            title="Xem biên nhận ký gửi"
            variant="secondary"
            onPress={() => router.push(`/receipts/${product.receiptId}`)}
          />
        ) : null}
        <MessageWarehouseButton
          warehouseId={product.warehouseId}
          warehouseName={product.warehouseName}
          draft={`Cho mình hỏi về món ký gửi ${product.name} (SKU ${product.id}): `}
          from={`/my-products/${product.id}`}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  featured: {
    flexDirection: "row",
    alignSelf: "flex-start",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: tones.warning.bg,
  },
  featuredText: {
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: tones.warning.fg,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, gap: spacing.lg },
  flex: { flex: 1 },
  banner: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.neutral,
  },
  head: { flexDirection: "row", gap: spacing.md },
  thumb: {
    width: 80,
    height: 80,
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  thumbEmpty: { alignItems: "center", justifyContent: "center" },
  endedBody: { gap: spacing.xs },
  reportLink: {
    fontFamily: fonts.semibold,
    color: colors.accent,
    textDecorationLine: "underline",
  },
  endedCard: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  endedIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  infoRowBorder: { borderTopWidth: 1, borderTopColor: colors.neutral },
  infoValue: { flexShrink: 1, textAlign: "right" },
  strike: {
    color: colors.textSecondary,
    textDecorationLine: "line-through",
  },
  headInfo: { flex: 1, gap: 2 },
  headTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  name: { flex: 1, ...textStyles.heading, color: colors.text },
  muted: { ...textStyles.body, color: colors.textSecondary },
  caption: { ...textStyles.caption, color: colors.textSecondary },
  body: { ...textStyles.body, color: colors.text },
  bold: { fontFamily: fonts.semibold, color: colors.text },
  section: { gap: spacing.sm },
  sectionTitle: {
    ...textStyles.label,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  bigTitle: { ...textStyles.title, color: colors.text },
  boxTitle: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  infoBox: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.neutral,
  },
  infoBoxHold: { backgroundColor: tones.warning.bg },
  attention: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  warning: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
  },
  historyRow: { flexDirection: "row", justifyContent: "space-between" },
  tracker: { flexDirection: "row", marginTop: spacing.sm },
  trackStep: { flex: 1, alignItems: "center", gap: spacing.xs },
  trackDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.neutral,
    backgroundColor: colors.surface,
  },
  trackDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  trackActive: { borderColor: colors.primary, borderWidth: 6 },
  trackLabel: {
    ...textStyles.caption,
    color: colors.textSecondary,
    textAlign: "center",
  },
  footerRow: { flexDirection: "row", gap: spacing.md },
  footerCol: { gap: spacing.xs },
});
