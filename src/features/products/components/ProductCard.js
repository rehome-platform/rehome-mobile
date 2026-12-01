import { Pressable, StyleSheet, Text, View } from "react-native";
import { RemoteImage } from "@/components/ui/RemoteImage";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, shadow, spacing, textStyles } from "@/theme";
import { discountPercent } from "@/utils/money";
import { PriceTag } from "./PriceTag";
import { FeaturedBadge } from "@/features/membership/components/FeaturedBadge";

// "Uniqlo · M · Như mới" — bỏ phần BE không trả
export const metaLine = (...parts) => parts.filter(Boolean).join(" · ");

// "Như mới, còn nguyên form" → "Như mới" (đủ câu ở màn chi tiết)
const shortCondition = (text) => text.split(",")[0].trim();

// Thẻ sản phẩm trên sàn (BR-01, BR-02) kiểu Shopee: thẻ trắng bo góc, ảnh 3:4 (quần áo chụp dọc),
// nhãn "-x%" góc trên phải khi đã giảm giá, "Nổi bật" góc dưới trái (mọi món đều đã kiểm định → ghi ở TrustStrip),
// nhãn "Bạn đang bán" góc trên trái khi món do chính người đang xem ký gửi (BE trả isMine trong danh sách)
// → nhận ra hàng của mình ngay trên sàn, không phải mở chi tiết. showMine={false}: nơi chỉ toàn hàng của mình
export function ProductCard({ product, onPress, style, showMine = true }) {
  const mine = showMine && product.isMine === true;
  const off = discountPercent(product.currentPrice, product.originalPrice);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={product.name}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}
    >
      <View style={styles.photo}>
        {product.thumbnailUrl ? (
          <RemoteImage
            source={{ uri: product.thumbnailUrl }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            iconSize={40}
          />
        ) : (
          <Ionicons
            name="shirt-outline"
            size={32}
            color={colors.textSecondary}
          />
        )}
        {off > 0 ? <Text style={styles.off}>-{off}%</Text> : null}
        {/* Gói thành viên: người ký gửi có quyền ưu tiên hiển thị (BE xếp lên trên + featured = true) */}
        {product.featured ? <FeaturedBadge small style={styles.featured} /> : null}
        {mine ? (
          <View style={styles.mine} accessibilityLabel="Món bạn ký gửi">
            <Text style={styles.mineText}>Bạn đang bán</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>
        <PriceTag
          currentPrice={product.currentPrice}
          originalPrice={product.originalPrice}
        />
        <Text style={styles.meta} numberOfLines={1}>
          {metaLine(product.brandName, product.size)}
        </Text>
        {product.condition ? (
          <Text style={styles.meta} numberOfLines={1}>
            {shortCondition(product.condition)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    ...shadow.card,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.85 },
  photo: {
    aspectRatio: 3 / 4,
    overflow: "hidden", // bo góc trên của ảnh (thẻ không cắt để còn bóng)
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
  },
  off: {
    position: "absolute",
    top: 0,
    right: 0,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderBottomLeftRadius: radius.input,
    overflow: "hidden",
    backgroundColor: colors.secondary,
    color: colors.text,
    ...textStyles.label,
    fontFamily: fonts.bold,
  },
  featured: { position: "absolute", left: spacing.xs, bottom: spacing.xs },
  mine: {
    position: "absolute",
    top: spacing.xs,
    left: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  mineText: {
    ...textStyles.label,
    fontSize: 10,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  body: { gap: 2, padding: spacing.sm },
  name: { ...textStyles.body, color: colors.text },
  meta: { ...textStyles.caption, color: colors.textSecondary },
});
