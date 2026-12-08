// Minimal single-series vertical bar chart (no chart library).
// Hover (web) or tap (mobile) a bar to read its exact value.
import { useEffect, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";

export type BarDatum = {
  key: string;
  label: string; // axis label under the bar
  value: number;
  detail: string; // shown in the readout when the bar is selected
};

function Bar({
  ratio,
  active,
  color,
}: {
  ratio: number;
  active: boolean;
  color: string;
}) {
  const target = Math.max(ratio * 100, ratio > 0 ? 2 : 0);
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // Height is a layout prop, so the native driver cannot animate it.
    Animated.timing(grow, { toValue: target, duration: 500, useNativeDriver: false }).start();
  }, [grow, target]);

  return (
    <View style={{ flex: 1, justifyContent: "flex-end", height: "100%" }}>
      <Animated.View
        style={{
          height: grow.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] }),
          backgroundColor: color,
          opacity: active ? 1 : 0.78,
          borderTopLeftRadius: 4,
          borderTopRightRadius: 4,
        }}
      />
    </View>
  );
}

export default function BarChart({
  data,
  max,
  height = 160,
  color = "#B69AFF",
  emptyHint,
  defaultDetail,
}: {
  data: BarDatum[];
  max?: number;
  height?: number;
  color?: string;
  emptyHint: string;
  defaultDetail: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  const current = data.find((d) => d.key === selected);

  if (data.length === 0) {
    return (
      <Text style={{ color: "#AAAAAA", fontSize: 13, paddingVertical: 24, textAlign: "center" }}>
        {emptyHint}
      </Text>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <Text
        style={{ color: current ? "#FFFFFF" : "#AAAAAA", fontSize: 13, minHeight: 18 }}
        numberOfLines={1}
      >
        {current ? current.detail : defaultDetail}
      </Text>

      <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
        {/* recessive baseline grid: 0/50/100% of max */}
        {[0, 0.5, 1].map((g) => (
          <View
            key={g}
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: `${g * 100}%`,
              height: 1,
              backgroundColor: g === 0 ? "#3A3A3A" : "#232323",
            }}
          />
        ))}
        {data.map((d) => (
          <Pressable
            key={d.key}
            onPress={() => setSelected((prev) => (prev === d.key ? null : d.key))}
            onHoverIn={() => setSelected(d.key)}
            onHoverOut={() => setSelected((prev) => (prev === d.key ? null : prev))}
            accessibilityRole="button"
            accessibilityLabel={d.detail}
            style={{ flex: 1, height: "100%", paddingHorizontal: 3 }}
          >
            <Bar ratio={top > 0 ? d.value / top : 0} active={selected === d.key} color={color} />
          </Pressable>
        ))}
      </View>

      <View style={{ flexDirection: "row", gap: 2 }}>
        {data.map((d) => (
          <Text
            key={d.key}
            numberOfLines={1}
            style={{
              flex: 1,
              textAlign: "center",
              color: selected === d.key ? "#FFFFFF" : "#8A8A8A",
              fontSize: 11,
            }}
          >
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
