import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // OpenTelemetry's Node SDK pulls in packages that Next would otherwise try to
  // bundle for the server runtime; keep them external so instrumentation works.
  serverExternalPackages: [
    "@opentelemetry/sdk-trace-node",
    "@opentelemetry/exporter-trace-otlp-http",
    "pdf-parse",
    "pdfjs-dist",
    "mammoth",
  ],
};

export default nextConfig;
