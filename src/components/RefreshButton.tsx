// Manual refresh button with its own loading state.
import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import { styles } from "@/features/teacher/generate.styles";

export default function RefreshButton({
  onRefresh,
  iconOnly = false,
}: {
  onRefresh: () => Promise<unknown>;
  /** Square icon button for narrow headers. */
  iconOnly?: boolean;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const busyRef = useRef(false);

  const handlePress = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      busyRef.current = false;
      setRefreshing(false);
    }
  };

  return (
    <TouchableOpacity
      style={[
        styles.secondaryButton,
        iconOnly && { width: 44, height: 44, paddingHorizontal: 0, paddingVertical: 0 },
        refreshing && styles.disabledButton,
      ]}
      disabled={refreshing}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Refresh"
    >
      {/* Fixed-size slot: the spinner is larger than the icon, and swapping
          them must not resize the button or reflow the header. */}
      <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
        {refreshing ? (
          <ActivityIndicator size="small" color="#B69AFF" style={{ transform: [{ scale: 0.8 }] }} />
        ) : (
          <Ionicons name="refresh" size={16} color="#B69AFF" />
        )}
      </View>
      {iconOnly ? null : <Text style={styles.secondaryButtonText}>Refresh</Text>}
    </TouchableOpacity>
  );
}
