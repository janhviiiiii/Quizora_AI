
import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0B0B0B",
  },

  container: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
    padding: 20,
    paddingBottom: 40,
    gap: 24,
  },

  headingContainer: {
    gap: 8,
  },

  heading: {
    fontSize: 28,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  subtitle: {
    fontSize: 14,
    color: "#AAAAAA",
    lineHeight: 21,
  },

  card: {
    backgroundColor: "#171717",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#292929",
    padding: 20,
    gap: 14,
  },

  label: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 4,
  },

  input: {
    backgroundColor: "#222222",
    borderWidth: 1,
    borderColor: "#333333",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: "#FFFFFF",
    fontSize: 15,
  },

  selectionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  selectionButton: {
    flexGrow: 1,
    minWidth: 45,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    borderRadius: 9,
    backgroundColor: "#222222",
    borderWidth: 1,
    borderColor: "#333333",
  },

  selectedButton: {
    backgroundColor: "#2A203B",
    borderColor: "#B69AFF",
  },

  selectionText: {
    color: "#AAAAAA",
    fontSize: 14,
    fontWeight: "500",
  },

  selectedText: {
    color: "#B69AFF",
    fontWeight: "700",
  },

  primaryButton: {
    backgroundColor: "#B69AFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 15,
    borderRadius: 10,
    marginTop: 10,
  },

  primaryButtonText: {
    color: "#0B0B0B",
    fontSize: 15,
    fontWeight: "700",
  },

  disabledButton: {
    opacity: 0.6,
  },

  errorText: {
    color: "#F87171",
    fontSize: 14,
  },

  resultsContainer: {
    gap: 16,
  },

  sectionHeading: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
  },

  questionCard: {
    backgroundColor: "#171717",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#292929",
    padding: 18,
    gap: 12,
  },

  questionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  questionNumber: {
    color: "#B69AFF",
    fontSize: 16,
    fontWeight: "700",
  },

  multilineInput: {
    minHeight: 75,
    textAlignVertical: "top",
  },

  // Icon, letter and input share a 24px line box. Top alignment keeps the
  // label level with the first line when an option wraps to several lines.
  optionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#222222",
    borderRadius: 9,
    padding: 12,
    borderWidth: 1,
    borderColor: "#333333",
  },

  correctOption: {
    backgroundColor: "#14271C",
    borderColor: "#4ADE80",
  },

  optionControl: {
    height: 24,
    justifyContent: "center",
    alignItems: "center",
  },

  optionLetter: {
    color: "#AAAAAA",
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    paddingVertical: 2,
    includeFontPadding: false,
  },

  optionInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 24,
    color: "#FFFFFF",
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 0,
    paddingTop: 2,
    paddingBottom: 2,
    margin: 0,
    textAlignVertical: "top",
    includeFontPadding: false,
  },

  hintText: {
    color: "#777777",
    fontSize: 12,
  },

  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },

  // List-card row: title (give it listRowMain) shrinks/wraps while the
  // trailing badge, score or chevron stays on the same line. Unlike
  // rowBetween (for page headers) it never wraps its children.
  listRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },

  listRowMain: {
    flex: 1,
    minWidth: 0,
  },

  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#B69AFF",
    backgroundColor: "#2A203B",
  },

  secondaryButtonText: {
    color: "#B69AFF",
    fontSize: 14,
    fontWeight: "700",
  },

  dangerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#F87171",
    backgroundColor: "#321B1B",
  },

  dangerButtonText: {
    color: "#F87171",
    fontSize: 14,
    fontWeight: "700",
  },

  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#4ADE80",
    backgroundColor: "#14291D",
  },

  successText: {
    color: "#4ADE80",
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#F87171",
    backgroundColor: "#321B1B",
  },

  centered: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    gap: 12,
  },

  quizCard: {
    backgroundColor: "#171717",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#292929",
    padding: 16,
    gap: 8,
  },

  quizTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
    flexShrink: 1,
  },

  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },

  metaText: {
    color: "#AAAAAA",
    fontSize: 13,
  },

  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#2A203B",
  },

  badgeText: {
    color: "#B69AFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
