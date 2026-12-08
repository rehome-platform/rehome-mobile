import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { orgContentApi } from "@/features/orgPortal/api/orgContentApi";
import { orgContentKeys } from "@/features/orgPortal/api/queryKeys";

// OC-08 xem lại: note quyên góp đã ghi của một chiến dịch, mới nhất trước (cuộn tải tiếp)
export const useDonationNotes = (campaignId) =>
  useInfiniteQuery({
    queryKey: orgContentKeys.donationNotes(campaignId),
    queryFn: ({ pageParam }) =>
      orgContentApi.getDonationNotes(campaignId, { page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
    select: (data) => ({
      items: data.pages.flatMap((p) => p.content ?? []),
      total: data.pages[0]?.totalElements ?? 0,
    }),
    enabled: !!campaignId,
  });

// Xoá ghi chép (B57; sửa nằm ở màn DonationNoteScreen): xong thì làm mới danh sách ghi chép, số ghi chép ở chiến dịch và tổng kết
function useInvalidateNotes(campaignId) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: orgContentKeys.donationNotes(campaignId),
      }),
      queryClient.invalidateQueries({
        queryKey: orgContentKeys.campaign(campaignId),
      }),
      queryClient.invalidateQueries({
        queryKey: orgContentKeys.summary(campaignId),
      }),
    ]);
}

export function useDeleteDonationNote(campaignId) {
  const invalidate = useInvalidateNotes(campaignId);
  return useMutation({
    mutationFn: (noteId) =>
      orgContentApi.deleteDonationNote(campaignId, noteId),
    onSuccess: invalidate,
  });
}
