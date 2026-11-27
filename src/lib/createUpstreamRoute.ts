import { NextRequest, NextResponse } from "next/server";
import { getServerSession, Session } from "next-auth";

import { anonymizeUser } from "@/lib/anonymizeUser";
import { authOptions } from "@/lib/auth";
import { CONSENT_HEADER, consentHeaderValue } from "@/lib/consent";
import { readConsent } from "@/lib/consent.server";
import { proxyUpstream } from "@/lib/proxyUpstream";
import { readJsonObject } from "@/lib/requestBody";
import { requestIdFrom } from "@/lib/requestContext";
import { storesText } from "@/lib/requestLog.server";

type JsonBody = Record<string, unknown>;

type UpstreamRouteConfig = {
  /** Route path, used to label persisted error reports. */
  route: string;
  /** Read lazily so the env var is resolved per request, not at import time. */
  url: () => string;
  /** Some upstreams need an identifiable user, not just a valid session. */
  requireUsername?: boolean;
  /** Defaults to forwarding the request body unchanged. */
  buildBody?: (data: JsonBody, session: Session) => unknown;
  /** Extra context attached to error reports to make failures reproducible. */
  errorContext?: (data: JsonBody) => { prompt?: string; spotQuery?: unknown };
  /**
   * Reads the user's agreement to store what they type, sends it to the
   * service (CONSENT_HEADER) and keeps text in the error record only with it.
   */
  withConsent?: boolean;
  /**
   * Prints the outgoing body (the prompt) to the platform log, only for users
   * who agreed that what they type is stored (decision I; it printed every
   * prompt before).
   */
  logRequestBody?: boolean;
  /** Called with the answer once the service has answered (the request log, FE33). */
  onDone?: (done: {
    data: JsonBody;
    session: Session;
    requestId: string;
    response: NextResponse;
    durationMs: number;
    consent?: { agreed: boolean; version?: string };
  }) => Promise<void>;
};

const unauthenticated = () =>
  NextResponse.json(
    { status: "error", errorType: "unauthenticated", message: "unauthenticated" },
    { status: 401 }
  );

/**
 * Builds a POST handler that authenticates the caller and forwards the request
 * to a backend service. The three proxied routes differed only in their
 * upstream URL and body, so they share this instead of copying the flow.
 */
export const createUpstreamRoute =
  ({
    route,
    url,
    requireUsername = false,
    buildBody,
    errorContext,
    withConsent = false,
    logRequestBody = false,
    onDone,
  }: UpstreamRouteConfig) =>
  async (req: NextRequest) => {
    const session = await getServerSession(authOptions);

    if (!session || (requireUsername && !session.user?.name)) {
      return unauthenticated();
    }

    const requestId = requestIdFrom(req.headers);
    const parsed = await readJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const data: JsonBody = parsed.data;
    const body = buildBody ? buildBody(data, session) : data;

    let consent: { agreed: boolean; version?: string } | undefined;
    if (withConsent) {
      const stored = await readConsent(anonymizeUser(session));
      consent = { agreed: stored?.agreed === true, version: stored?.version };
    }

    if (logRequestBody && storesText({ consent: consent?.agreed })) console.log(body);

    const started = Date.now();
    const response = await proxyUpstream({
      route,
      url: url(),
      body,
      session,
      requestId,
      ...errorContext?.(data),
      ...(withConsent
        ? { headers: { [CONSENT_HEADER]: consentHeaderValue(consent?.agreed) }, consent }
        : {}),
    });
    if (onDone) {
      await onDone({
        data,
        session,
        requestId,
        response,
        durationMs: Date.now() - started,
        consent,
      });
    }
    return response;
  };
