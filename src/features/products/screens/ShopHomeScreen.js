import { useCallback, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuthStore } from "@/stores/authStore";
import { takePendingRedirect } from "@/stores/pendingRedirect";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCategoryOptions } from "@/features/catalog/hooks/useCatalogOptions";
import { useProducts } from "../hooks/useProducts";
import { CategoryStrip } from "../components/CategoryStrip";
import { GroupTabs } from "../components/GroupTabs";
import { HomeHero } from "../components/HomeHero";
import { ProductGrid } from "../components/ProductGrid";
import { TrustStrip } from "../components/TrustStrip";
import { WarehouseFilterBar } from "../components/WarehouseFilterBar";
import { useShopLocationStore } from "@/stores/shopLocationStore";
import { CartButton } from "@/features/cart/components/CartButton";
import { ChatButton } from "@/features/chat/components/ChatButton";
import { BellButton } from "@/features/notifications/components/BellButton";

// Header có 3 nút (giỏ · chuông · tin nhắn) → dùng logo chỉ có biểu tượng để ô tìm kiếm còn đủ rộng trên máy 360dp
const logo = require("../../../../assets/logo/logoIcon.png"); // assets nằm ngoài src nên không dùng @/
const ALL = "ALL";
// Nhóm lớn = tryonSlot của danh mục (BE lọc được GET /products?tryonSlot=). Chân váy thuộc BOTTOM, áo dài thuộc DRESS
const GROUPS = [
  { value: ALL, label: "Tất cả" },
  { value: "TOP", label: "Áo" },
  { value: "BOTTOM", label: "Quần & Chân váy" },
  { value: "DRESS", label: "Đầm & Jumpsuit" },
];

// BR-01 · Trang chủ Mua sắm (Guest xem được)
export default function ShopHomeScreen() {
  const [group, setGroup] = useState(ALL);
  const [categoryId, setCategoryId] = useState(ALL);
  const listRef = useRef(null);
  const status = useAuthStore((s) => s.status);

  // Đăng nhập xong app về trang chủ → có màn đang chờ (vd chi tiết sản phẩm) thì mở lại
  useFocusEffect(
    useCallback(() => {
      if (status !== "authenticated") return;
      const href = takePendingRedirect();
      if (href) router.push(href);
    }, [status]),
  );

  const categories = useCategoryOptions();
  const warehouse = useShopLocationStore((s) => s.warehouse);
  const query = useProducts({
    categoryId: categoryId === ALL ? undefined : categoryId,
    tryonSlot: group !== ALL && categoryId === ALL ? group : undefined,
    warehouseId: warehouse?.id,
  });

  const chips = [
    { value: ALL, label: "Tất cả" },
    ...(categories.data ?? []).filter((c) => c.tryonSlot === group),
  ];

  const toTop = () =>
    listRef.current?.scrollToOffset({ offset: 0, animated: false }); // danh sách mới → về đầu
  const onChangeGroup = (g) => {
    setGroup(g);
    setCategoryId(ALL);
    toTop();
  };
  const onChangeCategory = (id) => {
    setCategoryId(id);
    toTop();
  };
  const title =
    categoryId !== ALL
      ? chips.find((c) => c.value === categoryId)?.label
      : group !== ALL
        ? GROUPS.find((g) => g.value === group).label
        : "Dành cho bạn";

  const header = (
    <View style={styles.listHeader}>
      {group === ALL ? (
        <>
          <HomeHero />
          <TrustStrip />
        </>
      ) : null}
      {/* BE xếp món Nổi bật lên trước → không ghi "Mới lên sàn" */}
      <View style={styles.titleRow}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {query.data ? (
          <Text style={styles.count}>{query.data.total} món</Text>
        ) : null}
        <Pressable
          onPress={() => router.push("/search")}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.filter, pressed && styles.pressed]}
        >
          <Ionicons name="options-outline" size={16} color={colors.primary} />
          <Text style={styles.filterText}>Lọc</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <Screen edges={["top"]} padded={false} header={<ShopHeader />}>
      {/* Lọc theo điểm ký gửi: đặt trên cùng, luôn thấy (không cuộn mất như phần đầu danh sách) */}
      <WarehouseFilterBar onChange={toTop} />
      <GroupTabs options={GROUPS} value={group} onChange={onChangeGroup} />
      {group !== ALL ? (
        <CategoryStrip
          key={group}
          options={chips}
          value={categoryId}
          allValue={ALL}
          onChange={onChangeCategory}
        />
      ) : null}
      <ProductGrid
        query={query}
        listRef={listRef}
        header={header}
        onPressItem={(p) => router.push(`/products/${p.id}`)}
        empty={
          <EmptyState
            icon="bag-handle-outline"
            title={
              categoryId === ALL && group === ALL
                ? warehouse
                  ? "Điểm này chưa có món nào lên sàn"
                  : "Chưa có món nào lên sàn"
                : "Danh mục này chưa có món nào"
            }
            description={
              warehouse
                ? `Đang chỉ xem món ở ${warehouse.name}. Thử chọn "Tất cả điểm ký gửi" để xem thêm.`
                : "ReHome nhận hàng mới mỗi ngày, quay lại sau nhé."
            }
          />
        }
      />
    </Screen>
  );
}

// Ô tìm kiếm "giả": bấm là sang màn tìm kiếm (bàn phím mở sẵn ở đó)
function ShopHeader() {
  return (
    <View style={styles.header}>
      <Image
        source={logo}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="ReHome"
      />

      <Pressable
        onPress={() => router.push("/search")}
        accessibilityRole="search"
        style={({ pressed }) => [styles.search, pressed && styles.pressed]}
      >
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <Text style={styles.searchText} numberOfLines={1}>
          Tìm quần áo…
        </Text>
      </Pressable>
      <CartButton />
      <BellButton />
      <ChatButton />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm, // thêm nút Tin nhắn → khít lại để ô tìm kiếm còn đủ rộng trên máy 360dp
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  logo: { width: 32, height: 32 }, // ghi rõ cả 2 chiều: ảnh require() mặc định lấy kích thước gốc
  search: {
    flex: 1,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.background,
  },
  searchText: { ...textStyles.body, color: colors.textSecondary, flex: 1 },
  pressed: { opacity: 0.7 },
  listHeader: { gap: spacing.md, marginBottom: spacing.md },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  filter: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  filterText: { ...textStyles.body, color: colors.primary },
  count: { ...textStyles.caption, color: colors.textSecondary },
  sectionTitle: { flex: 1, ...textStyles.heading, color: colors.text },
});
