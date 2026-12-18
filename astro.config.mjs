import react from "@astrojs/react";
import { defineConfig } from "astro/config";

const site =
  process.env.SITE_URL ?? "https://shortage-check.mackenziebowes.workers.dev";

export default defineConfig({
  site,
  output: "static",
  integrations: [react()],
  devToolbar: { enabled: false },
  build: {
    inlineStylesheets: "auto",
  },
});
