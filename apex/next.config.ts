import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone build for the Docker image (Next server + traced deps only).
  output: "standalone",
  // pdflatex compile + Playwright run at request/CLI time — keep them external
  // to the server bundle so their native/binary bits aren't traced/inlined.
  serverExternalPackages: ["playwright"],
};

export default nextConfig;
