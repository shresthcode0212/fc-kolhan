import { defineConfig } from "vite";

export default defineConfig({
  configFile: false,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        public: "index.html",
        management: "management.html"
      }
    }
  }
});
