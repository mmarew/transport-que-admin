import type { ServerResponse } from "node:http";

import { defineConfig, type Plugin } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

import {
  HEADER_CSP,
  HEADER_ONLY_CSP_SUFFIX,
  PRODUCTION_CSP,
} from "./src/constants/csp.ts";

/**
 * Inject the production CSP meta tag into built HTML. Dev is left alone so
 * React Fast Refresh can use inline scripts. The HTTP header layer in
 * deploy/nginx.conf is the authoritative policy and carries frame-ancestors.
 */
const injectCsp = (): Plugin => ({
  name: "inject-csp",
  apply: "build",
  transformIndexHtml(html) {
    const injected = html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />`,
    );
    if (injected === html) {
      throw new Error(
        "[inject-csp] Could not inject the CSP meta tag; the <meta charset> literal changed.",
      );
    }
    return injected;
  },
});

/** Anti-clickjacking headers for local dev/preview; see deploy/nginx.conf for production. */
const securityHeaders = (): Plugin => {
  const apply = (res: ServerResponse, csp: string) => {
    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "geolocation=(), camera=(), microphone=(), payment=(), usb=()",
    );
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains",
    );
  };

  return {
    name: "security-headers",
    configureServer(server) {
      server.middlewares.use((_req, res, next) => {
        apply(res, HEADER_ONLY_CSP_SUFFIX);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((_req, res, next) => {
        apply(res, HEADER_CSP);
        next();
      });
    },
  };
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendUrl = env.VITE_API_BASE_URL;

  return {
    plugins: [react(), injectCsp(), securityHeaders()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    build: {
      // Never publish source maps for an authenticated admin console.
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes("node_modules")) {
              if (id.includes("react") || id.includes("react-dom") || id.includes("react-router-dom")) {
                return "vendor";
              }
              if (id.includes("@reduxjs") || id.includes("react-redux") || id.includes("zustand")) {
                return "redux";
              }
              if (id.includes("lucide-react")) {
                return "icons";
              }
            }
          },
        },
      },
    },
    server: {
      port: 5173,
      ...(backendUrl
        ? {
            proxy: {
              "/api": {
                target: backendUrl,
                changeOrigin: true,
              },
              "/socket.io": {
                target: backendUrl,
                changeOrigin: true,
                ws: true,
              },
            },
          }
        : {}),
    },
    test: {
      include: ["src/**/*.{test,spec}.?(c|m)[jt]s?(x)"],
    },
  };
});