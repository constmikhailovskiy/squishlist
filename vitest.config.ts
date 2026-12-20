import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Окремо від vite.config.ts: тестам не потрібен плагін Cloudflare.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    setupFiles: ["test/setup.ts"],
  },
});
