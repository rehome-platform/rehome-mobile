import { useQuery } from "@tanstack/react-query";
import { orgContentApi } from "@/features/orgPortal/api/orgContentApi";
import { orgContentKeys } from "@/features/orgPortal/api/queryKeys";

// OC-09 · Tổng kết chiến dịch (cần chiến dịch đã tải để biết ảnh bìa, có nhận tại địa chỉ riêng không)
export const useCampaignSummary = (campaign) =>
  useQuery({
    queryKey: orgContentKeys.summary(campaign?.id),
    queryFn: () => orgContentApi.getCampaignSummary(campaign),
    enabled: !!campaign?.id,
  });
