// A React Context provider that listens to Supabase authentication changes.
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";
import { authService, type Profile, type Role } from "@/services/auth.service";

export type { Role } from "@/services/auth.service";

export type User = {
  id: string;
  fullname: string;
  email: string;
  role: Role;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, role: Role) => Promise<void>;
  signup: (
    fullname: string,
    email: string,
    password: string,
    role: Role,
  ) => Promise<void>;
  logout: () => Promise<void>;
  updateFullName: (fullname: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getUser(session: Session, profile: Profile): User {
  return {
    id: session.user.id,
    fullname: profile.full_name,
    email: session.user.email ?? "",
    role: profile.role,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionToLoad, setSessionToLoad] = useState<Session | null>(null);
  const latestSessionToLoad = useRef<Session | null>(null);
  const loginAttempt = useRef<{ profile?: Profile } | null>(null);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const profile = loginAttempt.current?.profile;
      if (!session || profile?.id === session.user.id) {
        latestSessionToLoad.current = null;
        setSessionToLoad(null);
        setUser(session && profile ? getUser(session, profile) : null);
        setLoading(false);
        return;
      }

      // Load profiles outside the Supabase auth callback.
      latestSessionToLoad.current = session;
      setSessionToLoad(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sessionToLoad) return;
    let active = true;

    async function loadSession(session: Session) {
      try {
        const profile = await authService.getProfile(session.user.id);
        if (active && latestSessionToLoad.current === session) {
          setUser(getUser(session, profile));
        }
      } catch (error) {
        if (active && latestSessionToLoad.current === session) {
          console.error("Profile loading failed:", error);
          setUser(null);
        }
      } finally {
        if (active && latestSessionToLoad.current === session) {
          setLoading(false);
        }
      }
    }

    void loadSession(sessionToLoad);

    return () => {
      active = false;
    };
  }, [sessionToLoad]);

  const login = async (email: string, password: string, role: Role) => {
    if (loginAttempt.current) throw new Error("A sign-in is already in progress.");

    const attempt: { profile?: Profile } = {};
    loginAttempt.current = attempt;
    try {
      await authService.login(email, password, role, (profile) => {
        attempt.profile = profile;
      });
    } finally {
      loginAttempt.current = null;
    }
  };

  const signup = async (
    fullname: string,
    email: string,
    password: string,
    role: Role,
  ) => {
    const result = await authService.signup(fullname, email, password, role);

    // Email confirmation may be required.
    if (!result.session) {
      throw new Error(
        "Account created. Please verify your email before logging in.",
      );
    }

    const profile = await authService.getProfile(result.session.user.id);
    setUser(getUser(result.session, profile));
  };

  const updateFullName = async (fullname: string) => {
    const saved = await authService.updateFullName(fullname);
    setUser((prev) => (prev ? { ...prev, fullname: saved } : prev));
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!user?.email) throw new Error("You are not signed in.");
    await authService.changePassword(user.email, currentPassword, newPassword);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        signup,
        logout: authService.logout,
        updateFullName,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
