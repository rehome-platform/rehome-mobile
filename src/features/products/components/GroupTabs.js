import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { colors, fonts, spacing, textStyles } from "@/theme";

// Tab nhóm lớn đầu trang Mua sắm (gạch chân tab đang chọn). Máy hẹp / chữ to → cuộn ngang
export function GroupTabs({ options, value, onChange }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.wrap}
      contentContainerStyle={styles.content}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.tab,
              active && styles.tabActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.text, active && styles.textActive]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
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
  content: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
  },
  tab: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: colors.primary },
  pressed: { opacity: 0.7 },
  text: { ...textStyles.body, color: colors.textSecondary },
  textActive: { fontFamily: fonts.semibold, color: colors.primary },
});
