import { defineConfig } from "vite";

export default defineConfig({
  configFile: false,
  server: {
    host: "0.0.0.0",
    port: 4173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: "dist/public",
    emptyOutDir: true,
    rollupOptions: {
      input: "index.html"
    }
  }
});
