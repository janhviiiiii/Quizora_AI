// Forgot password: email -> reset link -> new password on /reset-password.
// The link opens in the browser (also from a phone), so it works without
// custom email templates on Android, iOS and web.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Field, PrimaryButton } from "@/components/auth-ui";
import AuthScreen from "@/components/auth/auth-screen";
import { colors } from "@/lib/colors";
import { authService } from "@/services/auth.service";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Supabase allows one reset email per address every 60 seconds.
const RESEND_SECONDS = 60;

export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();

  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [sentTo, setSentTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const busy = useRef(false);

  const trimmedEmail = email.trim();

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const sendLink = async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      if (!emailPattern.test(trimmedEmail)) {
        throw new Error("Enter a valid email address, like name@example.com.");
      }
      await authService.sendPasswordReset(trimmedEmail);
      setSentTo(trimmedEmail);
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const sent = sentTo !== "" && sentTo === trimmedEmail;

  return (
    <AuthScreen
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a link to choose a new password."
      footerText="Remembered it?"
      footerLinkText="Back to log in"
      footerHref="/login"
    >
      <Field
        label="Email"
        icon="mail-outline"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setError("");
        }}
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="send"
        submitBehavior="submit"
        onSubmitEditing={sent ? undefined : sendLink}
      />

      {sent ? (
        <View style={styles.success}>
          <Text style={styles.successText}>
            If an account exists for {sentTo}, we&apos;ve emailed it a reset link. Open the email and tap
            &quot;Reset password&quot; to choose a new password, then log in here with it.
          </Text>
          <Text style={styles.hint}>Can&apos;t find it? Check your spam folder. The link works once.</Text>
        </View>
      ) : null}

      {error !== "" && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      )}

      {sent ? (
        <Pressable
          onPress={sendLink}
          disabled={resendIn > 0 || loading}
          accessibilityRole="button"
          style={styles.resend}
        >
          <Text style={[styles.resendText, (resendIn > 0 || loading) && { opacity: 0.5 }]}>
            {loading ? "Sending…" : resendIn > 0 ? `Resend link in ${resendIn}s` : "Resend link"}
          </Text>
        </Pressable>
      ) : (
        <PrimaryButton
          title={loading ? "Sending link…" : "Send reset link"}
          onPress={sendLink}
          loading={loading}
        />
      )}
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
    marginTop: 8,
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
  resend: {
    alignSelf: "center",
    paddingVertical: 6,
  },
  resendText: {
    color: colors.primary,
    fontWeight: "700",
  },
});
