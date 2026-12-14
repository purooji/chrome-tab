import { defineConfig } from "wxt";

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Tab Tidy",
    description: "Tame tab overload: presets, duplicate detection, and tidy grouping.",
    permissions: [
      "tabs",
      "tabGroups",
      "storage",
      "alarms",
      "notifications",
      "sidePanel",
    ],
  },
});
