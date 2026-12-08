import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius, spacing, textStyles } from "@/theme";
import { formatVnd } from "@/utils/money";
import { formatRate } from "@/utils/consignment";
import { compensationBasis, degradedAmount } from "../utils/withdrawalRules";

function Line({ label, value, strong }) {
  return (
    <View style={styles.row}>
      <Text style={[strong ? styles.strong : styles.muted, styles.flex]}>
        {label}
      </Text>
      <Text style={strong ? styles.strong : styles.value}>{value}</Text>
    </View>
  );
}

// Tiền đền 100% được tính thế nào: Giá bán − Hoa hồng = Tiền đền 100%. Không đủ số để tách thì chỉ hiện dòng cuối
export function CompensationBasis({ c }) {
  const basis = compensationBasis(c);
  return (
    <View style={styles.basis}>
      {basis ? (
        <>
          <Line label="Giá bán của món" value={formatVnd(basis.price)} />
          <Line
            label={`Hoa hồng${c.productTerm ? ` kỳ ${c.productTerm}` : ""} · ${formatRate(basis.rate)}`}
            value={`− ${formatVnd(basis.price * basis.rate)}`}
          />
          <View style={styles.divider} />
        </>
      ) : null}
      <Line
        strong
        label="Tiền đền 100%"
        value={formatVnd(c.compensationAmount)}
      />
      <Text style={styles.caption}>
        Đúng số tiền bạn lẽ ra nhận nếu món bán được.
      </Text>
    </View>
  );
}

function Tile({ title, amount, sub }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileTitle}>{title}</Text>
      <Text style={styles.tileAmount}>{formatVnd(amount)}</Text>
      <Text style={styles.caption}>{sub}</Text>
    </View>
  );
}

// So sánh nhanh 2 cách đền (chỉ hiển thị, không chọn ở đây — chọn ở màn ca hỏng)
export function CompensationSummary({ c }) {
  if (!c?.compensationAmount) return null;
  const rate = c.degradedCompensationRate;
  return (
    <View style={styles.wrap}>
      <CompensationBasis c={c} />
      <View style={styles.tiles}>
        <Tile
          title="Nhận tiền đền"
          amount={degradedAmount(c, true)}
          sub="100% vào ví · món thuộc về ReHome"
        />
        {rate != null ? (
          <Tile
            title="Nhận lại hàng"
            amount={degradedAmount(c, false)}
            sub={`${formatRate(rate)} vào ví · bạn lấy lại món`}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  flex: { flex: 1 },
  basis: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  muted: { ...textStyles.body, color: colors.textSecondary },
  value: { ...textStyles.body, color: colors.text },
  strong: {
    ...textStyles.body,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  caption: { ...textStyles.caption, color: colors.textSecondary },
  divider: {
    height: 1,
    marginVertical: spacing.xs,
    backgroundColor: colors.neutral,
  },
  tiles: { flexDirection: "row", gap: spacing.sm },
  tile: {
    flex: 1,
    gap: 2,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  tileTitle: { ...textStyles.caption, color: colors.textSecondary },
  tileAmount: {
    ...textStyles.heading,
    fontFamily: fonts.bold,
    color: colors.primary,
  },
});
