import { Platform } from "react-native";

import { createLoginClient, supabase } from "@/lib/supabase";

// Hosted web app, where the password reset link lands. On web the current
// site is used instead, so a local test returns to localhost.
const WEB_APP_URL = process.env.EXPO_PUBLIC_WEB_URL || "https://quizoraai-app.vercel.app";

function webAppUrl() {
  return Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : WEB_APP_URL;
}

// Same rules as sign-up.
function assertStrongPassword(password: string) {
  const missing = [
    { met: [...password].length >= 8, label: "at least 8 characters" },
    { met: /\p{Lu}/u.test(password), label: "an uppercase letter" },
    { met: /\p{Ll}/u.test(password), label: "a lowercase letter" },
    { met: /[\p{P}\p{S}]/u.test(password), label: "a special character (such as ! or @)" },
  ].filter(({ met }) => !met);
  if (missing.length) {
    throw new Error(`Password needs ${missing.map(({ label }) => label).join(", ")}.`);
  }
}

function resetErrorMessage(error: { message?: string; code?: string; status?: number }) {
  if (error.status === 429 || /rate limit|after \d+ seconds/i.test(error.message ?? "")) {
    return "Too many reset emails were requested. Please wait a few minutes and try again.";
  }
  if (error.code === "same_password") {
    return "New password must be different from your old password.";
  }
  if (error.code === "weak_password") {
    return "Choose a stronger password.";
  }
  return error.message || "Unable to reset your password. Please try again.";
}

export type Role = "teacher" | "student";

export type Profile = {
  id: string;
  full_name: string;
  role: Role;
};

const roleLabels: Record<Role, string> = {
  teacher: "Teacher",
  student: "Student",
};

async function getProfile(userId: string, client = supabase): Promise<Profile> {
  const { data, error } = await client
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", userId)
    .single();

  if (error) throw error;
  if (data.role !== "teacher" && data.role !== "student") {
    throw new Error("Unable to verify your account role. Please try again.");
  }

  return data as Profile;
}

export const authService = {
  async signup(fullname: string, email: string, password: string, role: Role) {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullname.trim(),
          role,
        },
      },
    });

    if (error) throw error;

    return data;
  },

  async login(
    email: string,
    password: string,
    role: Role,
    onRoleValidated: (profile: Profile) => void,
  ) {
    const client = createLoginClient();
    let hasSession = false;

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;
      hasSession = true;

      const profile = await getProfile(data.user.id, client);
      if (profile.role !== role) {
        const actualRole = roleLabels[profile.role];
        throw new Error(
          `This account is registered as a ${actualRole}. Please select ${actualRole} to sign in.`,
        );
      }

      onRoleValidated(profile);
      const { data: saved, error: saveError } = await supabase.auth.setSession(
        data.session,
      );
      if (saveError) throw saveError;
      if (!saved.session) throw new Error("Unable to log in. Please try again.");
    } catch (error) {
      if (hasSession) {
        try {
          const { error: signOutError } = await client.auth.signOut({ scope: "local" });
          if (signOutError) throw signOutError;
        } catch {
          console.warn("Unable to revoke the temporary sign-in session.");
        }
      }
      throw error;
    } finally {
      await client.auth.dispose();
    }
  },

  async logout() {
    const { error } = await supabase.auth.signOut();

    if (error) throw error;
  },

  // Changes only the signed-in user's display name (server-validated RPC).
  async updateFullName(fullname: string): Promise<string> {
    const name = fullname.trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 80) {
      throw new Error("Name must be between 2 and 80 characters.");
    }
    const { data, error } = await supabase.rpc("update_my_full_name", { p_full_name: name });
    if (error) {
      if (error.code === "PGRST202") {
        throw new Error("Name editing is not set up yet. Please run the Supabase migrations.");
      }
      throw new Error(error.message || "Unable to update your name.");
    }
    return data as string;
  },

  // Verifies the current password on a separate, temporary client (so the
  // app session is untouched), then sets the new password.
  async changePassword(email: string, currentPassword: string, newPassword: string) {
    assertStrongPassword(newPassword);
    if (newPassword === currentPassword) {
      throw new Error("New password must be different from the current one.");
    }

    const client = createLoginClient();
    try {
      const { error } = await client.auth.signInWithPassword({ email, password: currentPassword });
      if (error) throw new Error("Current password is incorrect.");
      await client.auth.signOut({ scope: "local" });
    } finally {
      await client.auth.dispose();
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message || "Unable to change your password.");
  },

  // Forgot password, step 1: email a reset link. It opens the web page
  // /reset-password (in the browser, also from a phone), where the new
  // password is chosen. Supabase answers the same way whether or not the
  // email is registered, so this does not reveal which accounts exist.
  async sendPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${webAppUrl()}/reset-password`,
    });
    if (error) throw new Error(resetErrorMessage(error));
  },

  // Forgot password, step 2 (on /reset-password): set the new password with
  // the one-time session from the email link. Runs on a temporary client, so
  // the browser is not signed in by the reset; all existing sessions are
  // signed out and the user logs in with the new password.
  async resetPasswordWithLink(accessToken: string, refreshToken: string, newPassword: string) {
    assertStrongPassword(newPassword);

    const client = createLoginClient();
    let verified = false;
    try {
      const { data, error } = await client.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error || !data.session) {
        throw new Error("This reset link is invalid or has expired. Request a new one and try again.");
      }
      verified = true;

      const { error: updateError } = await client.auth.updateUser({ password: newPassword });
      if (updateError) throw new Error(resetErrorMessage(updateError));
    } finally {
      if (verified) {
        try {
          await client.auth.signOut({ scope: "global" });
        } catch {
          console.warn("Unable to sign out after the password reset.");
        }
      }
      await client.auth.dispose();
    }
  },

  getProfile,
};
