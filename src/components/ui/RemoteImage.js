import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/theme";

// Ảnh từ mạng: dùng như Image. Ảnh hỏng / không tải được → biểu tượng (mặc định: áo), không để ô trống.
// Nhớ theo uri nên đổi ảnh khác thì tải lại bình thường
export function RemoteImage({
  source,
  style,
  icon = "shirt-outline",
  iconSize = 24,
  ...rest
}) {
  const [failedUri, setFailedUri] = useState(null);
  const uri = source?.uri;
  if (!uri || failedUri === uri)
    return (
      <View style={[style, styles.empty]}>
        <Ionicons
          name={icon}
          size={iconSize}
          color={colors.textSecondary}
        />
      </View>
    );
  return (
    <Image
      source={source}
      style={style}
      onError={() => setFailedUri(uri)}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
});
