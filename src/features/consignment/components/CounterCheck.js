import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, shadow, spacing, textStyles } from "@/theme";
import { useAuthStore } from "@/stores/authStore";
import { MemberQr } from "@/features/profile/components/MemberQr";

// "Ở quầy" — Member tự đối chiếu ĐÚNG NGƯỜI, ĐÚNG MÓN khi đến lấy hàng (rút hàng, nhận lại cuối kỳ, nhận lại món hỏng).
// Web Moderator (CounterSections): xác nhận danh tính + nhập mã hàng (SKU) trên tem khớp mới bấm "Bàn giao" được
// → app đưa sẵn mã Member (QR) + mã hàng để 2 bên cùng nhìn một mã. Kiểm xong mới nhận, không có bước xác nhận
// trên app (bàn giao xong BE đổi trạng thái ngay; màn đang mở tự tải lại để báo đã nhận).
export function CounterCheck({ sku }) {
  const memberCode = useAuthStore((s) => s.user?.memberCode);
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Ở QUẦY — KIỂM TRA ĐÚNG MÓN</Text>

      <Step n={1} title="Đưa mã Member cho nhân viên">
        {memberCode ? (
          <Pressable
            onPress={() => router.push("/profile/member-code")}
            style={styles.qrRow}
            accessibilityRole="button"
            accessibilityLabel="Phóng to mã Member"
          >
            <View style={styles.qrBox}>
              <MemberQr code={memberCode} size={88} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.code}>{memberCode}</Text>
              <Text style={styles.link}>
                Phóng to mã{" "}
                <Ionicons
                  name="expand-outline"
                  size={12}
                  color={colors.accent}
                />
              </Text>
            </View>
          </Pressable>
        ) : (
          <Text style={styles.muted}>
            Nhân viên quét QR hoặc tra số điện thoại của bạn để xác nhận danh
            tính.
          </Text>
        )}
      </Step>

      <Step n={2} title="Đối chiếu mã hàng trên tem">
        {sku ? (
          <View style={styles.skuBox}>
            <Text style={styles.skuLabel}>Mã hàng của bạn</Text>
            <Text style={styles.sku} selectable>
              {sku}
            </Text>
          </View>
        ) : null}
        <Text style={styles.muted}>
          Nhân viên nhập mã trên tem của món để hệ thống đối chiếu. Bạn xem tem
          có đúng mã này không.
        </Text>
      </Step>

      <Step n={3} title="Kiểm tra món rồi mới nhận" last>
        <Text style={styles.muted}>
          Đúng món, đúng mã, còn nguyên tình trạng. Sai món hoặc hư hỏng thì báo
          nhân viên ngay tại quầy, chưa nhận. Bàn giao xong, món tự chuyển sang
          "Đã nhận lại".
        </Text>
      </Step>
    </View>
  );
}

function Step({ n, title, last, children }) {
  return (
    <View style={styles.step}>
      <View style={styles.rail}>
        <View style={styles.num}>
          <Text style={styles.numText}>{n}</Text>
        </View>
        {last ? null : <View style={styles.line} />}
      </View>
      <View style={[styles.stepBody, last && styles.stepLast]}>
        <Text style={styles.stepTitle}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  title: {
    ...textStyles.label,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  flex: { flex: 1, gap: spacing.xs },
  step: { flexDirection: "row", gap: spacing.md },
  rail: { width: 24, alignItems: "center" },
  num: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  numText: {
    ...textStyles.caption,
    fontFamily: fonts.semibold,
    color: colors.onPrimary,
  },
  line: {
    flex: 1,
    width: 2,
    marginTop: spacing.xs,
    backgroundColor: colors.neutral,
  },
  stepBody: { flex: 1, gap: spacing.sm, paddingBottom: spacing.lg },
  stepLast: { paddingBottom: 0 },
  stepTitle: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  muted: { ...textStyles.body, color: colors.textSecondary },
  qrRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  qrBox: {
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  code: {
    ...textStyles.heading,
    fontFamily: fonts.bold,
    color: colors.text,
    letterSpacing: 1,
  },
  link: { ...textStyles.caption, color: colors.accent },
  skuBox: {
    alignSelf: "stretch",
    gap: 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.input,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.primary,
    backgroundColor: colors.highlight,
  },
  skuLabel: { ...textStyles.caption, color: colors.textSecondary },
  sku: {
    ...textStyles.heading,
    fontFamily: fonts.bold,
    color: colors.primary,
    letterSpacing: 1,
  },
});
