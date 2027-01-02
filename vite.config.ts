import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  server: {
    port: 4173,
    strictPort: true
  },
  test: {
    include: ["Tests/**/*.test.ts"],
    testTimeout: 30000
  }
});
