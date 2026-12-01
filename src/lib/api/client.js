import axios from "axios";
import { applyWording } from "./wording";
import { jwtDecode } from "jwt-decode";
import { ENV } from "@/config/env";
import { tokenStorage } from "@/lib/storage/tokenStorage";
import { ApiError, toApiError } from "./errors";
import { ERROR_CODES } from "@/constants/errorCodes";

// Server Render ngủ khi không dùng: request đầu tiên có thể mất vài chục giây
export const api = axios.create({ baseURL: ENV.API_BASE_URL, timeout: 30000 });

// BE bọc { result, statusCode, message, isSuccess } ở /members; /api/auth trả thẳng
export const unwrap = (res) => res.data?.result ?? res.data;

let onSessionExpired = () => {};
export const setOnSessionExpired = (fn) => {
  onSessionExpired = fn; // authStore đăng ký: nhận ApiError để biết lý do (ví dụ ACCOUNT_BANNED)
};

// Gắn access token vào mọi request
api.interceptors.request.use(async (config) => {
  const token = await tokenStorage.getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// [TẠM] BE trả 403 body rỗng khi thiếu/hết hạn token. Bỏ điều kiện 403 khi BE trả 401 [CHỜ BE]
function isTokenExpired(error) {
  const { status, data } = error.response ?? {};
  return status === 401 || (status === 403 && !data);
}

let refreshing = null;
async function refreshTokens() {
  const refreshToken = await tokenStorage.getRefreshToken();
  if (!refreshToken) throw new Error("NO_REFRESH_TOKEN");
  // Dùng axios gốc (không qua interceptor) để không lặp vô hạn
  const res = await axios.post(`${ENV.API_BASE_URL}/api/auth/refresh`, {
    refreshToken,
  });
  const data = unwrap(res);
  // Refresh token xoay vòng: luôn lưu đè cả hai
  await tokenStorage.save({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  });
}

// Access token còn dưới 30 giây (hoặc không đọc được) → coi như hết hạn
const isExpiring = (token) => {
  try {
    return jwtDecode(token).exp * 1000 < Date.now() + 30000;
  } catch {
    return true;
  }
};

// Cho WebSocket: BE chỉ kiểm token lúc CONNECT, không tự refresh giữa phiên → lấy token còn hạn trước khi kết nối.
// Dùng chung khoá `refreshing` với interceptor bên dưới (không refresh 2 lần cùng lúc). Lỗi → ném ra
export async function getFreshAccessToken() {
  const token = await tokenStorage.getAccessToken();
  if (token && !isExpiring(token)) return token;
  refreshing ??= refreshTokens().finally(() => {
    refreshing = null;
  });
  await refreshing;
  return tokenStorage.getAccessToken();
}

api.interceptors.response.use(
  (res) => {
    applyWording(res.data);
    return res;
  },
  async (error) => {
    const original = error.config;

    // Bị khoá khi ĐANG dùng app (BE chặn ở JwtAuthenticationFilter / refresh) → đăng xuất ngay, giữ lý do.
    // Bỏ qua API đăng nhập: lúc đó chưa đăng nhập, LoginScreen tự hiện lỗi bị khoá.
    const apiError = toApiError(error);
    const isLoginCall = /\/api\/auth\/(login|google)/.test(original?.url ?? "");
    if (apiError.code === ERROR_CODES.ACCOUNT_BANNED && !isLoginCall) {
      onSessionExpired(apiError);
      return Promise.reject(apiError);
    }
    // Lỗi khác, đã thử lại rồi, hoặc chính API auth → trả lỗi luôn
    if (
      !isTokenExpired(error) ||
      original?._retry ||
      original?.url?.includes("/api/auth/")
    ) {
      return Promise.reject(apiError);
    }
    original._retry = true;
    try {
      // Nhiều request cùng hết hạn một lúc → chỉ refresh MỘT lần, các request còn lại chờ chung
      refreshing ??= refreshTokens().finally(() => {
        refreshing = null;
      });
      await refreshing;
      return api(original); // gửi lại request cũ với token mới
    } catch (refreshError) {
      // Mất mạng lúc refresh: KHÔNG đăng xuất, chỉ báo lỗi mạng
      if (
        !refreshError?.response &&
        refreshError?.message !== "NO_REFRESH_TOKEN"
      ) {
        return Promise.reject(toApiError(refreshError));
      }
      // Refresh bị BE từ chối hoặc không có refresh token → đăng xuất.
      // Bị khoá: giữ nguyên lỗi để màn Đăng nhập hiện lý do khoá. Còn lại (refresh token không tồn tại — bị xoá do
      // đăng xuất / đặt lại mật khẩu ở máy khác, hết hạn, bị thu hồi) → câu dễ hiểu thay cho câu kỹ thuật của BE
      const raw = refreshError.response
        ? toApiError(refreshError)
        : toApiError(error);
      const reason =
        raw.code === ERROR_CODES.ACCOUNT_BANNED
          ? raw
          : new ApiError({
              status: 401,
              code: ERROR_CODES.SESSION_EXPIRED,
              message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
              detail: raw.message,
            });
      onSessionExpired(reason);
      return Promise.reject(reason);
    }
  },
);
