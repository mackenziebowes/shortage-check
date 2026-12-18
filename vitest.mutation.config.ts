import { defineConfig, mergeConfig } from "vitest/config";
import vitestConfig from "./vitest.config";

/**
 * Focused Vitest config for Stryker mutation testing of pure domain modules.
 */
export default mergeConfig(
  vitestConfig,
  defineConfig({
    test: {
      include: ["src/lib/**/*.test.ts"],
    },
  }),
);
