import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    // Fail rather than fall through to 5174: only 5173 is in GoTrue's redirect
    // allow-list, so a silent port bump sends every magic link to site_url.
    strictPort: true,
    open: true,
  },
});
