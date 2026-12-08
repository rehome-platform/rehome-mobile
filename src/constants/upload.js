// Thư mục upload — enum UploadFolder của BE (7572732). Client chỉ gửi TÊN, BE tự đặt đường dẫn
// Tối đa 10MB/tệp; jpg/png/webp; PDF chỉ nhận ở ORGANIZATION_DOCUMENTS
export const UPLOAD_FOLDER = {
  PRODUCTS: "PRODUCTS", // gửi qua /uploads/products: BE kiểm ảnh bằng AI, không phải quần áo → 400 PRODUCT_IMAGE_NOT_CLOTHING
  DONATION: "DONATION", // ảnh đồ quyên góp (ghi chép nhận đồ của tổ chức)
  CONSIGNMENT_FORMS: "CONSIGNMENT_FORMS",
  RETURN_REQUESTS: "RETURN_REQUESTS",
  COMMUNITY_POSTS: "COMMUNITY_POSTS",
  TRY_ON: "TRY_ON",
  AVATARS: "AVATARS",
  ORGANIZATION_DOCUMENTS: "ORGANIZATION_DOCUMENTS",
  ORGANIZATION_LOGOS: "ORGANIZATION_LOGOS",
  CAMPAIGN_COVERS: "CAMPAIGN_COVERS",
  // Ảnh đính kèm tin nhắn (3.13.2). BE chỉ nhận imageUrls là ảnh đã upload lên Cloudinary của hệ thống
  CHAT_IMAGES: "CHAT_IMAGES",
  // Ảnh kèm đánh giá đơn (BR-14, BE ebd75f2) — tối đa 5 ảnh
  ORDER_RATINGS: "ORDER_RATINGS",
};
