// Six-box room code input. A single real TextInput sits invisibly on top of
// the boxes, so typing, pasting, the numeric keypad and accessibility all
// behave like a normal field; the boxes only display its value.
import { useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";

const LENGTH = 6;

export default function RoomCodeInput({
  value,
  onChange,
  onSubmit,
  error = false,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  error?: boolean;
  disabled?: boolean;
}) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, LENGTH - 1);

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessible={false}
      style={{ position: "relative" }}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        {Array.from({ length: LENGTH }, (_, i) => {
          const char = value[i] ?? "";
          const isActive = focused && i === active;
          return (
            <View
              key={i}
              style={{
                flex: 1,
                minWidth: 0,
                aspectRatio: 0.86,
                maxHeight: 64,
                borderRadius: 12,
                borderWidth: isActive ? 2 : 1,
                borderColor: error ? "#F87171" : isActive ? "#B69AFF" : char ? "#5B4A86" : "#2E2840",
                backgroundColor: char ? "#211A33" : "#120F1A",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: 22,
                  fontWeight: "800",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {char}
              </Text>
            </View>
          );
        })}
      </View>

      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, LENGTH))}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={!disabled}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={LENGTH}
        returnKeyType="go"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        caretHidden
        accessibilityLabel="6-digit room code"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          opacity: 0,
          color: "transparent",
          // Keep the invisible field clickable on web.
          ...(Platform.OS === "web" ? { cursor: "text" } : null),
        }}
      />
    </Pressable>
  );
}
