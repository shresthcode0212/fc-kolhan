import { defineConfig } from "vite";

export default defineConfig({
  plugins: [{
    name: "management-root-redirect",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split("?")[0];

        if (pathname === "/" || pathname === "/") {
          res.statusCode = 302;
          res.setHeader("Location", "/management.html");
          res.end();
          return;
        }

        if (pathname === "/admin" || pathname?.startsWith("/admin/")) {
          req.url = "/management.html";
        }

        next();
      });
    }
  }],
  configFile: false,
  server: {
    host: "0.0.0.0",
    port: 4174,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: "dist/management",
    emptyOutDir: true,
    rollupOptions: {
      input: "management.html"
    }
  }
});
