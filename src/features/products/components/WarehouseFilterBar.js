import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, spacing, textStyles } from "@/theme";
import { useShopLocationStore } from "@/stores/shopLocationStore";
import { WarehouseFilterSheet } from "./WarehouseFilterSheet";

// Dải "📍 Mua tại: Tất cả điểm ký gửi ▾" dưới header trang chủ Mua sắm. Bấm → chọn điểm ký gửi.
// Đang lọc một điểm → chữ xanh đậm + nút ✕ để bỏ lọc nhanh
export function WarehouseFilterBar({ onChange }) {
  const warehouse = useShopLocationStore((s) => s.warehouse);
  const setWarehouse = useShopLocationStore((s) => s.setWarehouse);
  const [open, setOpen] = useState(false);

  const select = (w) => {
    setWarehouse(w);
    setOpen(false);
    onChange?.();
  };

  return (
    <View style={styles.bar}>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Mua tại ${warehouse?.name ?? "tất cả điểm ký gửi"}, bấm để đổi`}
        style={({ pressed }) => [styles.picker, pressed && styles.pressed]}
      >
        <Ionicons
          name={warehouse ? "location" : "location-outline"}
          size={16}
          color={colors.primary}
        />
        <Text style={styles.label}>Mua tại</Text>
        <Text
          style={[styles.value, warehouse && styles.valueActive]}
          numberOfLines={1}
        >
          {warehouse?.name ?? "Tất cả điểm ký gửi"}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
      </Pressable>
      {warehouse ? (
        <Pressable
          onPress={() => select(null)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Bỏ lọc điểm ký gửi"
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Ionicons
            name="close-circle"
            size={18}
            color={colors.textSecondary}
          />
        </Pressable>
      ) : null}

      {open ? (
        <WarehouseFilterSheet
          value={warehouse?.id ?? null}
          onSelect={select}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  picker: {
    flex: 1,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  pressed: { opacity: 0.7 },
  label: { ...textStyles.caption, color: colors.textSecondary },
  value: {
    flexShrink: 1,
    ...textStyles.body,
    fontFamily: fonts.medium,
    color: colors.text,
  },
  valueActive: { fontFamily: fonts.semibold, color: colors.primary },
});
