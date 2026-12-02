import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Button } from "@/components/ui/Button";
import { ClothingIcon } from "@/components/ui/ClothingIcon";
import { CATEGORY_GROUPS, groupOfCategory } from "@/constants/consignItem";
import { useCategoryOptions } from "@/features/catalog/hooks/useCatalogOptions";

// Bước "Danh mục": chọn NHÓM (ô to có biểu tượng) → chọn loại cụ thể (chip).
// value = categoryId; onChange({ categoryId, categoryName, group })
export function CategoryPicker({ value, onChange }) {
  const categories = useCategoryOptions();
  const list = categories.data ?? [];
  const current = list.find((c) => c.value === value);
  const [group, setGroup] = useState(
    current ? groupOfCategory(current.label, current.tryonSlot) : null,
  );

  // Gom theo nhóm; bỏ tên trùng (dữ liệu BE đang seed trùng) để không hiện 2 chip giống nhau
  const byGroup = useMemo(() => {
    const map = {};
    const seen = new Set();
    for (const c of list) {
      const name = c.label.trim().toLowerCase();
      if (seen.has(name)) continue;
      seen.add(name);
      const g = groupOfCategory(c.label, c.tryonSlot); // theo slot thử đồ của BE
      (map[g] ??= []).push(c);
    }
    return map;
  }, [list]);

  if (categories.isPending) {
    return <ActivityIndicator color={colors.primary} style={styles.loading} />;
  }
  if (categories.isError) {
    return (
      <ErrorBox message={categories.error.message}>
        <Button
          title="Thử lại"
          variant="secondary"
          onPress={() => categories.refetch()}
        />
      </ErrorBox>
    );
  }

  const groups = CATEGORY_GROUPS.filter((g) => byGroup[g.key]?.length);
  const pick = (id) => {
    const c = list.find((x) => x.value === id);
    onChange({ categoryId: id, categoryName: c?.label ?? "", group });
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Món của bạn thuộc loại nào?</Text>
      <View style={styles.grid}>
        {groups.map((g) => {
          const selected = g.key === group;
          return (
            <Pressable
              key={g.key}
              onPress={() => setGroup(g.key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={({ pressed }) => [
                styles.tile,
                selected && styles.tileSelected,
                pressed && styles.pressed,
              ]}
            >
              {g.svg ? (
                <ClothingIcon
                  name={g.svg}
                  size={28}
                  color={selected ? colors.primary : colors.textSecondary}
                />
              ) : (
                <Ionicons
                  name={g.icon}
                  size={28}
                  color={selected ? colors.primary : colors.textSecondary}
                />
              )}
              <Text
                style={[styles.tileText, selected && styles.tileTextSelected]}
                numberOfLines={2}
              >
                {g.label}
              </Text>
              <Text style={styles.tileCount}>
                {byGroup[g.key]?.length ?? 0} loại
              </Text>
            </Pressable>
          );
        })}
      </View>

      {group ? (
        <View style={styles.section}>
          <Text style={styles.sub}>Chọn loại cụ thể</Text>
          {/* Lưới 2 cột ô bằng nhau (thay chip dài ngắn lộn xộn); đang chọn → nền xanh nhạt + dấu tick */}
          <View style={styles.options}>
            {(byGroup[group] ?? []).map((c) => {
              const on = c.value === value;
              return (
                <Pressable
                  key={c.value}
                  onPress={() => pick(c.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [
                    styles.option,
                    on && styles.optionOn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[styles.optionText, on && styles.optionTextOn]}
                    numberOfLines={1}
                  >
                    {c.label}
                  </Text>
                  {on ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={colors.primary}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <View style={styles.hintBox}>
            <Ionicons
              name="bulb-outline"
              size={16}
              color={colors.textSecondary}
            />
            <Text style={styles.hint}>
              Không thấy loại của bạn? Chọn loại gần nhất và ghi rõ trong tên
              món, vd "Áo croptop" → chọn Áo kiểu.
            </Text>
          </View>
        </View>
      ) : (
        <Text style={styles.hint}>Chọn nhóm để xem các loại cụ thể.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  wrap: { gap: spacing.lg },
  title: { ...textStyles.heading, color: colors.text },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: "30%", // 3 ô một hàng, dàn đều hết bề ngang
    height: 108, // không dùng aspectRatio: Android canh giữa sai trong ô theo %
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: spacing.xs,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  tileSelected: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.highlight,
  },
  pressed: { opacity: 0.8 },
  // Nhãn nhóm dài ("Quần & Chân váy") → chữ nhỏ hơn, tối đa 2 dòng, canh giữa
  tileText: {
    ...textStyles.label,
    fontSize: 14,
    lineHeight: 18,
    textAlign: "center",
    color: colors.text,
  },
  tileTextSelected: { fontFamily: fonts.semibold, color: colors.primary },
  tileCount: { ...textStyles.caption, fontSize: 11, color: colors.textSecondary },
  section: { gap: spacing.sm },
  sub: { ...textStyles.label, color: colors.textSecondary },
  options: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  option: {
    flexBasis: "48%",
    flexGrow: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  optionOn: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.highlight,
  },
  optionText: { flex: 1, ...textStyles.body, color: colors.text },
  optionTextOn: { fontFamily: fonts.semibold, color: colors.primary },
  hintBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.xs,
    marginTop: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.background,
  },
  hint: { flex: 1, ...textStyles.caption, color: colors.textSecondary },
});
