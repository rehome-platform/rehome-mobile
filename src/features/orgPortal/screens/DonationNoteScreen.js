import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/components/ui/EmptyState";
import { useDonationNotes } from "@/features/orgPortal/hooks/useDonationNotes";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { orgContentKeys } from "@/features/orgPortal/api/queryKeys";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { colors, fonts, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { NoteBox } from "@/components/ui/NoteBox";
import { TextField } from "@/components/ui/TextField";
import { PhotoPicker } from "@/features/consignment/components/PhotoPicker";
import { showToast } from "@/utils/toast";
import { DONATION_NOTE_LIMITS } from "@/constants/donation";
import { campaignTitleOf } from "@/features/community/utils/communityRules";
import { orgContentApi } from "@/features/orgPortal/api/orgContentApi";
import { donationNoteSchema } from "@/features/orgPortal/schemas";
import { useMyCampaign } from "@/features/orgPortal/hooks/useMyCampaign";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/org/campaigns");

const EMPTY = { donorName: "", isAnonymous: false, note: "", photos: [] };
// Ghi chép đã lưu → giá trị form (ảnh cũ là URL, lưu lại không upload lại)
const toForm = (n) => ({
  donorName: n.donorName ?? "",
  isAnonymous: !!n.isAnonymous,
  note: n.note ?? "",
  photos: [...(n.photoUrls ?? [])],
});

// OC-08 · Ghi note quyên góp — chỉ cho chiến dịch nhận tại địa chỉ riêng, không bắt buộc, hệ thống không theo dõi.
// Thêm dải tên chiến dịch dưới header [GIẢ ĐỊNH, CHỜ LEAD L8]. "Bỏ qua" và ← cùng hành vi: đã nhập thì hỏi trước.
// Dùng chung cho Thêm và Sửa (noteId) — sửa chỉ khi chiến dịch còn mở (BE chặn 409 DONATION_NOTE_LOCKED, B57)
function NoteForm({ id, noteId, defaultValues }) {
  const campaign = useMyCampaign(id);
  const editing = !!noteId;
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(donationNoteSchema),
    defaultValues,
  });
  const [isAnonymous, note] = useWatch({
    control,
    name: ["isAnonymous", "note"],
  });

  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (values) =>
      editing
        ? orgContentApi.updateDonationNote(id, noteId, values)
        : orgContentApi.createDonationNote(id, values),
    onSuccess: () => {
      // Làm mới danh sách note + số note ở chi tiết chiến dịch + tổng kết → quay về thấy ngay
      queryClient.invalidateQueries({
        queryKey: orgContentKeys.donationNotes(id),
      });
      queryClient.invalidateQueries({ queryKey: orgContentKeys.campaign(id) });
      queryClient.invalidateQueries({ queryKey: orgContentKeys.summary(id) });
      showToast(editing ? "Đã lưu thay đổi" : "Đã lưu ghi chép");
      goBack();
    },
  });

  const onSkip = () => {
    if (!isDirty) return goBack();
    Alert.alert(
      "Bỏ ghi chép đang nhập?",
      "Những gì bạn vừa nhập sẽ không được lưu.",
      [
        { text: "Ghi tiếp", style: "cancel" },
        { text: "Bỏ", style: "destructive", onPress: goBack },
      ],
    );
  };

  // Tích Ẩn danh → xoá và khoá ô tên (không gửi donorName)
  const toggleAnonymous = (checked) => {
    setValue("isAnonymous", checked, { shouldDirty: true });
    if (checked)
      setValue("donorName", "", { shouldDirty: true, shouldValidate: true });
  };

  return (
    <Screen
      scroll
      header={
        <View>
          <AppHeader
            title={editing ? "Sửa ghi chép" : "Thêm ghi chép"}
            onBack={onSkip}
          />
          {campaign.data ? (
            <View style={styles.strip}>
              <Text style={styles.stripText} numberOfLines={1}>
                {campaignTitleOf(campaign.data)}
              </Text>
            </View>
          ) : null}
        </View>
      }
      footer={
        <View style={styles.footer}>
          {/* Nút phụ bên trái, nút chính bên phải (thói quen Android / iOS) */}
          <Button
            title="Huỷ"
            variant="secondary"
            onPress={onSkip}
            disabled={save.isPending}
            style={styles.footerButton}
          />
          <Button
            title={editing ? "Lưu thay đổi" : "Lưu ghi chép"}
            onPress={handleSubmit((values) => save.mutate(values))}
            loading={save.isPending}
            // Sửa: mờ khi chưa đổi gì
            disabled={editing && !isDirty}
            style={styles.footerButton}
          />
        </View>
      }
      contentStyle={styles.content}
    >
      {/* Giải thích ngắn: khung ghi chú chuẩn của app thay cho khung viền đứt nền xám (trông như ô bị khoá) */}
      <NoteBox>
        <Text style={styles.explainText}>
          Tự ghi lại người mang đồ tới{" "}
          <Text style={styles.bold}>địa chỉ của bạn</Text>. Không bắt buộc, chỉ
          tổ chức của bạn xem được.
        </Text>
      </NoteBox>

      {save.isError ? <ErrorBox message={save.error.message} /> : null}

      <View style={styles.group}>
        <Text style={styles.label}>Người quyên góp</Text>
        <Controller
          control={control}
          name="donorName"
          render={({ field }) => (
            <TextField
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              editable={!isAnonymous}
              placeholder={isAnonymous ? "Ẩn danh" : "Tên người quyên góp"}
              autoCapitalize="words"
              maxLength={DONATION_NOTE_LIMITS.DONOR_NAME_MAX}
              error={errors.donorName?.message}
            />
          )}
        />
        {/* Ô tích nằm dòng riêng dưới ô tên: đặt cạnh ô tên thì khung hẹp làm chữ "Ẩn danh" bị bóp mất */}
        <Checkbox
          checked={isAnonymous}
          onChange={toggleAnonymous}
          style={styles.anon}
        >
          Ẩn danh (không hỏi tên hoặc người tặng không muốn nêu tên)
        </Checkbox>
      </View>

      <View style={styles.group}>
        <Text style={styles.label}>Đồ đã nhận (tuỳ chọn)</Text>
        <Controller
          control={control}
          name="note"
          render={({ field }) => (
            <TextField
              multiline
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              maxLength={DONATION_NOTE_LIMITS.NOTE_MAX}
              placeholder="VD: 1 túi áo ấm trẻ em, 2 chăn mỏng, đồ còn khá mới"
              helper={`${(note ?? "").length} / ${DONATION_NOTE_LIMITS.NOTE_MAX}`}
              error={errors.note?.message}
            />
          )}
        />
      </View>

      {/* Ảnh đồ đã nhận: chụp tại chỗ hoặc chọn từ thư viện, không bắt buộc */}
      <Controller
        control={control}
        name="photos"
        render={({ field: { value, onChange } }) => (
          <PhotoPicker
            value={value}
            onChange={onChange}
            max={DONATION_NOTE_LIMITS.MAX_PHOTOS}
            required={false}
            error={errors.photos?.message}
            label="Ảnh đồ đã nhận (tuỳ chọn)"
            helper="Chụp nhanh túi / thùng đồ để sau này đối chiếu."
            pickTitle="Thêm ảnh đồ đã nhận"
            pickMessage="Chụp rõ số lượng và loại đồ người tặng mang tới."
          />
        )}
      />
    </Screen>
  );
}

export default function DonationNoteScreen() {
  const { id, noteId } = useLocalSearchParams();
  // Sửa: lấy ghi chép từ danh sách đã tải (mở từ màn danh sách ghi chép; BE không có API đọc 1 ghi chép)
  const notes = useDonationNotes(noteId ? id : null);
  if (!noteId) return <NoteForm id={id} defaultValues={EMPTY} />;

  const n = notes.data?.items.find((x) => x.id === noteId);
  if (n) return <NoteForm id={id} noteId={noteId} defaultValues={toForm(n)} />;
  return (
    <Screen header={<AppHeader title="Sửa ghi chép" onBack={goBack} />}>
      {notes.isLoading ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : (
        <EmptyState
          icon="document-text-outline"
          title="Không tìm thấy ghi chép"
          description="Ghi chép có thể đã bị xoá."
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  strip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  stripText: { ...textStyles.caption, color: colors.textSecondary },
  content: { gap: spacing.lg },
  explainText: { ...textStyles.body, color: colors.textSecondary },
  bold: { fontFamily: fonts.semibold, color: colors.text },
  group: { gap: spacing.xs },
  label: { ...textStyles.label, fontSize: 14, color: colors.text },
  anon: { marginTop: spacing.xs },
  footer: { flexDirection: "row", gap: spacing.md },
  footerButton: { flex: 1 },
});
