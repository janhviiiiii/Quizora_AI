// Quizora AI brand images from the icon kit (assets/images).
import { Image } from "expo-image";

const MARK = require("@/assets/images/logo-mark.png");
// Wordmarks are 635 × 140: logo-dark has white text for dark backgrounds.
const WORDMARK_DARK = require("@/assets/images/logo-dark.png");
const WORDMARK_LIGHT = require("@/assets/images/logo-light.png");
const WORDMARK_RATIO = 635 / 140;

/** Square Q/checklist mark for compact branding (headers, drawers, tab bars). */
export function BrandMark({ size }: { size: number }) {
  return (
    <Image
      source={MARK}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

/** Full "Quizora AI" wordmark. `background` is the surface it sits on. */
export function BrandWordmark({ height, background = "dark" }: { height: number; background?: "dark" | "light" }) {
  return (
    <Image
      source={background === "dark" ? WORDMARK_DARK : WORDMARK_LIGHT}
      style={{ width: height * WORDMARK_RATIO, height }}
      contentFit="contain"
      accessibilityRole="image"
      accessibilityLabel="Quizora AI"
    />
  );
}
