// Loaded with `node --import` before the unit tests (no test framework needed).
// - "@/x" resolves to src/x(.ts|.tsx|/index.ts), like the tsconfig path alias.
// - Extensionless relative imports get ".ts" appended.
// - Native-only modules are replaced by small stubs, so pure logic runs in Node.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const SRC = new URL("../../src/", import.meta.url);
const STUBS = {
  "react-native": new URL("./stubs/react-native.ts", import.meta.url).href,
  "@/lib/supabase": new URL("./stubs/supabase.ts", import.meta.url).href,
};

function withExtension(url) {
  for (const suffix of ["", ".ts", ".tsx", "/index.ts"]) {
    const candidate = new URL(url.href + suffix);
    const path = fileURLToPath(candidate);
    const ok = suffix === "" ? /\.[cm]?[jt]sx?$/.test(path) && existsSync(path) : existsSync(path);
    if (ok) return candidate.href;
  }
  return null;
}

// TypeScript files are ES modules; saying so avoids Node re-parsing them.
const typed = (url) => ({ url, shortCircuit: true, ...(url.endsWith(".ts") ? { format: "module-typescript" } : {}) });

registerHooks({
  resolve(specifier, context, next) {
    if (STUBS[specifier]) return typed(STUBS[specifier]);
    if (specifier.startsWith("@/")) {
      const url = withExtension(new URL(specifier.slice(2), SRC));
      if (url) return typed(url);
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const url = withExtension(new URL(specifier, context.parentURL));
      if (url) return typed(url);
    }
    const resolved = next(specifier, context);
    return resolved.url.endsWith(".ts") ? { ...resolved, format: "module-typescript" } : resolved;
  },
});
