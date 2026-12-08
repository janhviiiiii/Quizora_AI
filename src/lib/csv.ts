// CSV export without extra dependencies.
// Web: downloads a .csv file. Android/iOS: opens the share sheet with the CSV
// text (save to Drive/Files, email, etc.).
import { Platform, Share } from "react-native";

type Cell = string | number | null | undefined;

// Quotes when needed and neutralizes spreadsheet formula injection
// (cells starting with = + - @ are prefixed with ').
function cell(value: Cell): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function safeFileName(name: string) {
  return (
    name
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "results"
  );
}

export async function exportCsv(fileName: string, csv: string): Promise<"downloaded" | "shared" | "failed"> {
  try {
    if (Platform.OS === "web") {
      // UTF-8 BOM so Excel shows non-English names correctly.
      const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName.endsWith(".csv") ? fileName : `${fileName}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return "downloaded";
    }
    await Share.share({ title: fileName, message: csv });
    return "shared";
  } catch {
    return "failed";
  }
}
