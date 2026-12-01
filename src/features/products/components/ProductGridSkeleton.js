import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "@/theme";

// Khung giả lúc tải lưới sản phẩm: cùng kích thước thẻ thật nên tải xong không bị giật
export function ProductGridSkeleton({ cardWidth }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const fade = (toValue) =>
      Animated.timing(opacity, {
        toValue,
        duration: 700,
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([fade(0.5), fade(1)]));
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[styles.grid, { opacity }]}
      accessibilityLabel="Đang tải sản phẩm"
    >
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.card, { width: cardWidth }]}>
          <View style={styles.photo} />
          <View style={styles.body}>
            <View style={[styles.line, { width: "90%" }]} />
            <View style={[styles.line, { width: "50%" }]} />
            <View style={[styles.line, { width: "70%" }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: spacing.md,
    rowGap: spacing.lg,
  },
  card: {
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  photo: { aspectRatio: 3 / 4, backgroundColor: colors.neutral },
  body: { gap: spacing.sm, padding: spacing.sm },
  line: { height: 12, borderRadius: 6, backgroundColor: colors.neutral },
});
