import { useState } from "react";
import { TextField } from "./TextField";
import { formatNumber, parseVnd } from "@/utils/money";

// Ô nhập tiền: hiện "1.000.000" + chữ "đ" cuối ô; trả về number (ô trống → undefined)
//
// Đang gõ → hiện số TRƠN ("350000"), rời ô mới thêm dấu chấm ("350.000").
// Lý do: nếu vừa gõ vừa chèn dấu chấm, độ dài chữ đổi liên tục → Android đặt con trỏ lệch,
// chữ số gõ nhanh chen vào giữa ("số nhảy"), xoá trúng dấu chấm thì dấu chấm tự hiện lại.
// Ép con trỏ về cuối bằng `selection` cũng không chắc (Android áp selection trước khi cập nhật chữ).
// Bấm vào ô đang có số → chọn hết (selectTextOnFocus): gõ là thay giá mới
export function MoneyField({ value, onChange, onFocus, onBlur, ...props }) {
  const [focused, setFocused] = useState(false);
  // Math.round: giá từ BE có thể là 350000.00 → không để lọt dấu chấm thập phân vào số trơn
  const raw = value == null || Number.isNaN(Number(value)) ? "" : String(Math.round(Number(value)));
  const text = focused ? raw : formatNumber(value);

  return (
    <TextField
      {...props}
      keyboardType="number-pad"
      maxLength={focused ? 10 : 13} // tối đa 1 tỷ: "1000000000" / "1.000.000.000"
      suffix="đ"
      value={text}
      selectTextOnFocus
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      onChangeText={(t) => onChange(parseVnd(t))}
    />
  );
}
