// Native Node test resolver for this repository's bundler-style TS imports.
// Does not transform or stub application modules.
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
const root = new URL("../../", import.meta.url);
registerHooks({
  resolve(specifier, context, nextResolve) {
    const base = specifier.startsWith("@/") ? new URL("src/" + specifier.slice(2), root)
      : specifier.startsWith(".") && context.parentURL ? new URL(specifier, context.parentURL) : null;
    if (base && !existsSync(fileURLToPath(base)) && existsSync(fileURLToPath(base) + ".ts")) {
      return nextResolve(base.href + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
