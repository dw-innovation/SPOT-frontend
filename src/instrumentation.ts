import type { Instrumentation } from "next";

// Error tracking goes to our self-hosted GlitchTip (Sentry-compatible). Server only: browser errors
// already reach the server through /api/trackError, so the DSN never leaves the server and no
// public ingest endpoint or tunnel is needed. Without GLITCHTIP_DSN nothing is initialised.
export const register = async () => {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.GLITCHTIP_DSN) {
    const { initGlitchTip } = await import("@/lib/glitchtip.server");
    initGlitchTip();
  }
};

// Unhandled errors in route handlers, server components and server actions.
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.GLITCHTIP_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(error, request, context);
  await Sentry.flush(2000);
};
