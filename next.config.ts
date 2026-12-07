import type { NextConfig } from "next";

const staticExport = process.env.FRACTAL_STATIC_EXPORT === "1";

const config: NextConfig = {
  devIndicators: false,
  ...(staticExport && {
    output: "export",
    basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
    trailingSlash: true,
  }),
};

export default config;
