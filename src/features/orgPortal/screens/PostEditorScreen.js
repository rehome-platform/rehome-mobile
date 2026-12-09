import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { colors, spacing } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { EmptyState } from "@/components/ui/EmptyState";
import { showToast } from "@/utils/toast";
import { CONTENT_STATUS } from "@/constants/community";
import { postSchema } from "@/features/orgPortal/schemas";
import {
  useCreatePost,
  useMyPost,
  useUpdatePost,
} from "@/features/orgPortal/hooks/usePosts";
import { PostForm } from "@/features/orgPortal/components/PostForm";
import { isPostRemoved } from "@/features/orgPortal/components/OrgPostCard";
import { useAuthStore } from "@/stores/authStore";
import {
  campaignTitleOf,
  isCampaignOpen,
} from "@/features/community/utils/communityRules";
import { useMyCampaign } from "@/features/orgPortal/hooks/useMyCampaign";
import { useCampaignSummary } from "@/features/orgPortal/hooks/useCampaignSummary";
import { summaryPostContent } from "@/features/orgPortal/utils/campaignSummary";
import {
  handleContentViolation,
  isContentViolation,
} from "@/features/orgPortal/utils/contentViolation";

const leave = () =>
  router.canGoBack() ? router.back() : router.replace("/org/posts");

const EMPTY = { content: "", photoUris: [], campaignId: null };
const toForm = (p) => ({
  content: p.content,
  photoUris: [...p.photoUrls],
  campaignId: p.campaignId ?? null,
});

// Khung chung OB-02 / OB-03: footer [Huỷ] [Đăng bài | Lưu thay đổi]; thoát khi đã nhập / đã sửa → hỏi trước
// prefilled: form đã điền sẵn (bài tổng kết) → cho đăng ngay dù chưa sửa gì
function PostEditor({
  title,
  submitTitle,
  defaultValues,
  mutation,
  done,
  prefilled = false,
  lockedCampaignTitle,
  lockedKind,
}) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(postSchema), defaultValues });
  const content = useWatch({ control, name: "content" });

  const onCancel = () => {
    if (!isDirty) return leave();
    Alert.alert(
      "Bỏ bài đang soạn?",
      "Những gì bạn vừa nhập sẽ không được lưu.",
      [
        { text: "Soạn tiếp", style: "cancel" },
        { text: "Bỏ", style: "destructive", onPress: leave },
      ],
    );
  };

  const onSubmit = handleSubmit((values) =>
    mutation.mutate(values, {
      onSuccess: (res) => {
        // BE #274: bài có từ cần duyệt → PENDING_REVIEW, Member chưa thấy. Nói rõ để tổ chức không tưởng đã đăng
        if (res?.status === CONTENT_STATUS.PENDING_REVIEW) {
          Alert.alert(
            "Bài viết đang chờ duyệt",
            "Bài có từ ngữ cần ReHome xem lại. Member sẽ thấy bài sau khi được duyệt; bạn vẫn sửa được nội dung trong lúc chờ.",
            [{ text: "Đã hiểu", onPress: leave }],
          );
          return;
        }
        showToast(done);
        leave();
      },
      // Từ ngữ vi phạm → không đăng, tô đỏ ô nội dung, giữ nguyên để sửa
      onError: (e) => handleContentViolation(e, setError, ["content"]),
    }),
  );

  return (
    <Screen
      scroll
      header={<AppHeader title={title} onBack={onCancel} />}
      footer={
        <View style={styles.footer}>
          <Button
            title="Huỷ"
            variant="secondary"
            onPress={onCancel}
            disabled={mutation.isPending}
            style={styles.footerButton}
          />
          <Button
            title={submitTitle}
            onPress={onSubmit}
            loading={mutation.isPending}
            // Đăng: mờ khi chưa có nội dung · Sửa: mờ khi chưa sửa gì (wireframe)
            disabled={!content?.trim() || (!isDirty && !prefilled)}
            style={styles.footerButton}
          />
        </View>
      }
      contentStyle={styles.content}
    >
      {mutation.isError && !isContentViolation(mutation.error) ? (
        <ErrorBox message={mutation.error.message} />
      ) : null}
      <PostForm
        control={control}
        errors={errors}
        lockedCampaignTitle={lockedCampaignTitle}
        lockedKind={lockedKind}
      />
    </Screen>
  );
}

// Bài tổng kết (OC-09): chờ chiến dịch + số liệu rồi mới dựng form điền sẵn (nội dung, ảnh đã chọn, chiến dịch).
// BE B58 (42691b7): bài viết gắn được cả chiến dịch ĐÃ ĐÓNG của chính tổ chức (vẫn chặn chiến dịch bị ẩn)
const ATTACH_CLOSED_CAMPAIGN = true;

function SummaryPost({ campaignId, photos }) {
  const create = useCreatePost();
  const campaign = useMyCampaign(campaignId);
  const summary = useCampaignSummary(campaign.data);
  const orgName = useAuthStore((s) => s.user?.displayName);
  const c = campaign.data;
  if (!c || !summary.data)
    return (
      <Screen header={<AppHeader title="Soạn bài" onBack={leave} />}>
        {campaign.error || summary.error ? (
          <ErrorBox message={(campaign.error ?? summary.error).message} />
        ) : (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        )}
      </Screen>
    );
  // Chiến dịch còn mở → bài cập nhật; đã đóng → bài tổng kết (tiêu đề, toast, ghi chú dùng chung 1 chữ)
  const kind = isCampaignOpen(c) ? "cập nhật" : "tổng kết";
  return (
    <PostEditor
      title={`Đăng bài ${kind}`}
      submitTitle="Đăng bài"
      defaultValues={{
        content: summaryPostContent(c, summary.data, orgName),
        photoUris: photos,
        campaignId:
          isCampaignOpen(c) || ATTACH_CLOSED_CAMPAIGN ? campaignId : null,
      }}
      mutation={create}
      done={`Đã đăng bài ${kind}`}
      prefilled
      lockedCampaignTitle={campaignTitleOf(c)}
      lockedKind={kind}
    />
  );
}

const parsePhotos = (raw) => {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((u) => typeof u === "string") : [];
  } catch {
    return [];
  }
};

// OB-02 · Đăng bài viết. ?summaryOf=<chiến dịch>&photos=[…] → bài tổng kết điền sẵn
export function CreatePostScreen() {
  const { summaryOf, photos } = useLocalSearchParams();
  const create = useCreatePost();
  if (summaryOf)
    return <SummaryPost campaignId={summaryOf} photos={parsePhotos(photos)} />;
  return (
    <PostEditor
      title="Đăng bài viết"
      submitTitle="Đăng bài"
      defaultValues={EMPTY}
      mutation={create}
      done="Đã đăng bài"
    />
  );
}

function EditLoaded({ post }) {
  const update = useUpdatePost(post.id);
  return (
    <PostEditor
      title="Sửa bài viết"
      submitTitle="Lưu thay đổi"
      defaultValues={toForm(post)}
      mutation={update}
      done="Đã lưu thay đổi"
    />
  );
}

// OB-03 · Sửa bài viết — dùng lại form OB-02, điền sẵn (form chỉ dựng khi đã có bài)
export function EditPostScreen() {
  const { id } = useLocalSearchParams();
  const query = useMyPost(id);
  // Bài đã bị Moderator gỡ (mở từ link / thông báo cũ): không cho sửa — BE cũng chặn 409 POST_ALREADY_REMOVED
  if (query.isSuccess && isPostRemoved(query.data)) {
    return (
      <Screen header={<AppHeader title="Sửa bài viết" onBack={leave} />}>
        <EmptyState
          icon="eye-off-outline"
          title="Bài viết đã bị gỡ do vi phạm"
          description={`Bài này không sửa được nữa. Lý do: ${query.data.removalReason || "ReHome chưa ghi lý do cụ thể."}`}
        >
          <Button title="Quay lại" variant="secondary" onPress={leave} />
        </EmptyState>
      </Screen>
    );
  }
  if (query.isSuccess) return <EditLoaded post={query.data} />;
  return (
    <Screen header={<AppHeader title="Sửa bài viết" onBack={leave} />}>
      {query.isError ? (
        <ErrorBox message={query.error.message}>
          <Button
            title="Thử lại"
            variant="secondary"
            onPress={() => query.refetch()}
          />
        </ErrorBox>
      ) : (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  footer: { flexDirection: "row", gap: spacing.md },
  footerButton: { flex: 1 },
  loading: { marginTop: spacing.xxl },
});
