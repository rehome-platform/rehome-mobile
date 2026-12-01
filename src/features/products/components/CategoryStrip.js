import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, spacing, textStyles } from "@/theme";
import { ClothingIcon } from "@/components/ui/ClothingIcon";

// Hình theo tên danh mục (BE không có ảnh danh mục). Luật cụ thể đứng trước luật chung
const ICONS = [
  [/^áo (khoác|blazer)/i, "jacket"],
  [/^áo dài/i, "dress"],
  [/^áo/i, "shirt"],
  [/^chân váy/i, "skirt"],
  [/^quần short/i, "shorts"],
  [/^quần/i, "pants"],
  [/^(đầm|váy|jumpsuit)/i, "dress"],
];
const iconOf = (label) => ICONS.find(([re]) => re.test(label.trim()))?.[1];

// Danh mục dạng biểu tượng tròn + tên, cuộn ngang. allValue = mục "Tất cả"
export function CategoryStrip({ options, value, allValue, onChange }) {
  return (
    <FlatList
      horizontal
      data={options}
      keyExtractor={(o) => o.value}
      extraData={value}
      showsHorizontalScrollIndicator={false}
      style={styles.wrap}
      contentContainerStyle={styles.content}
      renderItem={({ item }) => {
        const active = item.value === value;
        const color = active ? colors.onPrimary : colors.primary;
        const svg = iconOf(item.label);
        return (
          <Pressable
            onPress={() => onChange(item.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View style={[styles.circle, active && styles.circleActive]}>
              {svg ? (
                <ClothingIcon name={svg} size={24} color={color} />
              ) : (
                <Ionicons
                  name={
                    item.value === allValue
                      ? "grid-outline"
                      : "pricetags-outline"
                  }
                  size={22}
                  color={color}
                />
              )}
            </View>
            <Text
              style={[styles.label, active && styles.labelActive]}
              numberOfLines={2}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexGrow: 0,
    flexShrink: 0, // mặc định là 1 → bị danh sách bên dưới ép thấp, cắt mất phần dưới
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  content: { paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  item: { width: 72, alignItems: "center", gap: spacing.xs },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
  },
  circleActive: { backgroundColor: colors.primary },
  pressed: { opacity: 0.7 },
  label: {
    ...textStyles.caption,
    minHeight: 32, // luôn chừa 2 dòng cho tên dài
    paddingHorizontal: 2,
    textAlign: "center",
    color: colors.textSecondary,
  },
  labelActive: { fontFamily: fonts.semibold, color: colors.primary },
});
