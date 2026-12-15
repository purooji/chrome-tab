import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // .envをapps/web単体ではなくリポジトリルートに集約するため
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  plugins: [react()],
});
