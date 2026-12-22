import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// "pages" is the GitHub Pages version: no server, served from a folder named after the repository.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  ...(mode === "pages" ? { base: "/arvindhraj-portfolio/", build: { outDir: "dist-pages" } } : {}),
  server: { proxy: { "/api": "http://127.0.0.1:8002" } }
}));
