import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    // The first createTestDb() in a file starts PGlite, which can take several seconds. Database tests also
    // start PGlite or make whole demo copies in the test itself, which slows down when every file runs at once:
    // on a laptop on battery, with every file starting at once, a start took about 40 seconds.
    hookTimeout: 120_000,
    testTimeout: 120_000,
  },
});
