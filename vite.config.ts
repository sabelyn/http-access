import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: "client",
  plugins: [react()],
  build: { outDir: "../dist/public", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8000" } },
  test: { root: ".", include: ["tests/**/*.test.ts"] },
});
