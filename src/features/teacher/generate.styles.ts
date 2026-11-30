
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

  optionRow: {
    flexDirection: "row",
    alignItems: "center",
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

  optionLetter: {
    color: "#AAAAAA",
    fontSize: 14,
    fontWeight: "600",
  },

  optionInput: {
    flex: 1,
    minWidth: 0,
    color: "#FFFFFF",
    fontSize: 14,
    padding: 0,
  },
});
