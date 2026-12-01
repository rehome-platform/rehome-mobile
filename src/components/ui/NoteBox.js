import { StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing, textStyles } from "@/theme";

// Khung ghi chú nền nhạt. children: chuỗi, hoặc <Text> tự định dạng (in đậm một phần…)
export function NoteBox({ children, style }) {
  return (
    <View style={[styles.box, style]}>
      {typeof children === "string" ? (
        <Text style={styles.text}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.input,
    backgroundColor: colors.highlight,
    padding: spacing.md,
  },
  text: { ...textStyles.body, color: colors.textSecondary },
});
