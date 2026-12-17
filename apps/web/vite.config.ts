import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // .envをapps/web単体ではなくリポジトリルートに集約するため（root相対のパスで指定、Node型は使わない）
  envDir: "../..",
  plugins: [react()],
});
