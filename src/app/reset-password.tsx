// Opened from the "Reset password" link in the email (in the browser, also on
// a phone). Supabase appends a one-time session to the address (#access_token=…
// &type=recovery), which is used once to set the new password.
import { useRouter } from "expo-router";
import type { ComponentRef } from "react";
import { useEffect, useRef, useState } from "react";
import type { TextInput } from "react-native";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Field, PrimaryButton } from "@/components/auth-ui";
import AuthScreen from "@/components/auth/auth-screen";
import { colors } from "@/lib/colors";
import { authService } from "@/services/auth.service";

type ResetLink = { accessToken: string; refreshToken: string } | { error: string };

function readResetLink(): ResetLink {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    return { error: "Open the reset link from the email to choose a new password." };
  }
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (accessToken && refreshToken && params.get("type") === "recovery") {
    return { accessToken, refreshToken };
  }
  const reason = params.get("error_description");
  return {
    error: reason
      ? `${reason.replace(/\+/g, " ")}. Request a new reset link and try again.`
      : "This reset link is invalid or has expired. Request a new one and try again.",
  };
}

export default function ResetPassword() {
  const router = useRouter();
  const [link] = useState(readResetLink);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const busy = useRef(false);
  const confirmInput = useRef<ComponentRef<typeof TextInput>>(null);

  // Keep the one-time session out of the address bar and browser history.
  useEffect(() => {
    if (Platform.OS === "web" && window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const save = async () => {
    if (busy.current || "error" in link) return;
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      if (password !== confirm) throw new Error("Passwords do not match.");
      await authService.resetPasswordWithLink(link.accessToken, link.refreshToken, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  if (done) {
    return (
      <AuthScreen
        title="Password updated"
        subtitle="Log in with your new password, on the web or in the Quizora AI app."
        footerText="Need an account?"
        footerLinkText="Sign up"
        footerHref="/signup"
      >
        <View style={styles.success}>
          <Text style={styles.successText}>
            Your password has been reset and you have been signed out of other devices.
          </Text>
        </View>
        <PrimaryButton title="Go to log in" onPress={() => router.replace("/login" as never)} />
      </AuthScreen>
    );
  }

  if ("error" in link) {
    return (
      <AuthScreen
        title="Reset link not valid"
        subtitle="Reset links work once and expire after a while."
        footerText="Remembered it?"
        footerLinkText="Back to log in"
        footerHref="/login"
      >
        <Text accessibilityRole="alert" style={styles.error}>
          {link.error}
        </Text>
        <PrimaryButton
          title="Request a new link"
          onPress={() => router.replace("/forgot-password" as never)}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Choose a new password"
      subtitle="Enter your new password twice."
      footerText="Remembered it?"
      footerLinkText="Back to log in"
      footerHref="/login"
    >
      <Field
        label="New password"
        icon="lock-closed-outline"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setError("");
        }}
        autoComplete="new-password"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmInput.current?.focus()}
        secure
      />

      <Field
        label="Confirm new password"
        icon="lock-closed-outline"
        value={confirm}
        onChangeText={(value) => {
          setConfirm(value);
          setError("");
        }}
        autoComplete="new-password"
        inputRef={confirmInput}
        returnKeyType="go"
        submitBehavior="submit"
        onSubmitEditing={save}
        secure
      />

      <Text style={styles.hint}>
        At least 8 characters with an uppercase letter, a lowercase letter and a special character.
      </Text>

      {error !== "" && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      )}

      <PrimaryButton
        title={loading ? "Saving password…" : "Save new password"}
        onPress={save}
        loading={loading}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  error: {
    backgroundColor: colors.dangerBg,
    color: colors.danger,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    lineHeight: 20,
  },
  hint: {
    color: "#9A93A8",
    fontSize: 12,
    lineHeight: 18,
  },
  success: {
    backgroundColor: "#12261A",
    borderRadius: 12,
    padding: 14,
  },
  successText: {
    color: "#4ADE80",
    fontSize: 14,
    lineHeight: 20,
  },
});
