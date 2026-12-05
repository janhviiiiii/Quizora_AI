// Manual refresh button with its own loading state.
import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity } from "react-native";

import { styles } from "@/features/teacher/generate.styles";

export default function RefreshButton({
  onRefresh,
}: {
  onRefresh: () => Promise<unknown>;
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
      style={[styles.secondaryButton, refreshing && styles.disabledButton]}
      disabled={refreshing}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel="Refresh"
    >
      {refreshing ? (
        <ActivityIndicator size="small" color="#B69AFF" />
      ) : (
        <Ionicons name="refresh" size={16} color="#B69AFF" />
      )}
      <Text style={styles.secondaryButtonText}>Refresh</Text>
    </TouchableOpacity>
  );
}
