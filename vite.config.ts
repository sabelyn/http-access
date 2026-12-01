import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { defaultPort, devClientPort } from "./shared/ports.ts";

export default defineConfig({
  root: "client",
  plugins: [react()],
  build: {
    outDir: "../dist/public",
    emptyOutDir: true,
    license: { fileName: "licenses.md" },
  },
  server: {
    port: devClientPort,
    strictPort: true,
    proxy: {
      "/api": { target: `http://127.0.0.1:${defaultPort}`, changeOrigin: true },
    },
  },
  test: { root: ".", include: ["tests/**/*.test.ts"] },
});
