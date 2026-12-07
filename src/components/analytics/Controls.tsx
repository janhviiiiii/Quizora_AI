// Compact analytics controls: segmented tabs and a modal dropdown.
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";

export function SegmentedTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon: keyof typeof Ionicons.glyphMap }[];
  onChange: (value: T) => void;
}) {
  // Phones: tabs fill the row and share it equally so they never run past
  // the screen edge; very narrow screens drop the icons to keep labels whole.
  const { width } = useWindowDimensions();
  const compact = width < 600;
  const showIcons = width >= 480;

  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        padding: 5,
        gap: 5,
        borderRadius: 14,
        backgroundColor: "#171717",
        borderWidth: 1,
        borderColor: "#292929",
        alignSelf: compact ? "stretch" : "flex-start",
        maxWidth: "100%",
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingHorizontal: compact ? 10 : 14,
              paddingVertical: 9,
              minHeight: 40,
              borderRadius: 10,
              backgroundColor: active ? "#2A203B" : "transparent",
              borderWidth: 1,
              borderColor: active ? "#B69AFF66" : "transparent",
              flexGrow: compact ? 1 : 0,
              flexShrink: 1,
              flexBasis: compact ? 0 : "auto",
              minWidth: 0,
            }}
          >
            {showIcons ? (
              <Ionicons name={o.icon} size={15} color={active ? "#B69AFF" : "#AAAAAA"} />
            ) : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                flexShrink: 1,
                color: active ? "#FFFFFF" : "#AAAAAA",
                fontWeight: active ? "800" : "600",
                fontSize: 13,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type SelectOption = { value: string; label: string; hint?: string };

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = "Select",
  disabled = false,
}: {
  label: string;
  value: string | null;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

  return (
    <View style={{ flexGrow: 1, flexBasis: 200, minWidth: 180, gap: 6 }}>
      <Text style={{ color: "#AAAAAA", fontSize: 12, fontWeight: "700" }}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled || options.length === 0}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        style={({ pressed }) => ({
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: "#292929",
          backgroundColor: "#171717",
          opacity: disabled || options.length === 0 ? 0.5 : pressed ? 0.85 : 1,
        })}
      >
        <Text style={{ flex: 1, color: current ? "#FFFFFF" : "#777777", fontWeight: "600" }} numberOfLines={1}>
          {current?.label ?? (options.length === 0 ? "None available" : placeholder)}
        </Text>
        <Ionicons name="chevron-down" size={16} color="#AAAAAA" />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 20 }}
        >
          <Pressable
            style={{
              width: "100%",
              maxWidth: 420,
              maxHeight: "75%",
              backgroundColor: "#171717",
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "#292929",
              padding: 8,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 15, padding: 10 }}>{label}</Text>
            <ScrollView>
              {options.map((o) => {
                const active = o.value === value;
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      padding: 12,
                      borderRadius: 10,
                      backgroundColor: active ? "#2A203B" : pressed ? "#222222" : "transparent",
                    })}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: "#FFFFFF", fontWeight: active ? "800" : "600" }} numberOfLines={2}>
                        {o.label}
                      </Text>
                      {o.hint ? (
                        <Text style={{ color: "#888888", fontSize: 12 }} numberOfLines={1}>
                          {o.hint}
                        </Text>
                      ) : null}
                    </View>
                    {active ? <Ionicons name="checkmark" size={18} color="#B69AFF" /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
