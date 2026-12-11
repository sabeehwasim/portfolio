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
    // start PGlite or make whole demo copies in the test itself, which slows down when every file runs at once.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
