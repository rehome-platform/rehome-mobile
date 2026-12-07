import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { WITHDRAWAL_STATUS } from "@/constants/withdrawal";
import { withdrawalApi } from "../api/withdrawalApi";
import { withdrawalKeys } from "../api/queryKeys";

const APPROVAL_POLL_MS = 30000;
const PICKUP_POLL_MS = 10000;

// KG-15. Lúc CHỜ DUYỆT: BE (11/11) chưa gửi thông báo khi địa điểm ký gửi duyệt / từ chối → hỏi lại 30 giây/lần.
// Đã duyệt + đã trả phí (sẵn sàng nhận): BE cũng không báo khi Moderator bàn giao → hỏi lại 10 giây/lần để Member
// đứng ở quầy thấy ngay "Đã bàn giao". Chỉ chạy khi màn đang mở
export function useWithdrawal(id) {
  return useQuery({
    queryKey: withdrawalKeys.detail(id),
    queryFn: () => withdrawalApi.getWithdrawal(id),
    enabled: !!id,
    refetchInterval: (q) => {
      const w = q.state.data;
      if (w?.status === WITHDRAWAL_STATUS.PENDING_APPROVAL)
        return APPROVAL_POLL_MS;
      if (w?.status === WITHDRAWAL_STATUS.PENDING_PICKUP && w.feePaid !== false)
        return PICKUP_POLL_MS;
      return false;
    },
  });
}

// Tạo / trả phí / khung Mock: làm mới yêu cầu rút + sản phẩm ký gửi (đổi trạng thái) + ví (phí)
export function useWithdrawalMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["withdrawals"] });
      queryClient.invalidateQueries({ queryKey: ["consign"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}
