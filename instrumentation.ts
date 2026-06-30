/**
 * OpenTelemetry bootstrap (PRD layer two). Next.js calls `register()` once at
 * process start. Tracing is only wired when an OTLP endpoint is configured
 * (directly via OTEL_EXPORTER_OTLP_ENDPOINT, or derived from Axiom env). With no
 * config this is a no-op, so the app runs locally with zero observability setup.
 */
export async function register() {
  // OTel's Node SDK is Node-only; never initialise it in the Edge runtime.
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const axiomToken = process.env.AXIOM_TOKEN;
  const axiomDataset = process.env.AXIOM_DATASET;
  const explicitEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

  // Derive the Axiom OTLP traces endpoint + headers when only Axiom env is set.
  const endpoint =
    explicitEndpoint ?? (axiomToken ? "https://api.axiom.co/v1/traces" : undefined);

  if (!endpoint) {
    return;
  }

  const headers: Record<string, string> = {};
  if (axiomToken) {
    headers["Authorization"] = `Bearer ${axiomToken}`;
  }
  if (axiomDataset) {
    headers["X-Axiom-Dataset"] = axiomDataset;
  }

  const [{ NodeTracerProvider, BatchSpanProcessor }, { OTLPTraceExporter }, { resourceFromAttributes }, { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION }] =
    await Promise.all([
      import("@opentelemetry/sdk-trace-node"),
      import("@opentelemetry/exporter-trace-otlp-http"),
      import("@opentelemetry/resources"),
      import("@opentelemetry/semantic-conventions"),
    ]);

  const exporter = new OTLPTraceExporter({ url: endpoint, headers });

  const provider = new NodeTracerProvider({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: "praxis",
      [ATTR_SERVICE_VERSION]: process.env.npm_package_version ?? "0.1.0",
    }),
    spanProcessors: [new BatchSpanProcessor(exporter)],
  });

  provider.register();
}
