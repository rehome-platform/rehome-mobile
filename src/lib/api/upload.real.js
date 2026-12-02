import { ERROR_CODES } from "@/constants/errorCodes";
import { UPLOAD_FOLDER } from "@/constants/upload";
import { api, unwrap } from "./client";

const MIME_BY_EXT = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

// BE kiểm nội dung thật của tệp: khai sai loại (PNG mà gửi image/jpeg) → 400 FILE_CONTENT_MISMATCH
// → ưu tiên đoán theo đuôi tệp trong máy, không có đuôi mới dùng mimeType truyền vào
const mimeOf = (file) =>
  MIME_BY_EXT[file.uri.split("?")[0].split(".").pop()?.toLowerCase()] ??
  file.mimeType ??
  "image/jpeg";

const formOf = (file) => {
  const form = new FormData();
  form.append("file", {
    uri: file.uri,
    name: file.name ?? "file",
    type: mimeOf(file),
  });
  return form;
};
const MULTIPART = { "Content-Type": "multipart/form-data" };

// POST /uploads (multipart: file + ?folder=UPLOAD_FOLDER). Không kiểm quần áo.
// Trả {url, originalFileName, contentType, sizeBytes}
// Lỗi: 413 FILE_TOO_LARGE · 400 FILE_TYPE_NOT_ALLOWED / FILE_CONTENT_MISMATCH / INVALID_UPLOAD_FOLDER
const uploadPlain = async (file, folder) =>
  unwrap(
    await api.post("/uploads", formOf(file), {
      params: { folder },
      headers: MULTIPART,
      timeout: 60000, // ảnh lớn + máy chủ chậm
    }),
  );

// AI của BE tạm không kiểm được (503 PRODUCT_IMAGE_VALIDATION_UNAVAILABLE), hoặc BE chưa có /uploads/products (404)
const checkUnavailable = (e) =>
  e?.code === ERROR_CODES.PRODUCT_IMAGE_VALIDATION_UNAVAILABLE ||
  e?.status === 503 ||
  e?.status === 404;

// PRODUCTS → POST /uploads/products: BE kiểm bằng AI, không phải quần áo → 400 PRODUCT_IMAGE_NOT_CLOTHING.
// AI tạm lỗi → vẫn tải qua /uploads để không chặn ký gửi; nhân viên còn kiểm định tận tay tại quầy
export async function uploadFile(file, folder) {
  if (folder !== UPLOAD_FOLDER.PRODUCTS) return uploadPlain(file, folder);
  try {
    return unwrap(
      await api.post("/uploads/products", formOf(file), {
        headers: MULTIPART,
        timeout: 90000, // BE chờ AI tối đa 60 giây
      }),
    );
  } catch (e) {
    if (checkUnavailable(e)) return uploadPlain(file, folder);
    throw e;
  }
}
