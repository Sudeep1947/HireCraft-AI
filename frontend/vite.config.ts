import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendTarget = env.VITE_BACKEND_PROXY_TARGET || "http://localhost:8000";

  return {
    plugins: [react()],
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: backendTarget,
          changeOrigin: true,
          // Forward X-Forwarded-For / X-Forwarded-Proto so FastAPI rate limiting
          // and audit logs distinguish individual LAN laptops behind this proxy.
          xfwd: true,
          // The interview video room signals over a WebSocket at
          // /api/v1/interview/:id/video. Without `ws: true` the dev proxy would
          // never forward the upgrade and the live call could not connect in
          // development. HTTP proxying is unaffected.
          ws: true,
        },
        "/uploads": {
          target: backendTarget,
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: "dist",
      sourcemap: false,
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./src/test/setup.ts",
      css: false,
      pool: "threads",
      fileParallelism: false,
    },
  };
});
