// Landing page for Quizora AI (signed-out visitors; signed-in users are redirected).
// Every feature listed here exists in the app; there are no made-up statistics.
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Link, Redirect } from "expo-router";
import type { ElementRef } from "react";
import { useRef, useState } from "react";

import type { LayoutChangeEvent } from "react-native";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BrandMark } from "@/components/Brand";
import BrandSplash from "@/components/BrandSplash";
import GradientText from "@/components/GradientText";
import { useAuth } from "@/context/auth";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { styles } from "@/styles/landing.styles";

type IconName = keyof typeof Ionicons.glyphMap;

const FEATURES: { icon: IconName; title: string; description: string }[] = [
  {
    icon: "sparkles-outline",
    title: "AI quiz generation",
    description:
      "Describe a topic, difficulty, subtopics and extra instructions. Google Gemini drafts multiple-choice questions with explanations in moments.",
  },
  {
    icon: "shield-checkmark-outline",
    title: "Built-in answer checks",
    description:
      "Each AI answer is cross-checked and doubtful questions are flagged, so teachers review them before anything is saved.",
  },
  {
    icon: "radio-outline",
    title: "Live quizzes with room codes",
    description:
      "Host a session, share a short room code and run every student on the same synchronised timer.",
  },
  {
    icon: "podium-outline",
    title: "Real-time leaderboard",
    description:
      "Scores update instantly over WebSockets as students submit, ranked by score and then by time taken.",
  },
  {
    icon: "checkmark-done-outline",
    title: "Instant auto-grading",
    description:
      "Answers are graded on the server as soon as students submit. No manual checking, and scores can't be tampered with.",
  },
  {
    icon: "analytics-outline",
    title: "Analytics that explain results",
    description:
      "Overview, quiz-wise and session-wise views, most-missed questions, per-student answer review and CSV export.",
  },
  {
    icon: "refresh-circle-outline",
    title: "Practice from mistakes",
    description:
      "Turn the most-missed questions of a session into a fresh AI practice quiz with one tap.",
  },
  {
    icon: "school-outline",
    title: "Classrooms",
    description:
      "Group students with join codes, host quizzes for a class and see live sessions on every student's dashboard.",
  },
];

const STEPS: { icon: IconName; title: string; description: string }[] = [
  {
    icon: "create-outline",
    title: "Describe a topic",
    description: "Pick a topic, difficulty and number of questions, or write questions yourself.",
  },
  {
    icon: "eye-outline",
    title: "Review and edit",
    description: "Check flagged questions, tweak options and explanations, then save the quiz.",
  },
  {
    icon: "play-circle-outline",
    title: "Host it live",
    description: "Students join with the room code and answer against the same timer.",
  },
  {
    icon: "stats-chart-outline",
    title: "Learn from results",
    description: "See the leaderboard, analytics and missed questions, then generate practice.",
  },
];

const FOR_TEACHERS = [
  "Generate quizzes with AI or build them by hand",
  "Host live sessions for a class or anyone with the code",
  "Watch the leaderboard update in real time",
  "Find weak topics with question-level analytics",
  "Export results to CSV",
];

const FOR_STUDENTS = [
  "Join classrooms and live quizzes with a code",
  "See your score as soon as you submit",
  "Track your results history and topic strengths",
  "Earn badges for milestones, podiums and perfect scores",
  "Share your results with friends",
];

const TRUST: { icon: IconName; title: string; description: string }[] = [
  {
    icon: "lock-closed-outline",
    title: "Secure by design",
    description: "Sign in securely with email and password. Row-level security keeps every account's data private.",
  },
  {
    icon: "people-circle-outline",
    title: "Built for two roles",
    description: "Separate teacher and student dashboards, with roles checked on the server.",
  },
  {
    icon: "speedometer-outline",
    title: "Fair AI usage",
    description: "Server-side limits share AI generation fairly and keep the service available.",
  },
  {
    icon: "phone-portrait-outline",
    title: "Works everywhere",
    description: "Android app and an installable web app for laptops, tablets and iPhones.",
  },
];

const NAV_ITEMS = ["Features", "How it works", "For you", "Why Quizora AI"] as const;
type SectionName = (typeof NAV_ITEMS)[number];

const SAMPLE_OPTIONS = ["Roots", "Leaves", "Stem", "Flowers"];

export default function LandingPage() {
  const { user, loading } = useAuth();
  const { width } = useWindowDimensions();

  // Keep the initial server and browser renders consistent.
  const hasMounted = useHasMounted();

  // Responsive desktop layout is enabled after browser hydration.
  const isWide = hasMounted && width >= 760;
  const isDesktop = hasMounted && width >= 1024;

  const scrollRef = useRef<ElementRef<typeof ScrollView>>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sectionPositions, setSectionPositions] = useState<Partial<Record<SectionName, number>>>({});

  // Wait for the saved session to be restored before choosing a screen;
  // otherwise signed-in users see the landing page flash before the redirect.
  if (loading) {
    return <BrandSplash />;
  }

  // Redirect authenticated users to the application based on their stored role.
  if (user) {
    return <Redirect href={user.role === "teacher" ? ("/(teacher)" as never) : ("/(app)" as never)} />;
  }

  const registerSection = (name: SectionName) => (event: LayoutChangeEvent) => {
    const y = event.nativeEvent.layout.y;
    setSectionPositions((current) => ({ ...current, [name]: y }));
  };

  const navigateTo = (name: SectionName) => {
    const y = sectionPositions[name];
    if (y !== undefined) scrollRef.current?.scrollTo({ y, animated: true });
    setMenuOpen(false);
  };

  const navigateHome = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    setMenuOpen(false);
  };

  const cardWidth = isDesktop ? styles.quarterCard : isWide ? styles.halfCard : styles.fullCard;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* HEADER */}
        <View style={styles.header}>
          <Pressable
            style={styles.logo}
            onPress={navigateHome}
            accessibilityRole="button"
            accessibilityLabel="Quizora AI home"
          >
            <BrandMark size={40} />
            <Text style={styles.logoText}>Quizora AI</Text>
          </Pressable>

          {isWide && (
            <View style={styles.desktopNav}>
              {NAV_ITEMS.map((item) => (
                <Pressable key={item} onPress={() => navigateTo(item)} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.navText}>{item}</Text>
                </Pressable>
              ))}
            </View>
          )}

          <View style={styles.headerActions}>
            {isWide ? (
              <>
                <Link href="/login" asChild>
                  <Pressable hitSlop={8}>
                    <Text style={styles.navText}>Sign in</Text>
                  </Pressable>
                </Link>
                <Link href="/signup" asChild>
                  <Pressable style={styles.smallButton}>
                    <Text style={styles.smallButtonText}>Get started</Text>
                  </Pressable>
                </Link>
              </>
            ) : (
              <Pressable
                onPress={() => setMenuOpen((open) => !open)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={menuOpen ? "Close menu" : "Open menu"}
              >
                <Ionicons name={menuOpen ? "close" : "menu"} size={29} color="#FFFFFF" />
              </Pressable>
            )}
          </View>
        </View>

        {/* MOBILE NAVIGATION */}
        {!isWide && menuOpen && (
          <View style={styles.mobileMenu}>
            {NAV_ITEMS.map((item) => (
              <Pressable key={item} onPress={() => navigateTo(item)} style={styles.mobileMenuItem}>
                <Text style={styles.menuText}>{item}</Text>
              </Pressable>
            ))}
            <View style={styles.menuDivider} />
            <Link href="/login" asChild>
              <Pressable style={styles.outlineButton}>
                <Text style={styles.whiteButtonText}>Sign in</Text>
              </Pressable>
            </Link>
            <Link href="/signup" asChild>
              <Pressable style={styles.primaryButton}>
                <Text style={styles.darkButtonText}>Get started</Text>
              </Pressable>
            </Link>
          </View>
        )}

        {/* HERO */}
        <LinearGradient colors={["#1C1429", "#0B0B0B"]} style={styles.heroBackground}>
          <View style={[styles.hero, isDesktop && styles.heroDesktop]}>
            <View style={[styles.heroCopy, isDesktop && styles.heroCopyDesktop]}>
              <View style={styles.pill}>
                <Ionicons name="sparkles" size={15} color="#B69AFF" />
                <Text style={styles.pillText}>Powered by Google Gemini</Text>
              </View>

              <View style={[styles.heroHeadingGroup, isDesktop && styles.alignStart]}>
                <Text
                  style={[
                    styles.heading,
                    isWide ? styles.headingDesktop : styles.headingMobile,
                    isDesktop && styles.textLeft,
                  ]}
                >
                  Turn any topic into a
                </Text>
                <GradientText
                  style={[styles.heroGradientText, isDesktop && styles.textLeft]}
                  fontSize={isWide ? 50 : 36}
                  lineHeight={isWide ? 59 : 44}
                >
                  live AI quiz
                </GradientText>
              </View>

              <Text style={[styles.subtitle, isDesktop && styles.textLeft]}>
                Generate questions with AI, review them in seconds, host live quizzes with a room code and see
                exactly where your class needs help.
              </Text>

              <View style={[styles.heroButtons, !isWide && styles.mobileHeroButtons]}>
                <Link href="/signup" asChild>
                  <Pressable style={styles.primaryButton}>
                    <Text style={styles.darkButtonText}>Get started free</Text>
                    <Ionicons name="arrow-forward" size={19} color="#17121F" />
                  </Pressable>
                </Link>
                <Link href="/login" asChild>
                  <Pressable style={styles.outlineButton}>
                    <Text style={styles.whiteButtonText}>I have an account</Text>
                  </Pressable>
                </Link>
              </View>

              <View style={[styles.heroTags, isDesktop && styles.alignStart]}>
                {["For teachers", "For students", "Android & web"].map((tag) => (
                  <View key={tag} style={styles.heroTag}>
                    <Ionicons name="checkmark" size={14} color="#B69AFF" />
                    <Text style={styles.heroTagText}>{tag}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Illustrative example of a generated question (not live data). */}
            <View style={[styles.preview, isDesktop && styles.previewDesktop]}>
              <View style={styles.previewHeader}>
                <View style={styles.previewBadge}>
                  <Ionicons name="sparkles" size={13} color="#17121F" />
                  <Text style={styles.previewBadgeText}>AI generated</Text>
                </View>
                <Text style={styles.previewMeta}>Example · Biology · Easy</Text>
              </View>

              <Text style={styles.previewQuestion}>Which part of a plant absorbs water from the soil?</Text>

              <View style={styles.previewOptions}>
                {SAMPLE_OPTIONS.map((option, i) => {
                  const correct = i === 0;
                  return (
                    <View key={option} style={[styles.previewOption, correct && styles.previewOptionCorrect]}>
                      <Text style={[styles.previewLetter, correct && styles.previewLetterCorrect]}>
                        {String.fromCharCode(65 + i)}
                      </Text>
                      <Text style={styles.previewOptionText}>{option}</Text>
                      {correct ? <Ionicons name="checkmark-circle" size={18} color="#4ADE80" /> : null}
                    </View>
                  );
                })}
              </View>

              <View style={styles.previewFooter}>
                <Ionicons name="shield-checkmark-outline" size={15} color="#4ADE80" />
                <Text style={styles.previewFooterText}>Answer checked · ready for teacher review</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* FEATURES */}
        <View onLayout={registerSection("Features")} style={styles.section}>
          <Text style={styles.sectionEyebrow}>FEATURES</Text>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Everything for</Text>
            <GradientText style={styles.sectionTitle} fontSize={29} lineHeight={37}>
              smarter quizzes
            </GradientText>
          </View>
          <Text style={styles.sectionSubtitle}>
            From the first question to the final insight, Quizora AI handles the whole assessment workflow.
          </Text>

          <View style={styles.cardGrid}>
            {FEATURES.map((feature) => (
              <View key={feature.title} style={[styles.featureCard, cardWidth]}>
                <View style={styles.featureIcon}>
                  <Ionicons name={feature.icon} size={23} color="#B69AFF" />
                </View>
                <Text style={styles.featureTitle}>{feature.title}</Text>
                <Text style={styles.featureDescription}>{feature.description}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* HOW IT WORKS */}
        <View onLayout={registerSection("How it works")} style={styles.sectionAlt}>
          <Text style={styles.sectionEyebrow}>HOW IT WORKS</Text>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>From topic to</Text>
            <GradientText style={styles.sectionTitle} fontSize={29} lineHeight={37}>
              insight in four steps
            </GradientText>
          </View>

          <View style={[styles.cardGrid, styles.stepsGrid]}>
            {STEPS.map((step, i) => (
              <View key={step.title} style={[styles.stepCard, cardWidth]}>
                <View style={styles.stepTop}>
                  <View style={styles.stepIcon}>
                    <Ionicons name={step.icon} size={22} color="#17121F" />
                  </View>
                  <Text style={styles.stepNumber}>{String(i + 1).padStart(2, "0")}</Text>
                </View>
                <Text style={styles.featureTitle}>{step.title}</Text>
                <Text style={styles.featureDescription}>{step.description}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* FOR TEACHERS / STUDENTS */}
        <View onLayout={registerSection("For you")} style={styles.section}>
          <Text style={styles.sectionEyebrow}>MADE FOR BOTH SIDES OF THE CLASSROOM</Text>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>One app,</Text>
            <GradientText style={styles.sectionTitle} fontSize={29} lineHeight={37}>
              two experiences
            </GradientText>
          </View>

          <View style={[styles.roleGrid, isWide && styles.roleGridWide]}>
            {[
              { icon: "easel-outline" as IconName, title: "For teachers", items: FOR_TEACHERS },
              { icon: "school-outline" as IconName, title: "For students", items: FOR_STUDENTS },
            ].map((role) => (
              <View key={role.title} style={[styles.roleCard, isWide && styles.roleCardWide]}>
                <View style={styles.roleHeader}>
                  <View style={styles.featureIcon}>
                    <Ionicons name={role.icon} size={23} color="#B69AFF" />
                  </View>
                  <Text style={styles.roleTitle}>{role.title}</Text>
                </View>
                {role.items.map((item) => (
                  <View key={item} style={styles.checkRow}>
                    <Ionicons name="checkmark-circle" size={20} color="#B69AFF" />
                    <Text style={styles.checkText}>{item}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </View>

        {/* WHY QUIZORA AI */}
        <View onLayout={registerSection("Why Quizora AI")} style={styles.sectionAlt}>
          <Text style={styles.sectionEyebrow}>WHY QUIZORA AI</Text>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Reliable, fair and</Text>
            <GradientText style={styles.sectionTitle} fontSize={29} lineHeight={37}>
              private
            </GradientText>
          </View>

          <View style={styles.cardGrid}>
            {TRUST.map((item) => (
              <View key={item.title} style={[styles.featureCard, cardWidth]}>
                <View style={styles.featureIcon}>
                  <Ionicons name={item.icon} size={23} color="#B69AFF" />
                </View>
                <Text style={styles.featureTitle}>{item.title}</Text>
                <Text style={styles.featureDescription}>{item.description}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* CALL TO ACTION */}
        <View style={styles.ctaWrap}>
          <LinearGradient
            colors={["#2A1F45", "#16121F"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.ctaCard}
          >
            <BrandMark size={56} />
            <Text style={styles.ctaTitle}>Ready for your next quiz?</Text>
            <Text style={styles.ctaSubtitle}>
              Create a free account as a teacher or a student and try your first AI quiz today.
            </Text>
            <View style={[styles.heroButtons, !isWide && styles.mobileHeroButtons]}>
              <Link href="/signup" asChild>
                <Pressable style={styles.primaryButton}>
                  <Text style={styles.darkButtonText}>Create a free account</Text>
                  <Ionicons name="arrow-forward" size={19} color="#17121F" />
                </Pressable>
              </Link>
              <Link href="/login" asChild>
                <Pressable style={styles.outlineButton}>
                  <Text style={styles.whiteButtonText}>Sign in</Text>
                </Pressable>
              </Link>
            </View>
          </LinearGradient>
        </View>

        {/* FOOTER */}
        <View style={styles.footer}>
          <View style={styles.logo}>
            <BrandMark size={34} />
            <Text style={styles.logoText}>Quizora AI</Text>
          </View>
          <Text style={styles.footerDescription}>
            AI-powered live quizzes and assessments for teachers and students.
          </Text>
          <View style={styles.footerLinks}>
            {NAV_ITEMS.map((item) => (
              <Pressable key={item} onPress={() => navigateTo(item)}>
                <Text style={styles.footerLink}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.copyright}>© {new Date().getFullYear()} Quizora AI. All rights reserved.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
