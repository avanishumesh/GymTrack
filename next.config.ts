import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ExcelJS ships Node-specific code (and an optional lazy require inside its
  // unzipper dependency) that should be loaded with native require() on the
  // server instead of being bundled by Turbopack.
  serverExternalPackages: ["exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
