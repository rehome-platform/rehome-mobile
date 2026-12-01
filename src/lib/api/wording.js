// BE đặt tên kho "Kho ReHome TP.HCM"; app và web đều gọi là "Điểm ký gửi". Đổi MỘT chỗ, ngay khi nhận dữ liệu,
// để mọi màn (chọn địa điểm, biên nhận, đơn, trả hàng, tin nhắn…) hiện giống nhau.
// Chỉ đụng các field tên, và chỉ khi bắt đầu bằng "Kho ReHome" → không sửa tin nhắn, ghi chú người dùng viết.
// App không gửi tên kho lên BE (gửi id) nên đổi chữ không ảnh hưởng dữ liệu
const NAME_KEYS = new Set([
  "name",
  "displayName",
  "warehouseName",
  "fromWarehouseName",
]);
const rename = (text) => text.replace(/^Kho ReHome/, "Điểm ký gửi ReHome");

export function applyWording(data) {
  if (Array.isArray(data)) data.forEach(applyWording);
  else if (data && typeof data === "object")
    for (const key of Object.keys(data)) {
      const v = data[key];
      if (typeof v === "string") {
        if (NAME_KEYS.has(key)) data[key] = rename(v);
      } else applyWording(v);
    }
  return data;
}
