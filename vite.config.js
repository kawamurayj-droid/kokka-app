import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/kokka-app/", // ← GitHubリポジトリ名に合わせる
});
