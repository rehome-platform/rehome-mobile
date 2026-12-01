import { ERROR_CODES } from "@/constants/errorCodes";
import { UPLOAD_FOLDER } from "@/constants/upload";
import { ApiError } from "@/lib/api/errors";
import { uploadFile } from "@/lib/api/upload";

// Ảnh đã có url (http/https — ảnh cũ của form) giữ nguyên; ảnh mới trong máy thì upload lấy url.
// folder: thư mục upload (mặc định ảnh form ký gửi)
const isRemote = (uri) => /^https?:\/\//.test(uri);

export const isLocalPhoto = (uri) => !!uri && !isRemote(uri);

const uploadOne = async (uri, i, folder) => {
  if (isRemote(uri)) return uri;
  const res = await uploadFile(
    { uri, name: `photo-${i + 1}.jpg`, mimeType: "image/jpeg" },
    folder,
  );
  return res.url;
};

export const uploadPhotos = (
  photos,
  folder = UPLOAD_FOLDER.CONSIGNMENT_FORMS,
) => Promise.all(photos.map((uri, i) => uploadOne(uri, i, folder)));

// Tải 1 ảnh vào PRODUCTS → BE kiểm ngay là quần áo. Đúng → url; không phải → ApiError PRODUCT_IMAGE_NOT_CLOTHING
export const uploadClothingPhoto = (uri) =>
  uploadOne(uri, 0, UPLOAD_FOLDER.PRODUCTS);

// Ảnh ký gửi. checks[i] = nhãn khung ("Mặt trước") nếu ảnh đó phải là quần áo → gửi vào PRODUCTS để BE kiểm
// bằng AI; null → không kiểm. Chờ mọi ảnh xong rồi mới báo, để nêu đủ các khung sai trong một lần
export async function uploadConsignPhotos(photos, checks) {
  const results = await Promise.allSettled(
    photos.map((uri, i) =>
      uploadOne(
        uri,
        i,
        checks[i] ? UPLOAD_FOLDER.PRODUCTS : UPLOAD_FOLDER.CONSIGNMENT_FORMS,
      ),
    ),
  );
  const failed = results.filter((r) => r.status === "rejected");
  if (!failed.length) return results.map((r) => r.value);

  const isNotClothing = (r) =>
    r.reason?.code === ERROR_CODES.PRODUCT_IMAGE_NOT_CLOTHING;
  const wrong = results
    .map((r, i) => (isNotClothing(r) ? checks[i] : null))
    .filter(Boolean);
  if (!wrong.length) throw failed[0].reason;
  throw new ApiError({
    status: 400,
    code: ERROR_CODES.PRODUCT_IMAGE_NOT_CLOTHING,
    message: `Ảnh ${wrong.join(" và ")} chưa thấy rõ quần áo. Bạn chụp lại, đặt món ở giữa và đủ sáng nhé.`,
  });
}
