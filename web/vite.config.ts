import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  
  return {
    plugins: [react()],
    // Pre-bundle deps of every lazy page at startup. Otherwise the first visit to a page that pulls a
    // not-yet-seen dependency makes Vite re-optimize and reload, which showed up as a blank page.
    optimizeDeps: {
      entries: ["index.html", "src/**/*.tsx"],
    },
    server: {
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
      },
      proxy: {
        "/api": {
          target: env.VITE_API_BASE_URL || env.VITE_API_URL || "http://localhost:3000",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
          secure: false,
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq) => {
              // Xóa header origin để backend không check CORS
              proxyReq.removeHeader("origin");
              proxyReq.removeHeader("referer");
            });
          },
        },
        "/v1": {
          target: env.VITE_API_BASE_URL || env.VITE_API_URL || "http://localhost:3000",
          changeOrigin: true,
          secure: false,
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq) => {
              proxyReq.removeHeader("origin");
              proxyReq.removeHeader("referer");
            });
          },
        },
      },
    },
  };
});
