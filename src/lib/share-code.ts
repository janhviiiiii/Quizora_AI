import { Platform, Share } from "react-native";

// Web: copy to clipboard. Android/iOS: open the share sheet (it includes "Copy"),
// avoiding an extra clipboard dependency.
export async function shareClassroomCode(
  code: string,
  classroomName: string,
): Promise<"copied" | "shared" | "failed"> {
  try {
    if (Platform.OS === "web") {
      await navigator.clipboard.writeText(code);
      return "copied";
    }

    await Share.share({
      message: `Join "${classroomName}" on Quizora AI with classroom code: ${code}`,
    });
    return "shared";
  } catch {
    return "failed";
  }
}

export async function shareRoomCode(
  code: string,
  quizTitle: string,
): Promise<"copied" | "shared" | "failed"> {
  try {
    if (Platform.OS === "web") {
      await navigator.clipboard.writeText(code);
      return "copied";
    }

    await Share.share({
      message: `Join the live quiz "${quizTitle}" on Quizora AI with room code: ${code}`,
    });
    return "shared";
  } catch {
    return "failed";
  }
}

export const shareCodeLabel = Platform.OS === "web" ? "Copy Code" : "Share Code";

// Share any short text: native share sheet on Android/iOS; on web the browser
// share sheet when available, otherwise copy to the clipboard.
export async function shareText(message: string): Promise<"copied" | "shared" | "failed"> {
  try {
    if (Platform.OS === "web") {
      if (typeof navigator.share === "function") {
        await navigator.share({ text: message });
        return "shared";
      }
      await navigator.clipboard.writeText(message);
      return "copied";
    }
    await Share.share({ message });
    return "shared";
  } catch {
    return "failed";
  }
}
