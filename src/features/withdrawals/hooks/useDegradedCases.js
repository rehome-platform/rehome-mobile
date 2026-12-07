import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DEGRADED_CHOICE, DEGRADED_STATUS } from "@/constants/withdrawal";
import { degradedApi } from "../api/degradedApi";
import { withdrawalKeys } from "../api/queryKeys";

const PICKUP_POLL_MS = 10000;

// KG-16. Đang chờ đến lấy món (đền một phần) → hỏi lại 10 giây/lần để thấy ngay khi quầy bàn giao
export function useDegradedCase(id) {
  return useQuery({
    queryKey: withdrawalKeys.degraded(id),
    queryFn: () => degradedApi.getDegradedCase(id),
    enabled: !!id,
    refetchInterval: (q) => {
      const c = q.state.data;
      // Thôi hỏi khi đã quá hạn đến lấy (BE chuyển món thành vô thừa nhận)
      const expired =
        !!c?.pickupDeadline &&
        Date.now() > new Date(c.pickupDeadline).getTime();
      return c?.choice === DEGRADED_CHOICE.PARTIAL_WITH_ITEM_BACK &&
        !c.pickedUpAt &&
        !expired
        ? PICKUP_POLL_MS
        : false;
    },
  });
}

// Ca đang chờ chọn → dải nhắc ở tab Ký gửi
export function usePendingDegradedCases(enabled = true) {
  return useQuery({
    queryKey: withdrawalKeys.degradedMine(DEGRADED_STATUS.PENDING_DECISION),
    queryFn: () =>
      degradedApi.getMyDegradedCases({
        status: DEGRADED_STATUS.PENDING_DECISION,
      }),
    enabled,
  });
}

// Chọn cách đền / khung Mock: làm mới ca hỏng + sản phẩm ký gửi + ví (tiền đền)
export function useDegradedMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["degraded"] });
      queryClient.invalidateQueries({ queryKey: ["consign"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}
