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
import { colors, fonts, radius, spacing, textStyles } from "@/theme";

// Bảng chọn trượt từ đáy (cùng kiểu khung chọn của SelectField) — thay Alert.alert khi cần chọn 1 trong nhiều mục:
// Alert trên Android là hộp xám tối, chữ IN HOA, tối đa 3 nút → xấu và lệch tông app.
// options = [{ key, label, description?, icon?, onPress }]. Chọn xong tự đóng rồi mới gọi onPress
export function ActionSheet({ visible, title, description, options, onClose }) {
  const insets = useSafeAreaInsets();
  const pick = (o) => {
    onClose();
    o.onPress?.();
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Đóng"
      />
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}
      >
        <View style={styles.handle} />
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.title}>{title}</Text>
            {description ? (
              <Text style={styles.description}>{description}</Text>
            ) : null}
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
        <ScrollView style={styles.list}>
          {options.map((o, i) => (
            <Pressable
              key={o.key ?? o.label}
              onPress={() => pick(o)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.option,
                i > 0 && styles.divider,
                pressed && styles.pressed,
              ]}
            >
              {o.icon ? (
                <View style={styles.icon}>
                  <Ionicons name={o.icon} size={20} color={colors.primary} />
                </View>
              ) : null}
              <View style={styles.flex}>
                <Text style={styles.label}>{o.label}</Text>
                {o.description ? (
                  <Text style={styles.description} numberOfLines={2}>
                    {o.description}
                  </Text>
                ) : null}
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    maxHeight: "70%",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.surface,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    marginBottom: spacing.md,
    borderRadius: 2,
    backgroundColor: colors.neutral,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  flex: { flex: 1 },
  title: { ...textStyles.heading, color: colors.text },
  description: {
    marginTop: 2,
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  list: { flexGrow: 0 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.neutral },
  pressed: { opacity: 0.7 },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.highlight,
  },
  label: { ...textStyles.body, fontFamily: fonts.semibold, color: colors.text },
});
