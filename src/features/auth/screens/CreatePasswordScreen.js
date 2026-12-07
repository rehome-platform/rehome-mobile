import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { colors, fonts, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { OtpInput } from "@/components/ui/OtpInput";
import { PasswordChecklist } from "@/components/ui/PasswordChecklist";
import { NoteBox } from "@/components/ui/NoteBox";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { authApi } from "@/features/auth/api/authApi";
import { resetPasswordSchema } from "@/features/auth/schemas";
import { useAuthStore } from "@/stores/authStore";
import { formatCountdown, useCountdown } from "@/hooks/useCountdown";

const RESEND_SECONDS = 60; // BE: phải cách 60 giây giữa 2 lần gửi mã
const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/settings");

// Tạo mật khẩu cho tài khoản đăng nhập bằng Google (chưa có mật khẩu).
// Dùng luồng OTP quên mật khẩu của BE: resend-otp (FORGOT_PASSWORD) → verify-otp → password/reset.
// Bắt OTP qua email để người cầm máy đang mở app không tự đặt mật khẩu chiếm tài khoản được.
// BE password/reset thu hồi refresh token mọi thiết bị → tạo xong chủ động đăng xuất, mời đăng nhập lại.
export default function CreatePasswordScreen() {
  const email = useAuthStore((s) => s.user?.email ?? "");
  const signOut = useAuthStore((s) => s.signOut);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);
  const countdown = useCountdown(RESEND_SECONDS);

  const {
    control,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { otp: "", newPassword: "", confirmPassword: "" },
  });
  const newPassword = watch("newPassword");

  const send = useMutation({
    mutationFn: () => authApi.forgotPassword({ email }),
    onSuccess: () => {
      if (sent) {
        setValue("otp", "");
        clearErrors("otp");
        setNotice("Đã gửi mã mới. Mã cũ không dùng được nữa.");
      }
      setSent(true);
      countdown.restart();
    },
    onError: (e) => setFormError(e.message), // 429: gửi lại quá sớm
  });

  const create = useMutation({
    mutationFn: async ({ otp, newPassword, confirmPassword }) => {
      let resetToken;
      try {
        ({ resetToken } = await authApi.verifyResetOtp({ email, otp }));
      } catch (e) {
        e.field = "otp";
        throw e;
      }
      return authApi.resetPassword({
        email,
        resetToken,
        newPassword,
        confirmPassword,
      });
    },
    onSuccess: async () => {
      await signOut();
      router.replace({
        pathname: "/login",
        params: { email, passwordCreated: "1" },
      });
    },
    onError: (e) => {
      // BE trả cùng một lỗi 400 cho mã sai / hết hạn / đã dùng → hiện dưới 6 ô
      if (e.field === "otp" && e.status === 400)
        return setError("otp", { message: e.message });
      setFormError(e.message);
    },
  });

  const onSend = () => {
    setFormError(null);
    setNotice(null);
    send.mutate();
  };

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    setNotice(null);
    create.mutate(values);
  });

  return (
    <Screen
      scroll
      header={<AppHeader title="Tạo mật khẩu" onBack={goBack} />}
      footer={
        sent ? (
          <Button
            title="Tạo mật khẩu"
            onPress={onSubmit}
            loading={create.isPending}
          />
        ) : (
          <Button
            title="Gửi mã xác thực"
            onPress={onSend}
            loading={send.isPending}
            disabled={!email}
          />
        )
      }
      contentStyle={styles.content}
    >
      <Text style={styles.desc}>
        Tài khoản của bạn đang đăng nhập bằng Google nên chưa có mật khẩu. Tạo
        mật khẩu để đăng nhập được cả bằng{" "}
        <Text style={styles.bold}>email + mật khẩu</Text>. ReHome gửi mã xác
        thực tới <Text style={styles.bold}>{email}</Text> để chắc chắn đúng là
        bạn.
      </Text>

      {sent ? (
        <>
          <View style={styles.group}>
            <Text style={styles.desc}>
              Đã gửi mã 6 số. Không thấy thư? Kiểm tra mục Spam.
            </Text>
            <Text style={styles.label}>Mã xác thực</Text>
            <Controller
              control={control}
              name="otp"
              render={({ field }) => (
                <OtpInput
                  value={field.value}
                  onChange={field.onChange}
                  error={!!errors.otp}
                />
              )}
            />
            {errors.otp ? (
              <Text style={styles.error}>{errors.otp.message}</Text>
            ) : (
              <Text style={styles.caption}>Mã có hiệu lực 5 phút.</Text>
            )}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            {countdown.left > 0 ? (
              <Text style={styles.caption}>
                Gửi lại mã sau{" "}
                <Text style={styles.bold}>
                  {formatCountdown(countdown.left)}
                </Text>
              </Text>
            ) : (
              <Button
                title="Gửi lại mã"
                variant="text"
                onPress={onSend}
                loading={send.isPending}
                style={styles.resend}
              />
            )}
          </View>

          <Controller
            control={control}
            name="newPassword"
            render={({ field }) => (
              <TextField
                label="Mật khẩu mới"
                required
                secure
                autoComplete="new-password"
                textContentType="newPassword"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={errors.newPassword?.message}
              />
            )}
          />

          <PasswordChecklist password={newPassword} />

          <Controller
            control={control}
            name="confirmPassword"
            render={({ field }) => (
              <TextField
                label="Nhập lại mật khẩu mới"
                required
                secure
                autoComplete="new-password"
                textContentType="newPassword"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={errors.confirmPassword?.message}
              />
            )}
          />

          <NoteBox>
            Tạo xong, bạn đăng nhập lại một lần. Sau đó dùng Google hay email +
            mật khẩu đều được.
          </NoteBox>
        </>
      ) : null}

      <ErrorBox message={formError} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  desc: { ...textStyles.body, color: colors.textSecondary },
  bold: { fontFamily: fonts.semibold, color: colors.text },
  group: { gap: spacing.sm },
  label: { ...textStyles.label, fontSize: 14, color: colors.text },
  caption: { ...textStyles.body, color: colors.textSecondary },
  error: { ...textStyles.body, fontFamily: fonts.medium, color: colors.error },
  notice: {
    ...textStyles.body,
    fontFamily: fonts.medium,
    color: colors.success,
  },
  resend: { alignSelf: "flex-start", paddingHorizontal: 0 },
});
