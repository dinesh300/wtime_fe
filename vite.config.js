import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8000",
      // queue-vision demo API (dev only): /vision/demo/... -> http://localhost:8001/demo/...
      "/vision": {
        target: "http://localhost:8001",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/vision/, ""),
      },
    },
  },
});
