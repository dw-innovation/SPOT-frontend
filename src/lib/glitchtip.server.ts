import * as Sentry from "@sentry/nextjs";

import { ErrorReport } from "@/types/errorReport";

export const initGlitchTip = () => {
  Sentry.init({
    dsn: process.env.GLITCHTIP_DSN,
    environment: process.env.ENVIRONMENT || "production",
    release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
    // Errors only: without tracesSampleRate/tracesSampler the SDK does no performance tracing.
    debug: process.env.GLITCHTIP_DEBUG === "true",
    // The SDK collects user info, cookies, headers, bodies and query params by default. None of it:
    // what we attach is chosen explicitly in sendToGlitchTip.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent"] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
    },
    includeServerName: false,
  });
};

// A plain Error carrying the reported stack, so GlitchTip groups by where it happened.
const toError = (report: Omit<ErrorReport, "id" | "date">): Error => {
  const error = new Error(report.message || report.errorType);
  error.name = report.errorType;
  if (report.stack) error.stack = `${error.name}: ${error.message}\n${report.stack}`;
  return error;
};

// Forward one error report to GlitchTip. Never throws, like persistErrorReport.
// "info" reports (expected outcomes such as no results) are product data, not errors: they stay
// out of GlitchTip.
export const sendToGlitchTip = async (
  report: Omit<ErrorReport, "id" | "date">,
  mongoId?: string
): Promise<void> => {
  if (!process.env.GLITCHTIP_DSN || report.severity !== "error") return;
  try {
    Sentry.withScope((scope) => {
      scope.setTags({
        errorType: report.errorType,
        source: report.source,
        route: report.route,
        status: report.status,
      });
      // Pseudonymous id from anonymizeUser(), never a name or email.
      if (report.userId) scope.setUser({ id: report.userId });
      scope.setContext("spot", {
        prompt: report.prompt,
        spotQuery: report.spotQuery,
        sessionLink: report.sessionLink,
        userAgent: report.userAgent,
        mongoErrorId: mongoId,
      });
      // Same error type in the same place = one issue, whatever the message says.
      scope.setFingerprint([report.source, report.errorType, report.route ?? ""]);
      Sentry.captureException(toError(report));
    });
    // Serverless functions may be frozen right after the response: send now.
    await Sentry.flush(2000);
  } catch (e) {
    console.error("sendToGlitchTip failed:", e);
  }
};
