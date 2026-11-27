import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { anonymizeUser } from "@/lib/anonymizeUser";
import { authOptions } from "@/lib/auth";
import {
  ChatQueryConversionError,
  chatQueryToSpotQuery,
} from "@/lib/chatQuery.server";
import { createUpstreamRoute } from "@/lib/createUpstreamRoute";
import { persistErrorReport } from "@/lib/errorReporting.server";
import { nlpModel } from "@/lib/nlpModel";
import { readJsonObject } from "@/lib/requestBody";
import { REQUEST_ID_HEADER, requestIdFrom } from "@/lib/requestContext";
import { logRequest, readAnswer } from "@/lib/requestLog.server";
import { serviceAuthHeaders } from "@/lib/serviceToken.server";
import { ChatQuery } from "@/types/chatQuery";

export const maxDuration = 60;

const ROUTE = "/api/transformSentence";

const transformWithNlpApi = createUpstreamRoute({
  route: ROUTE,
  url: () => `${process.env.NLP_API}/transform-sentence-to-imr`,
  requireUsername: true,
  buildBody: (data, session) => ({
    ...data,
    environment: process.env.ENVIRONMENT || "production",
    username: anonymizeUser(session),
    model: nlpModel(),
  }),
  errorContext: (data) => ({
    prompt: typeof data.sentence === "string" ? data.sentence : undefined,
  }),
  logRequestBody: true,
  onDone: async ({ data, session, requestId, response, durationMs }) => {
    const { errorType, query } = await readAnswer(response);
    await logRequest({
      route: ROUTE,
      path: "oneshot",
      requestId,
      userId: anonymizeUser(session),
      status: response.status,
      errorType,
      durationMs,
      prompt: typeof data.sentence === "string" ? data.sentence : "",
      query,
    });
  },
});

const errorResponse = (message: string, status: number, requestId?: string) =>
  NextResponse.json({ status: "error", message, requestId }, { status });

// Sends the sentence to the SPOT Chat API and converts its query into a
// SpotQuery, returned as `imr` like the NLP API does. Follow-up messages send
// the previous `query` and `history` along, so the chat refines the search.
const transformWithChatApi = async (req: NextRequest) => {
  const session = await getServerSession(authOptions);
  if (!session?.user?.name) return errorResponse("unauthenticated", 401);
  const requestId = requestIdFrom(req.headers);

  const body = await readJsonObject(req);
  if (!body.ok) return body.response;
  const { sentence, query = null, history = [] } = body.data;
  if (typeof sentence !== "string" || !sentence.trim()) {
    return errorResponse("emptySentence", 400, requestId);
  }
  console.log({ sentence, username: anonymizeUser(session) });
  const started = Date.now();
  // Every answer from here on is one record of the request log (FE33).
  const done = async (
    response: NextResponse,
    errorType?: string,
    query?: unknown
  ): Promise<NextResponse> => {
    await logRequest({
      route: ROUTE,
      path: "chat",
      requestId,
      userId: anonymizeUser(session),
      status: response.status,
      errorType,
      durationMs: Date.now() - started,
      prompt: sentence,
      query,
    });
    return response;
  };

  const report = (errorType: string, message: string, status: number) =>
    persistErrorReport({
      errorType,
      severity: "error",
      source: "server",
      route: ROUTE,
      message,
      status,
      prompt: sentence,
      requestId,
      userId: anonymizeUser(session),
    });

  try {
    const response = await fetch(`${process.env.SPOT_CHAT_API}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...serviceAuthHeaders(),
        // the older shared key, still sent when set (the chat accepts the token or the key)
        ...(process.env.SPOT_CHAT_API_KEY ? { "X-API-Key": process.env.SPOT_CHAT_API_KEY } : {}),
        [REQUEST_ID_HEADER]: requestId,
      },
      body: JSON.stringify({ message: sentence, query, history }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const message =
        typeof errorData.detail === "string"
          ? errorData.detail
          : "Unknown error occurred";
      // 401 means our key is wrong, not the user's input.
      if (response.status >= 500 || response.status === 401) {
        await report("upstreamError", message, response.status);
      }
      return done(
        errorResponse(message, response.status === 401 ? 500 : response.status, requestId),
        response.status >= 500 || response.status === 401 ? "upstreamError" : "upstreamRejected"
      );
    }

    const data: { reply: string; query: ChatQuery } = await response.json();
    const imr = await chatQueryToSpotQuery(data.query);

    return done(NextResponse.json({ ...data, imr, inputSentence: sentence }), undefined, imr);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    if (error instanceof ChatQueryConversionError) {
      return done(errorResponse(message, 400, requestId), "chatQueryConversion");
    }
    await report("upstreamUnreachable", message, 500);
    return done(errorResponse(message, 500, requestId), "upstreamUnreachable");
  }
};

export const POST = (req: NextRequest) =>
  process.env.SPOT_CHAT_API
    ? transformWithChatApi(req)
    : transformWithNlpApi(req);
