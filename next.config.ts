import type { NextConfig } from "next";

// GitHub Codespaces serves the app from https://<name>-3000.app.github.dev while the server
// sees localhost, so server actions need that origin allowed. Only set inside a codespace.
const codespaceHost = process.env.CODESPACE_NAME
  ? `${process.env.CODESPACE_NAME}-3000.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN ?? "app.github.dev"}`
  : undefined;

const nextConfig: NextConfig = {
  // The dev server is reached through the codespace's forwarded address, not localhost.
  allowedDevOrigins: ["127.0.0.1", ...(codespaceHost ? [codespaceHost] : [])],
  experimental: {
    // Voice notes (up to 1 MB) are sent through server actions, whose default limit is 1 MB.
    serverActions: { bodySizeLimit: "2mb", ...(codespaceHost ? { allowedOrigins: [codespaceHost] } : {}) },
  },
};

export default nextConfig;
