// Shared account settings (teacher Settings + student Profile):
// profile summary, display-name editing, password change and confirmed log out.
import { Ionicons } from "@expo/vector-icons";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import { useAuth } from "@/context/auth";
import { usePalette } from "@/lib/colors";
import { confirmAction } from "@/lib/confirm";

type Status = { kind: "ok" | "error"; text: string } | null;
type Palette = ReturnType<typeof usePalette>;

export type AccountRole = "teacher" | "student";

const ROLE_COPY: Record<AccountRole, { fallback: string; badge: string; nameHint: string }> = {
  teacher: {
    fallback: "Teacher",
    badge: "TEACHER ACCOUNT",
    nameHint: "Shown to students in classrooms and live quizzes.",
  },
  student: {
    fallback: "Student",
    badge: "STUDENT ACCOUNT",
    nameHint: "Shown to your teachers in classrooms and on live quiz leaderboards.",
  },
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const cardStyle = (c: Palette) =>
  ({
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 18,
    padding: 20,
    gap: 14,
  }) as const;

const inputStyle = (c: Palette) =>
  ({
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    color: c.text,
    paddingHorizontal: 14,
    fontSize: 15,
  }) as const;

function Section({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: ReactNode;
}) {
  const c = usePalette();
  return (
    <View style={cardStyle(c)}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 9,
            backgroundColor: c.primarySoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name={icon} size={17} color={c.primary} />
        </View>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "800" }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function StatusLine({ status }: { status: Status }) {
  const c = usePalette();
  if (!status) return null;
  const color = status.kind === "ok" ? c.success : c.danger;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons
        name={status.kind === "ok" ? "checkmark-circle-outline" : "alert-circle-outline"}
        size={16}
        color={color}
      />
      <Text style={{ color, flexShrink: 1 }}>{status.text}</Text>
    </View>
  );
}

function SaveButton({
  label,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      style={({ pressed }) => ({
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 44,
        paddingHorizontal: 18,
        borderRadius: 12,
        backgroundColor: c.primary,
        opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
      })}
    >
      {busy ? <ActivityIndicator size="small" color="#17121F" /> : null}
      <Text style={{ color: "#17121F", fontWeight: "800" }}>{label}</Text>
    </Pressable>
  );
}

function Label({ text }: { text: string }) {
  const c = usePalette();
  return <Text style={{ color: c.muted, fontSize: 13, fontWeight: "600" }}>{text}</Text>;
}

export default function AccountSettings({
  role,
  title,
  subtitle,
}: {
  role: AccountRole;
  title: string;
  subtitle: string;
}) {
  const c = usePalette();
  const { user, logout, updateFullName, changePassword } = useAuth();
  const copy = ROLE_COPY[role];
  const name = user?.fullname?.trim() || copy.fallback;

  const [nameDraft, setNameDraft] = useState(name);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameStatus, setNameStatus] = useState<Status>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwStatus, setPwStatus] = useState<Status>(null);

  const nameChanged = nameDraft.trim().replace(/\s+/g, " ") !== name;

  const saveName = async () => {
    if (nameBusy || !nameChanged) return;
    setNameBusy(true);
    setNameStatus(null);
    try {
      await updateFullName(nameDraft);
      setNameStatus({ kind: "ok", text: "Name updated." });
    } catch (err) {
      setNameStatus({ kind: "error", text: err instanceof Error ? err.message : "Unable to update your name." });
    } finally {
      setNameBusy(false);
    }
  };

  const savePassword = async () => {
    if (pwBusy) return;
    if (!currentPw || !newPw) {
      setPwStatus({ kind: "error", text: "Enter your current and new password." });
      return;
    }
    if (newPw !== confirmPw) {
      setPwStatus({ kind: "error", text: "New passwords do not match." });
      return;
    }
    setPwBusy(true);
    setPwStatus(null);
    try {
      await changePassword(currentPw, newPw);
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setPwStatus({ kind: "ok", text: "Password changed." });
    } catch (err) {
      setPwStatus({ kind: "error", text: err instanceof Error ? err.message : "Unable to change your password." });
    } finally {
      setPwBusy(false);
    }
  };

  const onLogout = async () => {
    const ok = await confirmAction("Log out", "Do you want to log out of Quizora AI?", "Log out");
    if (ok) void logout();
  };

  const card = cardStyle(c);
  const input = inputStyle(c);

  return (
    <View style={{ width: "100%", maxWidth: 640, alignSelf: "center", gap: 18 }}>
      <View style={{ gap: 4 }}>
        <Text style={{ color: c.text, fontSize: 24, fontWeight: "900" }}>{title}</Text>
        <Text style={{ color: c.muted }}>{subtitle}</Text>
      </View>

      {/* Profile summary */}
      <View style={[card, { flexDirection: "row", alignItems: "center", gap: 14 }]}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            backgroundColor: c.primarySoft,
            borderWidth: 1,
            borderColor: `${c.primary}66`,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "900" }}>{initials(name)}</Text>
        </View>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "800" }} numberOfLines={1}>
            {name}
          </Text>
          <Text style={{ color: c.muted }} numberOfLines={1}>
            {user?.email}
          </Text>
          <Text style={{ color: c.primary, fontSize: 12, fontWeight: "800" }}>{copy.badge}</Text>
        </View>
      </View>

      {/* Display name */}
      <Section icon="person-outline" title="Display name">
        <Label text={copy.nameHint} />
        <TextInput
          value={nameDraft}
          onChangeText={(t) => {
            setNameDraft(t);
            setNameStatus(null);
          }}
          maxLength={80}
          placeholder="Your full name"
          placeholderTextColor="#777777"
          autoCapitalize="words"
          style={input}
        />
        <StatusLine status={nameStatus} />
        <SaveButton label="Save name" busy={nameBusy} disabled={!nameChanged} onPress={() => void saveName()} />
      </Section>

      {/* Password */}
      <Section icon="lock-closed-outline" title="Change password">
        <Label text="Current password" />
        <TextInput value={currentPw} onChangeText={setCurrentPw} secureTextEntry={!showPw} autoCapitalize="none" autoComplete="current-password" style={input} />
        <Label text="New password" />
        <TextInput value={newPw} onChangeText={setNewPw} secureTextEntry={!showPw} autoCapitalize="none" autoComplete="new-password" style={input} />
        <Label text="Confirm new password" />
        <TextInput value={confirmPw} onChangeText={setConfirmPw} secureTextEntry={!showPw} autoCapitalize="none" autoComplete="new-password" style={input} />
        <Text style={{ color: "#777777", fontSize: 12 }}>
          At least 8 characters with an uppercase letter, a lowercase letter and a special character.
        </Text>
        <Pressable
          onPress={() => setShowPw((v) => !v)}
          accessibilityRole="button"
          style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
        >
          <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={16} color={c.muted} />
          <Text style={{ color: c.muted, fontSize: 13 }}>{showPw ? "Hide passwords" : "Show passwords"}</Text>
        </Pressable>
        <StatusLine status={pwStatus} />
        <SaveButton
          label="Update password"
          busy={pwBusy}
          disabled={!currentPw || !newPw || !confirmPw}
          onPress={() => void savePassword()}
        />
      </Section>

      <Pressable
        onPress={() => void onLogout()}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          minHeight: 48,
          borderRadius: 13,
          borderWidth: 1,
          borderColor: "#5A2A2A",
          backgroundColor: c.dangerBg,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Ionicons name="log-out-outline" size={18} color={c.danger} />
        <Text style={{ color: c.danger, fontWeight: "800" }}>Log out</Text>
      </Pressable>
    </View>
  );
}
