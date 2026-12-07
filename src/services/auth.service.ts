import { createLoginClient, supabase } from "@/lib/supabase";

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
    // Same rules as sign-up.
    const missing = [
      { met: [...newPassword].length >= 8, label: "at least 8 characters" },
      { met: /\p{Lu}/u.test(newPassword), label: "an uppercase letter" },
      { met: /\p{Ll}/u.test(newPassword), label: "a lowercase letter" },
      { met: /[\p{P}\p{S}]/u.test(newPassword), label: "a special character (such as ! or @)" },
    ].filter(({ met }) => !met);
    if (missing.length) {
      throw new Error(`Password needs ${missing.map(({ label }) => label).join(", ")}.`);
    }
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

  getProfile,
};
