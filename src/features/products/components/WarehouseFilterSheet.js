import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, textStyles } from "@/theme";
import { useAuthStore } from "@/stores/authStore";
import { WarehouseOption } from "@/features/warehouses/components/WarehouseOption";
import { WarehousePicker } from "@/features/warehouses/components/WarehousePicker";

const ALL_OPTION = {
  id: "ALL",
  name: "Tất cả điểm ký gửi",
  address: "Xem món đang bán ở mọi điểm ký gửi ReHome",
};

// Chọn điểm ký gửi để lọc món ở tab Mua sắm. Bấm một dòng là áp dụng luôn (giống chọn địa chỉ ở Grab, Shopee).
// Member: xin vị trí để xếp điểm gần nhất lên đầu (GET /warehouses/nearest chỉ cho MEMBER).
// Khách: danh sách thường. Chỉ render khi mở → mới xin quyền vị trí lúc người dùng chủ động mở.
// value = id điểm đang lọc (null = tất cả) · onSelect(warehouse | null)
export function WarehouseFilterSheet({ value, onSelect, onClose }) {
  const insets = useSafeAreaInsets();
  const isMember = useAuthStore((s) => s.status === "authenticated");

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Đóng"
      />
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}
      >
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.title}>Mua tại điểm ký gửi</Text>
            <Text style={styles.subtitle}>
              Điểm gần bạn thường giao nhanh hơn, phí giao hàng thấp hơn.
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Đóng"
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <WarehouseOption
            warehouse={ALL_OPTION}
            selected={!value}
            onPress={() => onSelect(null)}
          />
          <WarehousePicker
            value={value}
            nearest={isMember}
            onChange={(_, warehouse) => onSelect(warehouse)}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    maxHeight: "85%",
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  title: { ...textStyles.heading, color: colors.text },
  subtitle: {
    ...textStyles.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  body: { padding: spacing.lg, gap: spacing.md },
});
