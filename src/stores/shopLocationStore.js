import { create } from "zustand";

// Điểm ký gửi đang lọc ở tab Mua sắm, dùng chung cho trang chủ (BR-01) và màn tìm kiếm (BR-02/03):
// chọn ở đâu thì nơi kia cũng lọc theo. Chỉ RAM: tắt app là về "Tất cả điểm ký gửi".
// warehouse = { id, name } (giữ tên để hiện ngay trên nút, không phải chờ tải lại danh sách)
export const useShopLocationStore = create((set) => ({
  warehouse: null, // null = tất cả điểm ký gửi
  setWarehouse: (warehouse) =>
    set({
      warehouse: warehouse ? { id: warehouse.id, name: warehouse.name } : null,
    }),
}));
