import { Link } from "expo-router";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandWordmark } from "@/components/Brand";
import { useNavBarInset } from "@/components/KeyboardInset";
import { usePalette } from "@/lib/colors";

type AuthScreenProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  footerText: string;
  footerLinkText: string;
  footerHref: "/login" | "/signup";
};

export default function AuthScreen({
  title,
  subtitle,
  children,
  footerText,
  footerLinkText,
  footerHref,
}: AuthScreenProps) {
  const c = usePalette();
  const { width } = useWindowDimensions();
  const navBarInset = useNavBarInset();

  const isDesktop = Platform.OS === "web" && width >= 900;

  return (
    <SafeAreaView
      // No "bottom" edge: on some Android devices SafeAreaView reports the open
      // keyboard as a bottom inset, which would double the keyboard padding
      // that KeyboardInset (app/_layout.tsx) already applies. The navigation
      // bar inset is added to the scroll content instead.
      edges={["top", "left", "right"]}
      style={{
        flex: 1,
        backgroundColor: c.bg,
      }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        // Android is handled once for the whole app in app/_layout.tsx.
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingTop: isDesktop ? 48 : 24,
            paddingBottom: (isDesktop ? 48 : 24) + navBarInset,
            paddingHorizontal: isDesktop ? 32 : 20,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 1050,
              flexDirection: isDesktop ? "row" : "column",
              alignItems: "center",
              justifyContent: "center",
              gap: isDesktop ? 64 : 0,
            }}
          >
            {/* Left branding panel - desktop only */}
            {isDesktop && (
              <View
                style={{
                  flex: 1,
                  gap: 24,
                  paddingVertical: 30,
                  maxWidth: 460,
                }}
              >
                <BrandWordmark height={40} />

                <Text
                  style={{
                    color: c.text,
                    fontSize: 48,
                    lineHeight: 57,
                    fontWeight: "900",
                  }}
                >
                  Make every quiz a better learning experience.
                </Text>

                <Text
                  style={{
                    color: c.muted,
                    fontSize: 16,
                    lineHeight: 27,
                    maxWidth: 410,
                  }}
                >
                  Create assessments, run live quiz sessions, and understand
                  learning progress with one connected platform.
                </Text>

                <View style={{ gap: 16, marginTop: 8 }}>
                  {[
                    "AI-assisted quiz creation",
                    "Live quiz sessions",
                    "Automatic assessment evaluation",
                  ].map((item) => (
                    <View
                      key={item}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 5,
                          backgroundColor: c.primary,
                        }}
                      />
                      <Text
                        style={{
                          color: c.muted,
                          fontSize: 14,
                        }}
                      >
                        {item}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Authentication card */}
            <View
              style={{
                width: "100%",
                maxWidth: isDesktop ? 470 : 500,
                backgroundColor: c.card,
                borderColor: c.border,
                borderWidth: 1,
                borderRadius: 24,
                padding: isDesktop ? 32 : 24,
                gap: 22,

                ...(Platform.OS === "web"
                  ? {
                      boxShadow: "0px 18px 55px rgba(0,0,0,0.28)",
                    }
                  : {
                      elevation: 8,
                    }),
              }}
            >
              {/* Heading */}
              <View style={{ gap: 8 }}>
                {!isDesktop && (
                  <BrandWordmark height={30} />
                )}

                <Text
                  style={{
                    color: c.text,
                    fontSize: 28,
                    lineHeight: 36,
                    fontWeight: "800",
                  }}
                >
                  {title}
                </Text>

                <Text
                  style={{
                    color: c.muted,
                    fontSize: 14,
                    lineHeight: 22,
                  }}
                >
                  {subtitle}
                </Text>
              </View>

              {/* Form */}
              <View style={{ gap: 17 }}>{children}</View>

              {/* Footer */}
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "center",
                  flexWrap: "wrap",
                  gap: 5,
                  paddingTop: 4,
                }}
              >
                <Text style={{ color: c.muted, fontSize: 13 }}>
                  {footerText}
                </Text>

                <Link
                  href={footerHref}
                  style={{
                    color: c.primary,
                    fontWeight: "800",
                    fontSize: 13,
                  }}
                >
                  {footerLinkText}
                </Link>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
