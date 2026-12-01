import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SearchBar } from "@/components/ui/SearchBar";
import { matchesSearch } from "@/utils/search";
import { Redirect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, textStyles } from "@/theme";
import { Screen } from "@/components/ui/Screen";
import { AppHeader } from "@/components/ui/AppHeader";
import { BellButton } from "@/features/notifications/components/BellButton";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { useAuthStore } from "@/stores/authStore";
import { useConversations } from "../hooks/useChat";
import { ConversationRow } from "../components/ConversationRow";

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/account");

// CH-01 · Tin nhắn. viewer="org": OM-01 — là một tab (không nút quay lại), phòng chat ở /org/my-messages/<id>
export default function ConversationListScreen({ viewer = "member" }) {
  const isOrg = viewer === "org";
  const isAuthed = useAuthStore((s) => s.status === "authenticated");
  const query = useConversations({ poll: true });
  const [keyword, setKeyword] = useState("");

  if (!isAuthed) return <Redirect href="/login" />;

  const all = query.data ?? [];
  // Ô tìm luôn có (cả tổ chức lẫn Member, như Zalo / Messenger): lọc trên máy theo tên người nhắn + tin cuối
  const list = all.filter((c) =>
    matchesSearch(keyword, c.counterpart?.displayName, c.lastMessage?.content),
  );

  let empty;
  if (keyword && all.length) {
    empty = (
      <Text style={styles.noResult}>
        Không có hội thoại nào khớp “{keyword.trim()}”.
      </Text>
    );
  } else if (query.isPending) {
    empty = <ActivityIndicator style={styles.loading} color={colors.primary} />;
  } else if (query.isError) {
    empty = (
      <ErrorBox message={query.error.message}>
        <Button
          title="Thử lại"
          variant="secondary"
          onPress={() => query.refetch()}
        />
      </ErrorBox>
    );
  } else {
    empty = (
      <EmptyState
        icon="chatbubbles-outline"
        title="Chưa có tin nhắn nào"
        description={
          isOrg
            ? "Hội thoại chỉ mở khi Member bấm Nhắn tin ở trang tổ chức của bạn."
            : undefined
        }
      />
    );
  }

  return (
    <Screen
      header={
        <AppHeader
          title="Tin nhắn"
          onBack={isOrg ? undefined : goBack}
          // Tổ chức: Tin nhắn là một tab → có chuông như các tab khác. Member mở từ icon nên chỉ có nút quay lại
          right={isOrg ? <BellButton href="/org/notifications" /> : undefined}
        />
      }
      edges={isOrg ? ["top"] : undefined}
      padded={false}
    >
      <View style={styles.searchWrap}>
        <SearchBar
          value={keyword}
          onChangeText={setKeyword}
          placeholder={
            isOrg
              ? "Tìm tên, nội dung…"
              : "Tìm tin nhắn…"
          }
        />
      </View>
      <FlatList
        data={list}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => (
          <ConversationRow
            conv={item}
            viewer={viewer}
            onPress={() =>
              router.push(
                isOrg ? `/org/my-messages/${item.id}` : `/messages/${item.id}`,
              )
            }
          />
        )}
        ListEmptyComponent={empty}
        ListFooterComponent={
          list.length && !keyword ? (
            <View style={styles.note}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={colors.textSecondary}
              />
              <Text style={styles.noteText}>
                {isOrg
                  ? "Tổ chức không tự nhắn trước. Hội thoại mở khi Member bấm Nhắn tin."
                  : "Muốn nhắn tổ chức mới? Vào trang tổ chức rồi bấm Nhắn tin."}
              </Text>
            </View>
          ) : null
        }
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={query.refetch}
            colors={[colors.primary]}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  list: { flexGrow: 1 },
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral,
  },
  noResult: {
    padding: spacing.xl,
    textAlign: "center",
    ...textStyles.body,
    color: colors.textSecondary,
  },
  note: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xs,
    padding: spacing.lg,
  },
  noteText: {
    flexShrink: 1,
    ...textStyles.caption,
    color: colors.textSecondary,
  },
});
