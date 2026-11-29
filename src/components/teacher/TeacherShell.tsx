import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/context/auth";
import { createTeacherStyles } from "@/features/teacher/teacher.styles";
import { usePalette } from "@/lib/colors";

const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/(teacher)",
    match: "/(teacher)",
    icon: "grid-outline" as const,
  },
  {
    label: "My Quizzes",
    href: "/(teacher)/quizzes",
    match: "/quizzes",
    icon: "book-outline" as const,
  },
  {
    label: "Generate Quiz",
    href: "/(teacher)/generate",
    match: "/generate",
    icon: "sparkles-outline" as const,
  },
  {
    label: "Live Sessions",
    href: "/(teacher)/sessions",
    match: "/sessions",
    icon: "radio-outline" as const,
  },
  {
    label: "Students",
    href: "/(teacher)/students",
    match: "/students",
    icon: "people-outline" as const,
  },
  {
    label: "Results & Analytics",
    href: "/(teacher)/results",
    match: "/results",
    icon: "bar-chart-outline" as const,
  },
  {
    label: "Settings",
    href: "/(teacher)/settings",
    match: "/settings",
    icon: "settings-outline" as const,
  },
] as const;

function getInitials(name?: string) {
  if (!name) return "T";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function TeacherShell({ children }: { children: ReactNode }) {
  const c = usePalette();
  const s = createTeacherStyles(c);
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { width } = useWindowDimensions();

  const isDesktop = width >= 1024;
  const isTabletOrWide = width >= 600;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const teacherName = user?.fullname?.trim() || "Teacher";
  const initials = getInitials(teacherName);

  // Route groups strip parentheses from the pathname, so "/(teacher)" and "/(teacher)/quizzes"
  // resolve to "/" and "/quizzes" respectively.
  const isActiveRoute = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.href === "/(teacher)") {
      return pathname === "/" || pathname === "/teacher";
    }
    return (
      pathname === item.match ||
      pathname === item.href.replace("/(teacher)", "")
    );
  };

  const navigate = (href: (typeof NAV_ITEMS)[number]["href"]) => {
    setDrawerOpen(false);
    setProfileOpen(false);
    router.push(href as never);
  };

  const renderNavItems = () => (
    <View style={s.navList}>
      {NAV_ITEMS.map((item) => {
        const active = isActiveRoute(item);
        return (
          <Pressable
            key={item.href}
            onPress={() => navigate(item.href)}
            style={[s.navItem, active && s.navItemActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Ionicons
              name={item.icon}
              size={19}
              color={active ? c.primary : c.muted}
            />
            <Text style={[s.navText, active && s.navTextActive]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={s.shell} edges={["top"]}>
      {/* Top Header */}
      <View style={s.header}>
        <View style={s.headerLeft}>
          {!isDesktop && (
            <Pressable
              onPress={() => setDrawerOpen(true)}
              style={s.menuBtn}
              accessibilityRole="button"
              accessibilityLabel="Open navigation menu"
            >
              <Ionicons name="menu" size={21} color={c.text} />
            </Pressable>
          )}

          <Pressable
            onPress={() => navigate("/(teacher)")}
            style={s.brandRow}
            accessibilityRole="button"
          >
            <View style={s.logoIcon}>
              <Ionicons name="school-outline" size={22} color="#171717" />
            </View>
            <Text style={s.logoText}>Quizora AI</Text>
          </Pressable>
        </View>

        <View style={s.headerRight}>
          <Pressable
            onPress={() => setNotifOpen(true)}
            style={s.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={19} color={c.muted} />
          </Pressable>

          <Pressable
            onPress={() => setProfileOpen(true)}
            style={s.profileTrigger}
            accessibilityRole="button"
            accessibilityLabel="Teacher profile menu"
          >
            <View style={s.avatar}>
              <Text style={s.avatarText}>{initials}</Text>
            </View>

            {isTabletOrWide && (
              <View style={s.profileMeta}>
                <Text style={s.profileName} numberOfLines={1}>
                  {teacherName}
                </Text>
                <Text style={s.profileRole}>Teacher</Text>
              </View>
            )}

            <Ionicons name="chevron-down" size={15} color={c.muted} />
          </Pressable>
        </View>
      </View>

      {/* Main Body */}
      <View style={s.body}>
        {isDesktop && (
          <View style={s.sidebar}>
            <View>
              <Text style={s.sidebarLabel}>TEACHER WORKSPACE</Text>
              {renderNavItems()}
            </View>

            <Pressable
              onPress={logout}
              style={s.logoutRow}
              accessibilityRole="button"
            >
              <Ionicons name="log-out-outline" size={19} color={c.muted} />
              <Text style={s.navText}>Log out</Text>
            </Pressable>
          </View>
        )}

        <View style={s.mainContent}>{children}</View>
      </View>

      {/* Mobile Navigation Drawer */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <Pressable style={s.drawerOverlay} onPress={() => setDrawerOpen(false)}>
          <SafeAreaView style={s.drawerPanel} edges={["top", "bottom"]}>
            <Pressable style={{ flex: 1, justifyContent: "space-between" }}>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={s.drawerHeader}>
                  <View style={s.brandRow}>
                    <View style={s.logoIcon}>
                      <Ionicons
                        name="school-outline"
                        size={20}
                        color="#171717"
                      />
                    </View>
                    <Text style={s.logoText}>Quizora AI</Text>
                  </View>

                  <Pressable
                    onPress={() => setDrawerOpen(false)}
                    style={s.menuBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Close navigation menu"
                  >
                    <Ionicons name="close" size={20} color={c.text} />
                  </Pressable>
                </View>

                {renderNavItems()}
              </ScrollView>

              <Pressable
                onPress={() => {
                  setDrawerOpen(false);
                  void logout();
                }}
                style={[s.logoutRow, { backgroundColor: c.dangerBg }]}
              >
                <Ionicons name="log-out-outline" size={19} color={c.danger} />
                <Text
                  style={{ color: c.danger, fontSize: 14, fontWeight: "700" }}
                >
                  Log out
                </Text>
              </Pressable>
            </Pressable>
          </SafeAreaView>
        </Pressable>
      </Modal>

      {/* Notifications Popover */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifOpen(false)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setNotifOpen(false)}>
          <Pressable style={s.dropdownCard}>
            <Text
              style={{
                color: c.text,
                fontSize: 14,
                fontWeight: "700",
                paddingHorizontal: 8,
                paddingTop: 4,
              }}
            >
              Notifications
            </Text>
            <Text
              style={{
                color: c.muted,
                fontSize: 13,
                lineHeight: 19,
                padding: 8,
              }}
            >
              No new notifications right now.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Profile Dropdown */}
      <Modal
        visible={profileOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileOpen(false)}
      >
        <Pressable
          style={s.modalBackdrop}
          onPress={() => setProfileOpen(false)}
        >
          <Pressable style={s.dropdownCard}>
            <View style={s.dropdownHeader}>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>
                {teacherName}
              </Text>
              <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                {user?.email}
              </Text>
              <Text
                style={{
                  color: c.primary,
                  fontSize: 11,
                  fontWeight: "800",
                  marginTop: 2,
                }}
              >
                Teacher
              </Text>
            </View>

            <Pressable
              onPress={() => navigate("/(teacher)/settings")}
              style={s.dropdownBtn}
            >
              <Ionicons name="settings-outline" size={16} color={c.text} />
              <Text style={{ color: c.text, fontSize: 13, fontWeight: "600" }}>
                Settings
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setProfileOpen(false);
                void logout();
              }}
              style={[s.dropdownBtn, { backgroundColor: c.dangerBg }]}
            >
              <Ionicons name="log-out-outline" size={16} color={c.danger} />
              <Text
                style={{ color: c.danger, fontSize: 13, fontWeight: "700" }}
              >
                Log out
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
