import { Pressable, StyleSheet, Text, View } from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { formatVnd } from "@/utils/money";
import { conditionLabel } from "@/constants/consignItem";
import { orderedPhotos } from "@/features/consignment/utils/consignItem";
import { Checkbox } from "@/components/ui/Checkbox";

// Nút chữ + biểu tượng ở chân thẻ, vùng bấm cao 44 (icon nhỏ ở góc khó bấm trúng)
function Action({ icon, title, danger, onPress }) {
  const color = danger ? colors.error : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title} món`}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[styles.actionText, { color }]}>{title}</Text>
    </Pressable>
  );
}

// Một món trong "lần gửi": ảnh đại diện, tên, danh mục · thương hiệu, size · tình trạng, giá.
// onEdit / onRemove không truyền → ẩn nút (bước Xem lại). result = { ok, message } sau khi gửi lỗi.
// onToggle có → ô tích bên trái (bước Xem lại: chọn món nào gửi lần này), bấm cả thẻ cũng đổi tích
export function BatchItemCard({
  item,
  onEdit,
  onRemove,
  result,
  selected,
  onToggle,
}) {
  const thumb = orderedPhotos(item)[0];
  const meta = [
    item.size && item.size !== "Khác" ? `Size ${item.size}` : null,
    conditionLabel(item.condition),
  ]
    .filter(Boolean)
    .join(" · ");
  const failed = result && !result.ok;

  return (
    <Pressable
      onPress={onToggle ?? onEdit}
      disabled={!onToggle && !onEdit}
      accessibilityRole={onToggle ? "checkbox" : onEdit ? "button" : undefined}
      accessibilityState={onToggle ? { checked: !!selected } : undefined}
      style={[
        styles.card,
        failed && styles.cardFailed,
        onToggle && !selected && styles.cardOff,
      ]}
    >
      <View style={styles.row}>
        {onToggle ? (
          <View style={styles.check}>
            <Checkbox
              checked={!!selected}
              onChange={onToggle}
              accessibilityLabel={`Gửi món ${item.productName}`}
            />
          </View>
        ) : null}
        {/* Không có ảnh / ảnh lỗi → biểu tượng áo */}
        <RemoteImage source={{ uri: thumb }} style={styles.thumb} />
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={2}>
            {item.productName}
          </Text>
          {item.draftId && !result ? (
            <View style={styles.draftTag}>
              <Ionicons
                name="cloud-done-outline"
                size={14}
                color={colors.primary}
              />
              <Text style={styles.draftText}>Đã lưu nháp</Text>
            </View>
          ) : null}
          <Text style={styles.meta} numberOfLines={1}>
            {item.categoryName} · {item.brandName}
          </Text>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
          <Text style={styles.price}>{formatVnd(item.desiredPrice)}</Text>
        </View>
      </View>
      {onEdit || onRemove ? (
        <View style={styles.actions}>
          {onEdit ? (
            <Action icon="create-outline" title="Sửa" onPress={onEdit} />
          ) : null}
          {onEdit && onRemove ? <View style={styles.sep} /> : null}
          {onRemove ? (
            <Action icon="trash-outline" title="Xoá" danger onPress={onRemove} />
          ) : null}
        </View>
      ) : null}
      {failed ? (
        <Text style={styles.error}>Chưa gửi được: {result.message}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  draftTag: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  draftText: {
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  cardFailed: { borderColor: colors.error },
  cardOff: { opacity: 0.55 }, // bỏ tích → mờ: món này giữ nháp, không gửi lần này
  check: { justifyContent: "center" },
  row: { flexDirection: "row", gap: spacing.md },
  thumb: { width: 72, height: 72, borderRadius: radius.input },
  body: { flex: 1, gap: 2 },
  name: { ...textStyles.body, fontFamily: fonts.semibold, color: colors.text },
  meta: { ...textStyles.caption, color: colors.textSecondary },
  price: { ...textStyles.body, fontFamily: fonts.bold, color: colors.primary },
  actions: {
    flexDirection: "row",
    marginBottom: -spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral,
  },
  action: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  actionText: { ...textStyles.body, fontFamily: fonts.semibold },
  sep: { width: 1, marginVertical: spacing.sm, backgroundColor: colors.neutral },
  pressed: { opacity: 0.6 },
  error: {
    ...textStyles.caption,
    fontFamily: fonts.medium,
    color: colors.error,
  },
});
