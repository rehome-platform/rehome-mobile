import Svg, { Path } from "react-native-svg";

// Biểu tượng quần áo vẽ bằng SVG: Ionicons (và các bộ icon miễn phí khác) không có quần, váy đầm.
// Nét viền, đầu tròn, độ dày tương đương Ionicons "-outline" để đứng cạnh nhau không lệch kiểu.
// Khung 24×24; vẽ cả 3 (áo, quần, váy đầm) cùng một tay cho đồng bộ
const PATHS = {
  // Áo thun: vai, tay ngắn, cổ tròn
  shirt: [
    "M8.5 3 4 5.5 2.5 9.5 6 11l1-1.5V21h10V9.5l1 1.5 3.5-1.5L20 5.5 15.5 3c-.6 1.5-1.9 2.4-3.5 2.4S9.1 4.5 8.5 3z",
  ],
  // Áo khoác: thân dài, tay dài, vạt mở giữa
  jacket: [
    "M8.5 3 4.5 5 2.5 17l3.5.8L7 12v9h10v-9l1 5.8 3.5-.8L19.5 5 15.5 3 12 7z",
    "M12 7v14",
  ],
  // Chân váy: cạp + thân xoè
  skirt: ["M8 4h8l4 16H4L8 4z", "M7.2 7.5h9.6", "M10.5 7.5 9 20", "M13.5 7.5 15 20"],
  // Quần short: cạp + hai ống ngắn
  shorts: ["M5.5 5h13L21 17h-7.5L12 11l-1.5 6H3L5.5 5z", "M5 8h14"],
  // Quần dài: cạp + hai ống
  pants: ["M6 3h12l1 18h-5l-2-10-2 10H5L6 3z", "M6 6.5h12"],
  // Đầm: dây vai, thân trên, eo, chân váy xoè
  dress: [
    "M9 2v3.2L7.5 10 4 21h16l-3.5-11L15 5.2V2",
    "M9 5.2c1.8 1.4 4.2 1.4 6 0",
    "M7.5 10h9",
  ],
};

export function ClothingIcon({ name, size = 24, color }) {
  const paths = PATHS[name];
  if (!paths) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {paths.map((d) => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}
