import { useEffect, useRef, useState } from "react";
import { isClothingChecked, photoSlotsOf } from "@/constants/consignItem";
import { ERROR_CODES } from "@/constants/errorCodes";
import { isLocalPhoto, uploadClothingPhoto } from "../utils/photos";

export const PHOTO_CHECK = {
  CHECKING: "CHECKING", // đang tải + BE kiểm
  OK: "OK", // là quần áo, photos đã đổi sang url
  REJECTED: "REJECTED", // không phải quần áo → đã bỏ ảnh
  FAILED: "FAILED", // mất mạng / máy chủ lỗi → giữ ảnh, cho thử lại
};

// Kiểm ảnh Mặt trước / Mặt sau ngay khi thêm (không đợi bấm Lưu món).
// checks[key] = { status, preview, message }: preview = ảnh trong máy, để hiện liền sau khi đổi sang url.
// active: đang ở bước Ảnh → kiểm nốt ảnh chưa kiểm (vd. vừa đổi danh mục sang nhóm phải kiểm)
export function usePhotoCheck({ group, photos, setPhotos, active }) {
  const [checks, setChecks] = useState({});
  const runs = useRef({}); // số lần chạy của từng khung: xoá / đổi ảnh thì bỏ kết quả của lần cũ

  const setCheck = (key, check) => setChecks((c) => ({ ...c, [key]: check }));
  const nextRun = (key) => {
    runs.current[key] = (runs.current[key] ?? 0) + 1;
    return runs.current[key];
  };

  const run = async (key, uri) => {
    const id = nextRun(key);
    setCheck(key, { status: PHOTO_CHECK.CHECKING, preview: uri });
    try {
      const url = await uploadClothingPhoto(uri);
      if (runs.current[key] !== id) return;
      setPhotos((p) => ({ ...p, [key]: url }));
      setCheck(key, { status: PHOTO_CHECK.OK, preview: uri });
    } catch (e) {
      if (runs.current[key] !== id) return;
      if (e.code === ERROR_CODES.PRODUCT_IMAGE_NOT_CLOTHING) {
        setPhotos((p) => ({ ...p, [key]: null }));
        setCheck(key, {
          status: PHOTO_CHECK.REJECTED,
          message: "Chưa thấy rõ quần áo. Bạn chọn ảnh khác nhé.",
        });
        return;
      }
      setCheck(key, {
        status: PHOTO_CHECK.FAILED,
        preview: uri,
        message: e.message,
      });
    }
  };

  // Đặt ảnh vào khung (uri = null: xoá). Khung phải kiểm → kiểm ngay
  const setSlot = (key, uri) => {
    nextRun(key);
    setCheck(key, null);
    setPhotos((p) => ({ ...p, [key]: uri }));
    if (isLocalPhoto(uri) && isClothingChecked(group, key)) run(key, uri);
  };

  useEffect(() => {
    if (!active) return;
    photoSlotsOf(group).forEach(({ key }) => {
      if (
        isClothingChecked(group, key) &&
        isLocalPhoto(photos[key]) &&
        !checks[key]
      )
        run(key, photos[key]);
    });
  }, [active, group]);

  // Nhãn các khung phải kiểm đang ở trạng thái status
  const labelsOf = (status) =>
    photoSlotsOf(group)
      .filter(
        (s) =>
          isClothingChecked(group, s.key) && checks[s.key]?.status === status,
      )
      .map((s) => s.label);

  return {
    checks,
    setSlot,
    retry: (key) => run(key, photos[key]),
    checking: labelsOf(PHOTO_CHECK.CHECKING).length > 0,
    failedLabels: labelsOf(PHOTO_CHECK.FAILED),
  };
}
