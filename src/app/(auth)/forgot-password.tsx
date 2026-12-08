// Forgot password: email -> one-time code -> new password.
// Code-based (no deep links), so it works the same on Android, iOS and web.
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ComponentRef } from "react";
import { useEffect, useRef, useState } from "react";
import type { TextInput } from "react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Field, PrimaryButton } from "@/components/auth-ui";
import AuthScreen from "@/components/auth/auth-screen";
import { colors } from "@/lib/colors";
import { authService } from "@/services/auth.service";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Supabase allows one reset email per address every 60 seconds.
const RESEND_SECONDS = 60;

type Step = "email" | "code" | "done";

export default function ForgotPassword() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const busy = useRef(false);

  const codeInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmInput = useRef<ComponentRef<typeof TextInput>>(null);

  const trimmedEmail = email.trim();

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const run = async (task: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      if (!emailPattern.test(trimmedEmail)) {
        throw new Error("Enter a valid email address, like name@example.com.");
      }
      await authService.sendPasswordReset(trimmedEmail);
      setStep("code");
      setResendIn(RESEND_SECONDS);
      setInfo(`If an account exists for ${trimmedEmail}, we've emailed it a reset code.`);
      setTimeout(() => codeInput.current?.focus(), 50);
    });

  const resetPassword = () =>
    run(async () => {
      if (!code.trim()) throw new Error("Enter the code from the email.");
      if (password !== confirm) throw new Error("Passwords do not match.");
      await authService.resetPasswordWithCode(trimmedEmail, code, password);
      setStep("done");
      setInfo("");
    });

  if (step === "done") {
    return (
      <AuthScreen
        title="Password updated"
        subtitle="You can now log in with your new password."
        footerText="Need an account?"
        footerLinkText="Sign up"
        footerHref="/signup"
      >
        <View style={styles.success}>
          <Text style={styles.successText}>
            Your password has been reset and you have been signed out of other devices.
          </Text>
        </View>
        <PrimaryButton title="Back to log in" onPress={() => router.replace("/login" as never)} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Reset your password"
      subtitle={
        step === "email"
          ? "Enter your account email and we'll send you a reset code."
          : "Enter the code from the email and choose a new password."
      }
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
          if (step === "code") {
            // A different address needs a new code.
            setStep("email");
            setInfo("");
            setCode("");
          }
        }}
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType={step === "email" ? "send" : "next"}
        submitBehavior="submit"
        onSubmitEditing={step === "email" ? sendCode : () => codeInput.current?.focus()}
      />

      {step === "code" ? (
        <>
          {info !== "" && <Text style={styles.info}>{info}</Text>}

          <Field
            label="Reset code"
            icon="key-outline"
            value={code}
            onChangeText={(value) => {
              setCode(value.replace(/[^\d]/g, "").slice(0, 10));
              setError("");
            }}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            inputRef={codeInput}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordInput.current?.focus()}
          />

          <Field
            label="New password"
            icon="lock-closed-outline"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setError("");
            }}
            autoComplete="new-password"
            inputRef={passwordInput}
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
            onSubmitEditing={resetPassword}
            secure
          />

          <Text style={styles.hint}>
            At least 8 characters with an uppercase letter, a lowercase letter and a special character.
          </Text>
        </>
      ) : null}

      {error !== "" && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      )}

      {step === "email" ? (
        <PrimaryButton
          title={loading ? "Sending code…" : "Send reset code"}
          onPress={sendCode}
          loading={loading}
        />
      ) : (
        <>
          <PrimaryButton
            title={loading ? "Updating password…" : "Reset password"}
            onPress={resetPassword}
            loading={loading}
          />
          <Pressable
            onPress={sendCode}
            disabled={resendIn > 0 || loading}
            accessibilityRole="button"
            style={styles.resend}
          >
            <Text style={[styles.resendText, (resendIn > 0 || loading) && { opacity: 0.5 }]}>
              {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
            </Text>
          </Pressable>
        </>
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
  info: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  hint: {
    color: "#777777",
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
  resend: {
    alignSelf: "center",
    paddingVertical: 6,
  },
  resendText: {
    color: colors.primary,
    fontWeight: "700",
  },
});
